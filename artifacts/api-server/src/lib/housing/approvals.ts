import { fetchHomelessFilings } from "./state-financing";
import { fetchOk } from "./fetch";
import { HOMELESS, pacificDate, type Listing } from "./types";

/**
 * Every city and county reports its housing applications (Table A) and its
 * approvals, building permits and completions (Table A2) to the state once a
 * year. The records give no age rule and no homeless field, so projects are also
 * checked against state tax credit filings, which have one.
 */
export const APPROVALS_PAGE = "https://data.ca.gov/dataset/housing-element-annual-progress-report-apr-data-by-jurisdiction-and-year";
const SQL = "https://data.ca.gov/api/3/action/datastore_search_sql";
const APPLICATIONS = "c78b769d-cc02-4050-91ef-79ded665b5a8";
const ACTIVITY = "fe505d9b-8c36-42ba-ba30-08bc4f34e022";
const APPROVAL_COUNTIES = ["Sacramento", "Yolo"];
/** A project with nothing reported for longer than this is treated as stalled. */
const MAX_QUIET_YEARS = 5;

export type Row = Record<string, string | number | null>;

const SENIOR = /\bseniors?\b|\belderly\b|\bolder adults?\b/i;
const OTHER_HOUSING = /assisted living|memory care|residential care|\bfamily\b|\bfamilies\b|veteran|disabilit|disabled/i;
/** Homeless programs named only by their initials in funding columns. */
const HOMELESS_FUNDS = /\bNPLH\b|\bVHHP\b/i;

const text = (r: Row, key: string) => String(r[key] ?? "").trim();
const nameField = (r: Row) => text(r, "PROJECT_NAME") || text(r, "STREET_ADDRESS").split(/[,\n]/)[0]!;
const place = (r: Row) => `${text(r, "CNTY_NAME")}|${text(r, "JURIS_NAME")}`.toLowerCase();

const titleCase = (s: string) =>
  s === s.toUpperCase() ? s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()) : s;

const cleanName = (r: Row) => titleCase(nameField(r)
  .replace(/\([^)]*\)/g, "")
  .replace(/^shared plans:\s*/i, "")
  .replace(/\s+(CUP|PD|DR)\b.*$/, "")
  .replace(/\bAprts\b/i, "Apartments")
  .trim());

/** Street number and first street word, when the record has a real number. */
function street(r: Row): string | null {
  const m = /^([1-9]\d*)\s+(?:(?:north|south|east|west|n|s|e|w)\.?\s+)?([a-z0-9]+)/i.exec(text(r, "STREET_ADDRESS"));
  return m ? `${m[1]} ${m[2]!.toLowerCase()}` : null;
}

/** Cities word a project's name differently from one year's report to the next. */
function keys(r: Row): string[] {
  const name = cleanName(r).toLowerCase()
    .replace(/\b(seniors?|apartments?|apts?|apt|housing|homes|for|the)\b/g, "").replace(/[^a-z0-9]+/g, "");
  const county = text(r, "CNTY_NAME").toLowerCase();
  return [name && `${county}|${name}`, street(r) && `${county}|${street(r)}`].filter((k): k is string => !!k);
}

/** Lower-income units on one record, counting each income column once. */
const LOWER_INCOME = ["ACUTELY_LOW", "EXTREMELY_LOW", "VLOW", "LOW"]
  .flatMap((level) => [`${level}_INCOME_DR`, `${level}_INCOME_NDR`]);
const lowerUnits = (r: Row, prefix: "" | "BP_") =>
  LOWER_INCOME.reduce((sum, column) => sum + (Number(r[prefix + column]) || 0), 0);

/** Groups records sharing any name or street key. */
function group(rows: Row[]): Row[][] {
  let groups: { keys: Set<string>; rows: Row[] }[] = [];
  for (const row of rows) {
    const mine = keys(row);
    const hits = groups.filter((g) => mine.some((k) => g.keys.has(k)));
    const merged = { keys: new Set(mine), rows: [row] };
    for (const g of hits) {
      g.keys.forEach((k) => merged.keys.add(k));
      merged.rows.push(...g.rows);
    }
    groups = [...groups.filter((g) => !hits.includes(g)), merged];
  }
  return groups.map((g) => g.rows);
}

const date = (r: Row, key: string) => text(r, key).slice(0, 10);
const latest = (rows: Row[], key: string) => rows.map((r) => date(r, key)).filter(Boolean).sort().at(-1) ?? null;

/**
 * @param named records whose name or address says it is senior housing
 * @param parcels other records on the same parcels, which may report a permit or completion
 * @param homeless projects whose state filing shows a homeless set-aside
 */
export function buildListings(
  named: Row[], parcels: Row[], thisYear: number,
  homeless: { name: string; county: string; city: string | null }[],
  rejected: Set<string> = new Set(),
): Listing[] {
  // Filings often put the city in the name ("Elk Grove ..."); city records may not.
  const flagged = new Set(homeless.flatMap(({ name, county, city }) => {
    const local = city && name.toLowerCase().startsWith(city.toLowerCase()) ? name.slice(city.length).trim() : "";
    return [name, local].filter(Boolean).flatMap((n) => keys({ CNTY_NAME: county, PROJECT_NAME: n }));
  }));
  const parcel = (r: Row) => `${place(r)}|${text(r, "APN")}`;
  // The first report's name stays the same as later reports are added.
  const idFor = (own: Row[]) =>
    `approvals-${keys([...own].sort((a, b) => Number(a.YEAR) - Number(b.YEAR))[0]!)[0]!.replace(/[^a-z0-9]+/g, "-")}`;
  return group(named.filter((r) => SENIOR.test(nameField(r)))).flatMap((own): Listing[] => {
    const reject = (): Listing[] => { rejected.add(idFor(own)); return []; };
    const ids = new Set(own.filter((r) => /\d/.test(text(r, "APN"))).map(parcel));
    const all = [...own, ...parcels.filter((r) => r.UNIT_CAT === "5+" && ids.has(parcel(r)))];

    const words = all.map((r) => ["PROJECT_NAME", "NOTES", "FIN_ASSIST_NAME", "NO_FA_DR"].map((k) => text(r, k)).join(" ")).join(" ");
    if (HOMELESS.test(words) || HOMELESS_FUNDS.test(words)) return reject();
    if (own.some((r) => keys(r).some((k) => flagged.has(k)))) return reject();
    if (OTHER_HOUSING.test(own.map((r) => `${nameField(r)} ${text(r, "NOTES")}`).join(" "))) return reject();
    // Completed buildings are no longer early notice.
    if (all.some((r) => date(r, "CO_ISSUE_DT1"))) return reject();
    // Market-rate senior projects are not affordable housing.
    const affordable = Math.max(...own.map((r) => Math.max(lowerUnits(r, ""), lowerUnits(r, "BP_"))));
    if (!affordable) return reject();

    const newest = [...own].sort((a, b) => Number(b.YEAR) - Number(a.YEAR));
    const year = Math.max(...all.map((r) => Number(r.YEAR)));
    if (year < thisYear - MAX_QUIET_YEARS) return reject();
    const permit = latest(all, "BP_ISSUE_DT1");
    const approval = latest(all, "ENT_APPROVE_DT1");
    const status = newest.map((r) => text(r, "APPLICATION_STATUS")).find(Boolean) ?? "";
    if (!permit && !approval && /disapproved|denied|withdrawn/i.test(status)) return reject();

    const row = newest[0]!;
    const jurisdiction = titleCase(text(row, "JURIS_NAME"));
    const address = newest.filter(street).map((r) => titleCase(text(r, "STREET_ADDRESS").split(/[,\n]/)[0]!.trim()))[0] ?? null;
    const units = Math.max(...own.map((r) => Math.max(
      Number(r.TOT_APPROVED_UNITS) || 0, Number(r.TOT_PROPOSED_UNITS) || 0,
      Number(r.NO_ENTITLEMENTS) || 0, Number(r.NO_BUILDING_PERMITS) || 0)));
    const timing = permit
      ? `Building permit issued ${permit}. The records do not show it as completed.`
      : approval || /^approved/i.test(status)
        ? `${approval ? `Approved ${approval}` : `Reported approved in ${year}`}. No building permit appears in the records, so it could be delayed or never built.`
        : `Application reported in ${year}. The records show no approval or building permit yet.`;
    return [{
      id: idFor(own),
      name: cleanName(row),
      county: text(row, "CNTY_NAME"),
      city: /county/i.test(jurisdiction) ? null : jurisdiction,
      address,
      developer: null,
      stage: "planned",
      units: units || null,
      minAge: null,
      timing,
      applicationDeadline: null,
      incomeNote: `${affordable} units are reported as lower-income. Rents and income limits are not yet known.`,
      notes: `Reported to the state by ${/county/i.test(jurisdiction) ? jurisdiction : `the City of ${jurisdiction}`}. The record does not give the minimum age, and may not show every homeless set-aside, so confirm both.`,
      sourceName: "City and county approval records",
      sourceUrl: APPROVALS_PAGE,
      applyUrl: null,
    }];
  });
}

async function query(sql: string): Promise<Row[]> {
  const body = (await (await fetchOk(`${SQL}?${new URLSearchParams({ sql })}`)).json()) as
    { success: boolean; result?: { records: Row[]; records_truncated?: boolean } };
  // A partial answer would wrongly remove projects, so treat it as a failure.
  if (!body.success || !body.result || body.result.records_truncated) {
    throw new Error("The state approval records returned an incomplete answer");
  }
  return body.result.records;
}

const quoted = (values: string[]) => values.map((v) => `'${v.replace(/'/g, "''")}'`).join(",");

export async function fetchApprovals(rejected: Set<string> = new Set()): Promise<Listing[]> {
  const counties = `upper("CNTY_NAME") IN (${quoted(APPROVAL_COUNTIES.map((c) => c.toUpperCase()))})`;
  const senior = `concat_ws(' ', "PROJECT_NAME", "STREET_ADDRESS") ~* '(senior|elderly|older adult)'`;
  const named = (await Promise.all([APPLICATIONS, ACTIVITY].map(async (table) => {
    const rows = await query(`SELECT * FROM "${table}" WHERE ${counties} AND ${senior}`);
    if (!rows.length) throw new Error("The state approval records returned no senior projects");
    return rows;
  }))).flat();
  const apns = [...new Set(named.map((r) => text(r, "APN")).filter((a) => /\d/.test(a)))];
  const parcels = apns.length
    ? await query(`SELECT * FROM "${ACTIVITY}" WHERE ${counties} AND "APN" IN (${quoted(apns)})`)
    : [];
  const thisYear = Number(pacificDate(new Date()).slice(0, 4));
  const homeless = await fetchHomelessFilings(thisYear - MAX_QUIET_YEARS);
  return buildListings(named, parcels, thisYear, homeless, rejected);
}
