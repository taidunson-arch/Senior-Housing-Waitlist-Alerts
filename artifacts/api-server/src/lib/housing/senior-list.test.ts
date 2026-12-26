import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { before, describe, it, mock } from "node:test";
import { parseSeniorList } from "./senior-list";
import type { Listing } from "./types";

// Statuses age out, so the tests run as of the sample edition. Paths are
// relative to the package folder, where the test script runs.
mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-26T20:00:00Z") });

const sample = async (name: string) =>
  new Uint8Array(await readFile(`test-fixtures/openhouse-2026-12-${name}.pdf`));

describe("saved December 2026 edition", () => {
  let all: Listing[];
  let sf: Listing[];
  before(async () => {
    all = await parseSeniorList(await sample("all-county"), "all.pdf");
    sf = await parseSeniorList(await sample("sf"), "sf.pdf", "SF");
  });
  const names = (list: Listing[]) => list.map((l) => `${l.county}: ${l.name} ${l.minAge}`);

  it("publishes exactly the senior-only properties", () => {
    assert.deepEqual(names(all), [
      "Alameda: Sacramento Senior Homes 55",
      "Alameda: Allen Temple Manor 62",
      "Alameda: Allen Temple Gardens 62",
      "Alameda: Allen Temple Arms I / II 62",
      "Alameda: Sojourner Truth Manor 62",
      "Alameda: Northgate Terrace 62",
      "Alameda: Clara E. Chan Lee 55",
      "Alameda: Sylvester Rutledge Manor 55",
      "Alameda: Beth Eden 62",
      "Alameda: Bishop Roy C. Nichols 62",
      "Alameda: Bancroft Senior Homes 62",
      "Contra Costa: Eskaton Hazel Shirley Manor 62",
      "Contra Costa: Casa Adobe Apartments 62",
      "Contra Costa: Golden Oak Manor 62",
      "Marin: Nova Ro I, II, III 62",
      "Marin: Warner Creek 62",
      "Marin: Martinelli House 62",
      "San Mateo: Casa De Redwood 62",
      "San Mateo: Rotary Terrace 62",
      "San Mateo: Lesley Plaza 62",
      "San Mateo: Village at the Crossing 55",
    ]);
    // Family, veteran, disability and homeless rows are all absent. Bethany
    // Center and Fellowship Manor state an age but also admit by disability.
    assert.deepEqual(names(sf), [
      "San Francisco: Silvercrest Residence 55",
      "San Mateo: Rotary Plaza 62",
    ]);
  });

  it("joins rows split across pages", () => {
    const find = (name: string) => all.find((l) => l.name === name)!;
    // The age rule and income limit are on the second page of each.
    assert.equal(find("Bancroft Senior Homes").minAge, 62);
    assert.match(find("Bancroft Senior Homes").incomeNote!, /\$51,800\/yr/);
    assert.equal(find("Lesley Plaza").minAge, 62);
    assert.match(find("Lesley Plaza").notes!, /email the completed application/);
  });
});

/**
 * A minimal PDF with the list's ruled table. Each page is a county heading and
 * rows of five cells; "\n" separates lines within a cell.
 */
interface Page {
  county?: string;
  rows: string[][];
  /** Draw no table borders, as if the list were laid out another way. */
  borderless?: boolean;
  /** Leave out the line between these row numbers. */
  unruled?: number;
}

function pdf(pages: Page[]): Uint8Array {
  const edges = [20, 160, 300, 440, 600, 750];
  const escape = (s: string) => s.replace(/[\\()]/g, "\\$&");
  const objects = ["<< /Type /Catalog /Pages 2 0 R >>", "", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"];
  const kids: string[] = [];
  for (const page of pages) {
    const out: string[] = [];
    const write = (x: number, y: number, s: string) => out.push(`BT /F1 8 Tf ${x} ${y} Td (${escape(s)}) Tj ET`);
    write(20, 780, "December 2026");
    write(20, 765, `${page.county ?? "ALAMEDA"} COUNTY`);
    let y = 740;
    const rules = [y];
    page.rows.forEach((row, r) => {
      const cells = row.map((c) => c.split("\n"));
      cells.forEach((lines, c) => lines.forEach((line, i) => write(edges[c]! + 4, y - 12 - i * 10, line)));
      y -= 16 + Math.max(...cells.map((lines) => lines.length)) * 10;
      if (page.unruled !== r) rules.push(y);
    });
    if (!page.borderless) {
      for (const rule of rules) out.push(`20 ${rule} 730 0.5 re f`);
      for (const x of edges) out.push(`${x} ${y} 0.5 ${740 - y} re f`);
    }
    const stream = out.join("\n");
    kids.push(`${objects.length + 1} 0 R`);
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 800 800] /Resources << /Font << /F1 3 0 R >> >> /Contents ${objects.length + 2} 0 R >>`);
    objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  }
  objects[1] = `<< /Type /Pages /Kids [${kids.join(" ")}] /Count ${kids.length} >>`;
  let file = "%PDF-1.4\n";
  const offsets = objects.map((body, i) => {
    const at = file.length;
    file += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return `${String(at).padStart(10, "0")} 00000 n \n`;
  });
  const xref = file.length;
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.join("")}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new TextEncoder().encode(file);
}

const HEADINGS = ["PROPERTY", "TYPE OF UNITS / RENT", "ELIGIBILITY", "ACCESSIBILITY / AMENITIES", "HOW TO APPLY?"];

function row(name: string, rule = "Senior Housing 62+", extra = ""): string[] {
  return [
    `${name}\n1 Main Street\nOakland, CA 94601\n(510) 555-0100`,
    `1BR: $900/mo\n${rule}`,
    "Minimum income: none\nMaximum income: 1 person: $50,000/yr",
    extra || "Elevator",
    "WAITLIST OPEN\nAs of 12/1/26",
  ];
}

const five = ["One", "Two", "Three", "Four", "Five"].map((n) => row(n));
const table = (...rows: string[][]): Page => ({ rows: [HEADINGS, ...rows] });
const read = (...pages: Page[]) => parseSeniorList(pdf(pages), "list.pdf");
const published = async (...pages: Page[]) => (await read(...pages)).map((l) => l.name);
const ALL_FIVE = ["One", "Two", "Three", "Four", "Five"];

describe("row filtering", () => {
  it("leaves out family, veteran, disability and homeless rows", async () => {
    assert.deepEqual(await published(table(
      ...five,
      row("Family", "Senior Housing 62+\nFamily Housing"),
      row("Veteran", "Senior Housing 62+\nVeteran preference"),
      row("Disability", "Senior Housing 62+\nor disability"),
      row("Homeless", "Senior Housing 62+", "Some units for homeless"),
      row("No age", "All ages"),
    )), ALL_FIVE);
  });

  it("applies a rule found on the next page to the row it belongs to", async () => {
    const tail = ["", "", "", "Units set aside for homeless", ""];
    assert.deepEqual(await published(table(...five, row("Split")), { rows: [tail] }), ALL_FIVE);
  });
});

describe("unrecognized layouts publish nothing", () => {
  const rejects = (why: RegExp, ...pages: Page[]) => assert.rejects(read(...pages), why);

  it("accepts the generated layout itself", async () => {
    assert.deepEqual(await published(table(...five)), ALL_FIVE);
  });

  it("property rows on a page without table borders", () =>
    rejects(/without a table/, table(...five), { rows: [row("Lost")], borderless: true }));

  it("reordered columns", () => {
    const swap = ([a, b, c, d, e]: string[]) => [b!, a!, c!, d!, e!];
    return rejects(/column headings/, { rows: [HEADINGS, ...five].map(swap) });
  });

  it("renamed column", () =>
    rejects(/column headings/, { rows: [HEADINGS.map((h) => h.replace("ELIGIBILITY", "WHO QUALIFIES")), ...five] }));

  it("a county table without headings", () =>
    rejects(/without column headings/, table(...five), { county: "MARIN", rows: [row("Six")] }));

  it("two rows with no line between them", () =>
    rejects(/Could not separate rows/, { ...table(...five), unruled: 1 }));

  it("a new property that looks like the rest of the row above", () => {
    const odd = row("Odd", "Family Housing");
    odd[2] = "Income limits apply";
    odd[4] = "Call for details";
    return rejects(/no recognizable start/, table(...five, odd));
  });

  it("a leftover that looks like a new property", () =>
    rejects(/without an address/, table(...five), { rows: [["", "", "Minimum income: none", "", ""]] }));

  it("a leftover carried into another county", () =>
    rejects(/Unrecognized layout/, table(...five), {
      county: "MARIN", rows: [HEADINGS, ["", "", "", "Pets: no", ""]],
    }));
});
