import * as XLSX from "xlsx";
import { logger } from "../logger";
import { download, isNotFound } from "./fetch";
import { COUNTIES, HOMELESS, pacificDate, type Listing } from "./types";

const SITE = "https://www.treasurer.ca.gov";
/** Workbooks on the state's pages that are forms and calculators, not project lists. */
const NOT_A_LIST = /attachment|calculator|rent[-_]?matrix|\/dfc\.|checklist|tax-credit-app|e-app|application(_4_percent)?\.xlsx?$/i;
/** How far back filings are searched for homeless set-asides. */
const YEARS_CHECKED = 5;

interface Applicant extends Listing { key: string; excluded: boolean; }
interface Sheet { header: string[]; rows: unknown[][]; }

/** "25-596" and "CA-25-596" are the same application. */
export function fileNumber(value: string): string | null {
  const m = /^(?:CA-)?(\d\d-\d{3})$/i.exec(value.trim());
  return m ? `CA-${m[1]}` : null;
}

/**
 * The state names its homeless columns differently from list to list, so every
 * heading that mentions homelessness or a set-aside is read.
 */
export function hasHomelessUnits(header: string[], row: unknown[]): boolean {
  return header.some((heading, i) => {
    if (!/HOMELESS|HMLS|SET.?ASIDE/.test(heading)) return false;
    const value = String(row[i] ?? "").trim();
    if (HOMELESS.test(value)) return true;
    // Pool and set-aside columns name a category; the others count units or say yes.
    if (/SET.?ASIDE|POOL/.test(heading)) return false;
    return /^(yes|true|y)$/i.test(value) || parseFloat(value.replace(/,/g, "")) > 0;
  });
}

const parsed = new WeakMap<Buffer, Sheet[]>();

/** Project tables in a workbook, skipping the state's working sheets. */
export function readSheets(buffer: Buffer): Sheet[] {
  let sheets = parsed.get(buffer);
  if (sheets) return sheets;
  const book = XLSX.read(buffer);
  sheets = book.SheetNames.filter((name) => !/sort|old/i.test(name)).flatMap((name): Sheet[] => {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[name]!, { header: 1, defval: null });
    const clean = (row: unknown[]) => Array.from(row, (c) => String(c ?? "").replace(/\s+/g, " ").trim().toUpperCase());
    const at = rows.findIndex((r) => { const h = clean(r); return h.includes("PROJECT NAME") && h.includes("COUNTY"); });
    return at < 0 ? [] : [{ header: clean(rows[at]!), rows: rows.slice(at + 1) }];
  });
  parsed.set(buffer, sheets);
  return sheets;
}

const filingKey = (county: string, name: string) =>
  `${county}-${name.toLowerCase().replace(/\b(seniors?|apartments?|homes)\b/g, "").trim()}`
    .toLowerCase().replace(/[^a-z0-9]+/g, "-");

/** Senior new construction in a list. Throws when the list cannot be understood. */
export function readList(buffer: Buffer, url: string, year: number): Applicant[] {
  const sheets = readSheets(buffer);
  const unreadable = (why: string) => new Error(`Unrecognized state list (${why}): ${url}`);
  if (!sheets.length) throw unreadable("no heading row");
  if (!sheets.some((s) => s.rows.some((r) => r.some(Boolean)))) throw unreadable("no rows");
  return sheets.flatMap(({ header, rows }) => {
    if (!header.includes("HOUSING TYPE") || !header.includes("CONSTRUCTION TYPE")) throw unreadable("missing columns");
    return rows.flatMap((row): Applicant[] => {
      const get = (column: string) => {
        const i = header.indexOf(column);
        return i < 0 || row[i] == null ? "" : String(row[i]).trim();
      };
    const county = COUNTIES.find((c) => c.toLowerCase() === get("COUNTY").toLowerCase());
    const name = get("PROJECT NAME");
    // Renovations of occupied buildings rarely open new waitlists.
    if (!name || !county || !/senior/i.test(get("HOUSING TYPE"))) return [];
    if (!/new|adaptive/i.test(get("CONSTRUCTION TYPE"))) return [];
    const excluded = HOMELESS.test(`${name} ${get("HOUSING TYPE")}`) || hasHomelessUnits(header, row);
    const number = fileNumber(get("APPLICATION NUMBER") || get("CTCAC NUMBER"));
    const developer = get("DEVELOPER") || get("GP1 PARENT ORGANIZATION") || get("GP1 COMPANY");
    return [{
      key: filingKey(county, name),
      excluded,
      id: "",
      name,
      county,
      city: get("CITY") || null,
      address: null,
      developer: developer && developer !== "N/A" ? developer : null,
      stage: "planned",
      units: Number(get("TOTAL UNITS")) || null,
      minAge: null,
      timing: `Applied for state financing in ${year}. Applications for apartments are often two or more years after funding.`,
      applicationDeadline: null,
      incomeNote: null,
      notes: `State file ${number ?? "number not given"}. Not every applicant is funded. The file does not give the minimum age, and may not show every homeless set-aside, so confirm both.`,
      sourceName: "California tax credit application list",
      sourceUrl: url,
      applyUrl: null,
    }];
    });
  });
}

/** A file that the state links but has not uploaded is skipped; any other error is not. */
async function downloadListed(url: string): Promise<Buffer | null> {
  try {
    return await download(url);
  } catch (err) {
    if (!isNotFound(err)) throw err;
    logger.warn({ url }, "The state links a list that does not exist");
    return null;
  }
}

/** Every senior filing from the given year's lists through this year's. */
async function readFilings(fromYear: number, thisYear: number) {
  const found = new Map<string, Applicant>();
  const numbers = new Map<string, Set<string>>();
  const awards = new Map<string, number>();
  const excluded = new Map<string, Applicant>();
  // Oldest first, so that a newer filing replaces an older one.
  for (let year = fromYear; year <= thisYear; year++) {
    let page: string;
    try {
      page = (await download(`${SITE}/ctcac/${year}/application`)).toString("utf8");
    } catch (err) {
      // A new year's page may not exist yet.
      if (year === thisYear && isNotFound(err)) continue;
      throw err;
    }
    const links = [...new Set([...page.matchAll(/href="([^"]+\.xlsx?)"/gi)].map((m) => new URL(m[1]!, SITE).href))]
      .filter((u) => !NOT_A_LIST.test(u));
    const files = await Promise.all(links.map(async (url) => ({ url, buffer: await downloadListed(url) })));
    let lists = 0;
    for (const { url, buffer } of files) {
      if (!buffer) continue;
      if (/award|4perfect/i.test(url)) {
        const sheets = readSheets(buffer);
        const column = (h: string[]) => h.findIndex((c) => c === "APPLICATION NUMBER" || c === "CTCAC NUMBER");
        const named = sheets.flatMap((s) => s.rows.map((r) => fileNumber(String(r[column(s.header)] ?? ""))))
          .filter((n): n is string => !!n);
        if (!named.length) throw new Error(`No application numbers in the state award list ${url}`);
        for (const number of named) awards.set(number, year);
        // Some award files also list applicants, with their homeless columns.
        for (const { header, rows } of sheets) {
          const at = (name: string) => header.indexOf(name);
          for (const row of rows) {
            if (!hasHomelessUnits(header, row) || !/senior/i.test(String(row[at("HOUSING TYPE")] ?? ""))) continue;
            const county = COUNTIES.find((c) => c.toLowerCase() === String(row[at("COUNTY")] ?? "").trim().toLowerCase());
            const name = String(row[at("PROJECT NAME")] ?? "").trim();
            if (county && name) excluded.set(filingKey(county, name), { county, name, city: String(row[at("CITY")] ?? "").trim() || null } as Applicant);
          }
        }
        continue;
      }
      lists++;
      for (const a of readList(buffer, url, year)) {
        if (a.excluded) excluded.set(a.key, a);
        found.set(a.key, a);
        const number = fileNumber(a.notes?.match(/CA-\d\d-\d{3}/)?.[0] ?? "");
        if (number) numbers.set(a.key, (numbers.get(a.key) ?? new Set<string>()).add(number));
      }
    }
    if (!lists && year < thisYear) throw new Error(`No state application lists found for ${year}`);
  }
  // There are always some; none means the columns are no longer being read.
  if (!excluded.size) throw new Error("No homeless set-asides found in any state list");
  return { found, numbers, awards, excluded };
}

const thisPacificYear = () => Number(pacificDate(new Date()).slice(0, 4));

/** Senior projects whose filing, in any of these years, shows a homeless set-aside. */
export async function fetchHomelessFilings(fromYear: number) {
  const { excluded } = await readFilings(fromYear, thisPacificYear());
  return [...excluded.values()].map(({ name, county, city }) => ({ name, county, city }));
}

export async function fetchStateFinancing(rejected: Set<string> = new Set()): Promise<Listing[]> {
  const thisYear = thisPacificYear();
  // Listings come from recent years; set-asides are looked for further back.
  const [{ found, numbers, awards }, { excluded }] = await Promise.all([
    readFilings(thisYear - 2, thisYear),
    readFilings(thisYear - YEARS_CHECKED, thisYear),
  ]);
  for (const key of excluded.keys()) rejected.add(`state-${key}`);

  // Projects with a current-year staff report have been recommended for funding.
  const reports = (await download(`${SITE}/ctcac/meeting/staff`)).toString("utf8");
  return [...found.values()]
    .filter((a) => !excluded.has(a.key))
    .map(({ key, excluded: _excluded, ...listing }) => {
      const filed = [...(numbers.get(key) ?? [])];
      const awarded = filed.map((n) => awards.get(n)).find(Boolean);
      const recommended = filed.some((n) => reports.includes(`${n.slice(3)}%20Staff`));
      const funded = awarded || recommended;
      return {
        ...listing,
        id: `state-${key}`,
        stage: funded ? ("funded" as const) : listing.stage,
        timing: funded
          ? `${awarded ? `Awarded state financing in ${awarded}` : "Recommended for state financing"}. Ask the developer when applications will open.`
          : listing.timing,
      };
    });
}
