import readXlsxFile from "read-excel-file/node";
import { logger } from "../logger";
import { fetchOk, HOMELESS, isCounty, pacificDate, type Listing } from "./types";

const SITE = "https://www.treasurer.ca.gov";

interface Applicant extends Listing { key: string; excluded: boolean; }

async function readList(url: string, year: number): Promise<Applicant[]> {
  const buffer = Buffer.from(await (await fetchOk(url)).arrayBuffer());
  const raw: any = await readXlsxFile(buffer);
  const rows: unknown[][] = raw[0]?.data ?? raw;
  const headerAt = rows.findIndex((r) => r.some((c) => String(c).trim() === "PROJECT NAME"));
  if (headerAt < 0) return [];
  const header = rows[headerAt]!.map((c) => String(c).trim().toUpperCase());
  return rows.slice(headerAt + 1).flatMap((row): Applicant[] => {
    const get = (column: string) => {
      const i = header.indexOf(column);
      return i < 0 || row[i] == null ? "" : String(row[i]).trim();
    };
    const county = get("COUNTY");
    const name = get("PROJECT NAME");
    // Renovations of occupied buildings rarely open new waitlists.
    if (!name || !isCounty(county) || !/senior/i.test(get("HOUSING TYPE"))) return [];
    if (!/new|adaptive/i.test(get("CONSTRUCTION TYPE"))) return [];
    const excluded =
      /^(yes|true)$/i.test(get("HOMELESS")) ||
      Number(get("UNITS FOR HOMELESS")) > 0 ||
      HOMELESS.test(`${name} ${get("HOUSING TYPE")} ${get("SET ASIDE")}`);
    const number = get("APPLICATION NUMBER") || get("CTCAC NUMBER");
    const developer = get("DEVELOPER") || get("GP1 PARENT ORGANIZATION") || get("GP1 COMPANY");
    return [{
      key: `${county}-${name.toLowerCase().replace(/\b(seniors?|apartments?|homes)\b/g, "").trim()}`
        .toLowerCase().replace(/[^a-z0-9]+/g, "-"),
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
      notes: `State file ${number}. Not every applicant is funded. The file does not give the minimum age, and may not show every homeless set-aside, so confirm both.`,
      sourceName: "California tax credit application list",
      sourceUrl: url,
      applyUrl: null,
    }];
  });
}

/** Application numbers named in an award workbook, skipping its working sheets. */
async function awardNumbers(url: string): Promise<string[]> {
  try {
    const raw: any = await readXlsxFile(Buffer.from(await (await fetchOk(url)).arrayBuffer()));
    const sheets: any[] = raw[0]?.data ? raw : [{ sheet: "", data: raw }];
    const cells = sheets.filter((s) => !/sort|old/i.test(s.sheet ?? "")).flatMap((s) => s.data.flat());
    return cells.map(String).filter((c) => /^CA-\d\d-\d{3}$/.test(c));
  } catch (err) {
    // One published award link is not a real workbook; applicant lists still apply.
    logger.warn({ err, url }, "Award list could not be read");
    return [];
  }
}

/** Every senior filing from the given year's lists through this year's. */
async function readFilings(fromYear: number, thisYear: number) {
  const found = new Map<string, Applicant>();
  const numbers = new Map<string, Set<string>>();
  const awards = new Map<string, number>();
  const excluded = new Set<string>();
  let files = 0;
  // Oldest first, so that a newer filing replaces an older one.
  for (let year = fromYear; year <= thisYear; year++) {
    let page: string;
    try {
      page = await (await fetchOk(`${SITE}/ctcac/${year}/application`)).text();
    } catch (err) {
      // A new year's page may not exist yet.
      if (year === thisYear) continue;
      throw err;
    }
    const links = [...page.matchAll(/href="([^"]+\.xlsx)"/gi)]
      .map((m) => new URL(m[1]!, SITE).href)
      .filter((u) => /applicant|project(_|%20| )info|award/i.test(u));
    for (const url of links.filter((u) => /award/i.test(u))) {
      for (const number of await awardNumbers(url)) awards.set(number, year);
    }
    for (const list of await Promise.all(links.filter((u) => !/award/i.test(u)).map((u) => readList(u, year)))) {
      files++;
      for (const a of list) {
        if (a.excluded) excluded.add(a.key);
        found.set(a.key, a);
        const number = a.notes?.match(/CA-\d\d-\d{3}/)?.[0];
        if (number) numbers.set(a.key, (numbers.get(a.key) ?? new Set<string>()).add(number));
      }
    }
  }
  if (!files) throw new Error("No state application lists found");
  return { found, numbers, awards, excluded };
}

/** Senior projects whose filing, in any of these years, shows a homeless set-aside. */
export async function fetchHomelessFilings(fromYear: number) {
  const { found, excluded } = await readFilings(fromYear, Number(pacificDate(new Date()).slice(0, 4)));
  return [...excluded].map((key) => found.get(key)!).map(({ name, county, city }) => ({ name, county, city }));
}

export async function fetchStateFinancing(): Promise<Listing[]> {
  const thisYear = Number(pacificDate(new Date()).slice(0, 4));
  const { found, numbers, awards, excluded } = await readFilings(thisYear - 2, thisYear);

  // Projects with a current-year staff report have been recommended for funding.
  const reports = await (await fetchOk(`${SITE}/ctcac/meeting/staff`)).text();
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
