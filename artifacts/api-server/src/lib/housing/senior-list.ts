import { getDocumentProxy, getResolvedPDFJS } from "unpdf";
import { fetchOk } from "./fetch";
import { HOMELESS, pacificDate, type Listing, type Stage } from "./types";

/**
 * Reads the current Openhouse monthly lists: "All County" (one ruled table per
 * county) and "SF" (one table with no county headings, which can also hold
 * nearby Peninsula properties). Only properties that state a senior age rule
 * are kept; family, veteran, disability and mixed ones are not.
 */
export const LIST_PAGE = "https://www.openhousesf.org/housing";
/** An "open" status is no longer trusted this long after the list's own date. */
const TRUSTED_DAYS = 61;

type List = "All County" | "SF";

/** The SF list has no county headings, so the county comes from the city. */
const SF_LIST_COUNTIES: Record<string, string> = {
  "san francisco": "San Francisco",
  "south san francisco": "San Mateo",
  "daly city": "San Mateo",
};

/** One table row: the text lines and links of each of its five columns. */
interface Row {
  county: string;
  cells: string[][];
  links: string[][];
}

const HEADINGS = ["PROPERTY", "TYPE OF UNITS / RENT", "ELIGIBILITY", "ACCESSIBILITY / AMENITIES", "HOW TO APPLY?"];
/** Wording that only belongs inside a table row. */
const ROW_TEXT = /(minimum|maximum)\s+income|waitlist\s+(open|closed)|senior\s+(housing|building)/i;
/** The "City, CA 94000" line: each property has at most one. */
const CITY_LINE = /\bCA\b[\s,]*\d{5}|\bCA\b[\s,.]*$/i;

interface Word { x: number; y: number; width: number; text: string; }

/** Words to lines, top to bottom. Superscripts ("81st") sit slightly high. */
function toLines(words: Word[]): string[] {
  const lines: Word[][] = [];
  for (const word of [...words].sort((a, b) => b.y - a.y)) {
    const line = lines.at(-1);
    if (line && line[0]!.y - word.y < 7) line.push(word);
    else lines.push([word]);
  }
  return lines.map((line) => {
    let end = 0;
    return line.sort((a, b) => a.x - b.x).map((w) => {
      const gap = end && w.x - end > 1 ? " " : "";
      end = w.x + w.width;
      return gap + w.text;
    }).join("").replace(/\s+/g, " ").trim();
  }).filter(Boolean);
}

async function readRows(data: Uint8Array, list: List): Promise<{ rows: Row[]; edition: string }> {
  const pdf = await getDocumentProxy(data, { verbosity: 0 });
  const { OPS } = await getResolvedPDFJS();
  const rows: Row[] = [];
  let edition = "";
  // Counties (or "" for the SF list) whose column headings have been checked.
  const headed = new Set<string>();
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const words: Word[] = (await page.getTextContent()).items.flatMap((i: any) =>
      i.str ? [{ x: i.transform[4], y: i.transform[5], width: i.width, text: i.str }] : []);
    const text = toLines(words).join("\n");
    edition ||= text.match(/\b(January|February|March|April|May|June|July|August|September|October|November|December) 20\d\d\b/i)?.[0] ?? "";
    const county = text.match(/^([A-Z][A-Z ]+?) COUNTY$/m)?.[1]
      ?.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

    // Table borders are drawn as very thin filled boxes.
    const horizontal: { x: number; y: number }[] = [];
    const vertical = new Set<number>();
    const ops = await page.getOperatorList();
    ops.fnArray.forEach((fn: number, i: number) => {
      const box = fn === OPS.constructPath ? ops.argsArray[i][2] : null;
      if (!box) return;
      const [x0, y0, x1, y1] = box;
      if (y1 - y0 < 1.5 && x1 - x0 > 80 && x0 < 60) horizontal.push({ x: x0, y: Math.round(y0) });
      if (x1 - x0 < 1.5 && y1 - y0 > 10) vertical.add(Math.round(x0));
    });
    // A banner box just inside the table's outer borders is not a column.
    const edges = [...vertical].sort((a, b) => a - b)
      .filter((x, i, all) => i === 0 || i === all.length - 1 || (x - all[0]! > 20 && all.at(-1)! - x > 20));
    const unrecognized = (why: string) => new Error(`Unrecognized layout on page ${n} of the Openhouse list: ${why}`);
    // Pages of general resources after a county's table have no borders. A
    // table whose borders are not found must not be skipped like one of them.
    if (!edges.length) {
      if (ROW_TEXT.test(text)) throw unrecognized("property rows without a table");
      continue;
    }
    if (edges.length !== 6 || (list === "All County" && !county)) throw unrecognized("unexpected columns or county heading");

    const links = (await page.getAnnotations()).filter((a: any) => /^https?:/.test(a.url ?? ""));
    // Only lines starting at the left edge are borders; link underlines are not.
    const bands = [...new Set(horizontal.filter((h) => h.x <= edges[0]! + 2).map((h) => h.y))].sort((a, b) => b - a);
    const outside = words.filter((w) => !(w.y < bands[0]! && w.y >= bands.at(-1)!));
    if (ROW_TEXT.test(toLines(outside).join("\n"))) throw unrecognized("property text outside the table rows");
    for (let k = 0; k + 1 < bands.length; k++) {
      const inBand = (y: number) => y < bands[k]! && y >= bands[k + 1]!;
      const column = (x: number, c: number) => x >= edges[c]! && x < edges[c + 1]!;
      const cells = [0, 1, 2, 3, 4].map((c) => toLines(words.filter((w) => inBand(w.y) && column(w.x, c))));
      const urls = [0, 1, 2, 3, 4].map((c) =>
        links.filter((a: any) => inBand(a.rect[1]) && column((a.rect[0] + a.rect[2]) / 2, c)).map((a: any) => a.url as string));
      if (/^property\b/i.test(cells[0]![0] ?? "")) {
        if (cells.map((c) => c.join(" ").toUpperCase()).join("|") !== HEADINGS.join("|")) throw unrecognized("different column headings");
        headed.add(county ?? "");
        continue;
      }
      if (cells.every((lines) => !lines.length)) continue;
      if (!headed.has(county ?? "")) throw unrecognized("table without column headings");
      // A new property states its status or minimum income at the top;
      // anything else is the rest of a row broken across pages.
      const starts = /^(waitlist|accepting|lottery|closed|open|units available)\b/i.test(cells[4]![0] ?? "")
        || /^minimum/i.test(cells[2]![0] ?? "");
      const previous = rows.at(-1);
      const hasStreet = cells[0]!.some((l) => /^\d+ /.test(l));
      if (starts) {
        // Without any location it is likely a piece of the row above.
        if (!hasStreet && !cells[0]!.some((l) => /\bCA\b|\bCounty\b/i.test(l))) throw unrecognized("row without an address");
        rows.push({ county: county ?? "", cells, links: urls });
      } else {
        // A leftover never crosses counties or brings a second address.
        if (!previous || previous.county !== (county ?? "") || (hasStreet && previous.cells[0]!.some((l) => CITY_LINE.test(l)))) {
          throw unrecognized("row with no recognizable start");
        }
        cells.forEach((lines, c) => previous.cells[c]!.push(...lines));
        urls.forEach((list, c) => previous.links[c]!.push(...list));
      }
    }
  }
  if (!edition) throw new Error("The Openhouse list does not state its month");
  return { rows, edition };
}

const PHONE = /\(?\d{3}\)?[\s-]*\d{3}\s*-\s*\d{4}/;

function identity(lines: string[]) {
  const text = lines.join("\n");
  const streetAt = lines.findIndex((l) => /^\d+ /.test(l));
  const cityAt = lines.findIndex((l) => /\bCA\b/i.test(l) && /,/.test(l));
  // Some rows repeat the property name above the street.
  const name = [...new Set(lines.slice(0, streetAt > 0 ? streetAt : 1))].join(" ");
  const parts = cityAt < 0 ? [] : lines[cityAt]!.split(",").map((p) => p.trim());
  const stateAt = parts.findIndex((p) => /^CA\b/i.test(p));
  const developer = lines.slice(cityAt + 1).find((l) => !PHONE.test(l) && !/@|^\(|:/.test(l));
  return {
    name,
    address: streetAt < 0 ? null : lines[streetAt]!.replace(/[\s,/&]+$/, ""),
    city: stateAt > 0 ? parts[stateAt - 1]! : null,
    developer: cityAt < 0 ? null : developer ?? null,
    phone: text.match(PHONE)?.[0].replace(/\s*-\s*/, "-") ?? null,
  };
}

/** A $45,000 yearly income is $3,750 a month. */
function incomeNote(eligibility: string, rent: string): string {
  const minimum = eligibility.match(/Minimum income\b[^:]*:\s*(.*?)\s*(?=Max(imum)? income|\*|$)/i)?.[1] ?? "";
  const maximum = eligibility.slice(eligibility.search(/Max(imum)? income/i));
  const limits = [...maximum.matchAll(/1 persons?[^:$]*:\s*(\$[\d,.]+(\/(mo|yr))?)/gi)].map((m) => m[1]!);
  const bare = maximum.match(/:\s*\$?([\d,.]+\/(mo|yr))/i)?.[1];
  const single = limits[0] ?? (bare && `$${bare}`);
  const sentences: string[] = [];
  if (limits.length > 1 && /unsubsidized/i.test(maximum)) {
    sentences.push(`Subsidized units: up to ${limits[0]} for one person. Unsubsidized: up to ${limits[1]}.`);
  } else if (single) {
    sentences.push(`Maximum income for one person: ${single}.`);
  } else if (/\d+% (of )?AMI/i.test(maximum)) {
    sentences.push(`Maximum income: ${maximum.match(/\d+% (of )?AMI/i)![0]}.`);
  } else {
    sentences.push("The list gives no maximum income.");
  }
  const amount = minimum.match(/\$([\d,.]+)\s*(\/\s*(mo|yr))?/i);
  if (minimum && !/^(n\/a|\$0\b|contact)/i.test(minimum)) sentences.push(`Minimum: ${minimum.replace(/\.$/, "")}.`);
  if (amount) {
    const value = Number(amount[1]!.replace(/,/g, ""));
    if ((amount[3]?.toLowerCase() === "yr" ? value / 12 : value) > 3750) {
      sentences.push("This is above $45,000 a year, so it may not fit without a voucher.");
    }
  }
  if (/30% (of )?income/i.test(rent)) sentences.push("Rent is 30% of income.");
  return sentences.join(" ");
}

/**
 * The rent column as the list states it, one entry per unit size. The age rule
 * and footnotes start with "*" and are left off. Null when no figure is given.
 */
function rentBySize(lines: string[]): string | null {
  const items: string[] = [];
  for (const line of lines) {
    if (/^\*|^Senior (Housing|Building)/i.test(line)) break;
    const startsItem = /^(studio|sro|jr\.?|\d\s?br|or\b|rent\b)/i.test(line);
    if (startsItem || !items.length) items.push(line);
    else items[items.length - 1] += ` ${line}`;
  }
  const rent = items.join("; ").replace(/\s+\/mo/g, "/mo");
  return /[$%]/.test(rent) ? rent : null;
}

function deadlineIn(text: string): string | null {
  const m = text.match(/(?:closes?(?: on)?|due:?|deadline:?)\s+([A-Z][a-z]+) (\d{1,2})\s?(?:st|nd|rd|th)?\s?,\s?(20\d\d)/i);
  const month = m ? new Date(`${m[1]} 1, 2000`).getMonth() + 1 : NaN;
  return m && month ? `${m[3]}-${String(month).padStart(2, "0")}-${m[2]!.padStart(2, "0")}` : null;
}

export async function parseSeniorList(
  data: Uint8Array, pdfUrl: string, list: List = "All County", rejected: Set<string> = new Set(),
): Promise<Listing[]> {
  const idFor = (name: string) =>
    `openhouse-${list === "SF" ? "sf-" : ""}${name.replace(/\//g, "and").toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  const { rows, edition } = await readRows(data, list);
  const title = edition.toLowerCase().replace(/^\w/, (c) => c.toUpperCase());

  const dates = rows.flatMap((r) => [...r.cells[4]!.join(" ").matchAll(/As of (\d{1,2})\/(\d{1,2})\/(\d{2,4})/gi)])
    .map(([, m, d, y]) => `${y!.length === 2 ? `20${y}` : y}-${m!.padStart(2, "0")}-${d!.padStart(2, "0")}`)
    .sort();
  const asOf = dates.at(-1);
  if (!asOf) throw new Error("The Openhouse list has no 'As of' dates");
  const trustedUntil = new Date(Date.parse(asOf) + TRUSTED_DAYS * 86_400_000).toISOString().slice(0, 10);
  const stale = pacificDate(new Date()) > trustedUntil;

  const listings = rows.flatMap((row): Listing[] => {
    const [property, rent, eligibility, , apply] = row.cells.map((c) => c.join(" ")) as [string, string, string, string, string];
    // Two rows run together would lend one property the other's age rule.
    if (row.cells[2]!.filter((l) => /^minimum income/i.test(l)).length > 1
      || row.cells[0]!.filter((l) => CITY_LINE.test(l)).length > 1) {
      throw new Error(`Could not separate rows near ${property.slice(0, 60)}`);
    }
    // The age rule is usually under the unit types, sometimes beside the income.
    const rule = `${rent} ${eligibility}`;
    const age = rule.match(/Senior (?:Housing|Building)\b\D{0,4}(\d\d)/i)?.[1];
    if (!age || /family|veteran|disabilit/i.test(rule) || HOMELESS.test(row.cells.flat().join(" "))) {
      rejected.add(idFor(identity(row.cells[0]!).name));
      return [];
    }

    const { phone, ...who } = identity(row.cells[0]!);
    // A kept property without its own address is likely a fragment of a row.
    if (!who.address || !who.city) throw new Error(`No address for ${who.name} on the Openhouse ${list} list`);
    let county = row.county;
    if (list === "SF") {
      const mapped = SF_LIST_COUNTIES[who.city?.toLowerCase() ?? ""];
      if (!mapped) throw new Error(`Unknown city for ${who.name} on the Openhouse SF list`);
      county = mapped;
    }
    const status = apply.match(/^(waitlist \w+|open waitlist|units available|accepting applications|lottery \w+|\w+)/i)?.[0] ?? "";
    const stage: Stage = /closed/i.test(status) ? "waitlist_closed"
      : !stale && /open|accepting|available/i.test(status) ? "open" : "ask";
    const howTo = apply.replace(status, "").replace(/^[\s;,.]+/, "").replace(/(first served) (?=[A-Z])/i, "$1. ").replace(/As of [\d/]+/gi, "").replace(/\s+([.,])/g, "$1").replace(/(\d{3})- (\d{4})/g, "$1-$2").replace(/\s+/g, " ").trim();
    const preference = rent.match(/\*+\s*(Preference[^*]*)/i)?.[1]?.trim();
    return [{
      ...who,
      id: idFor(who.name),
      county,
      stage,
      units: null,
      minAge: Number(age),
      timing: `Listed as "${status.toLowerCase()}" as of ${asOf}. Call to confirm.`,
      applicationDeadline: deadlineIn(apply),
      rent: rentBySize(row.cells[1]!),
      incomeNote: incomeNote(eligibility, rent),
      notes: [
        phone && `Phone ${phone}.`,
        preference && `${preference.replace(/\.$/, "")}.`,
        howTo && `How to apply: ${howTo.length > 400 ? `${howTo.slice(0, 400).replace(/\s+\S*$/, "")}…` : howTo}`,
      ].filter(Boolean).join(" "),
      sourceName: `Openhouse ${list === "SF" ? "San Francisco " : ""}senior housing list, ${title}`,
      sourceUrl: row.links[0]![0] ?? pdfUrl,
      applyUrl: row.links[4]![0] ?? null,
      trustedUntil,
    }];
  });
  // All County has always had many senior buildings. The SF list names only a
  // few, so there the whole table is counted too. Too few means a new layout.
  const tooFew = list === "SF" ? rows.length < 10 || !listings.length : listings.length < 5;
  if (tooFew) {
    throw new Error(`Only ${listings.length} senior properties in ${rows.length} rows of the Openhouse ${list} list`);
  }
  return listings;
}

/** English lists are linked as ...All-County.pdf and ...SF.pdf; translations add a suffix. */
export async function fetchSeniorList(list: List = "All County", rejected: Set<string> = new Set()): Promise<Listing[]> {
  const page = await (await fetchOk(LIST_PAGE)).text();
  const file = list === "SF" ? "SF" : "All-County";
  const href = page.match(new RegExp(`href="([^"]*-${file}\\.pdf)"`, "i"))?.[1];
  if (!href) throw new Error(`No ${list} list is linked from the Openhouse housing page`);
  const url = new URL(href, LIST_PAGE).href;
  return parseSeniorList(new Uint8Array(await (await fetchOk(url)).arrayBuffer()), url, list, rejected);
}
