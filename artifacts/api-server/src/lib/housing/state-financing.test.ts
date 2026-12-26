import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as XLSX from "xlsx";
import { dedupe } from "./dedupe";
import { planSave } from "./plan-save";
import { fileNumber, hasHomelessUnits, readList } from "./state-financing";

const workbook = (rows: unknown[][], bookType: "xlsx" | "xls" = "xlsx") => {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), "Applicants");
  return XLSX.write(book, { type: "buffer", bookType }) as Buffer;
};

test("reads the August 2024 list, whose headings are not in capitals", () => {
  const list = readList(readFileSync("test-fixtures/ctcac-2024-08-27-applicants.xlsx"), "august", 2024);
  const flagged = list.filter((a) => a.excluded).map((a) => a.name);
  for (const name of ["Rotary Gardens", "Ephesian Legacy Court", "Choice in Aging Senior Housing", "Pacific Avenue Senior Homes"]) {
    assert.ok(flagged.some((f) => f.includes(name)), name);
  }
});

test("finds homeless units under every heading the state has used", () => {
  for (const [heading, value] of [
    ["HOMELESS", "Yes"], ["UNITS FOR HOMELESS", 12], ["UNITS FOR HOMELESS INDIVIDUALS", 34], ["HOMELESS %", "0.25"],
    ["UNITS DESIGNATED FOR HOMELESS HOUSEHOLDS", 5], ["SET ASIDE", "Homeless"], ["NEW CONSTRUCTION SET ASIDES", "Homeless"],
    ["SECONDARY NEW CONSTRUCTION SET ASIDE IF APPLICABLE", "Homeless"], ["CDLAC NC POOL SELECTION: HOMELESS, ELI/VLI, MIP", "Homeless"],
  ] as const) {
    assert.ok(hasHomelessUnits([heading], [value]), heading);
  }
  assert.ok(!hasHomelessUnits(["UNITS FOR HOMELESS", "SET ASIDE", "NC POOL SELECTION: HOMELESS, ELI/VLI, MIP"], [0, "N/A", "MIP"]));
});

test("reads old .xls lists and fails on a list it cannot understand", () => {
  const header = ["CTCAC Number", "Project Name", "Housing Type", "Construction Type", "City", "County"];
  const [found] = readList(workbook([header, ["25-596", "Test Senior Homes", "Seniors", "New Construction", "Davis", "YOLO"]], "xls"), "old", 2025);
  assert.equal(found?.county, "Yolo");
  assert.match(found?.notes ?? "", /CA-25-596/);
  assert.throws(() => readList(workbook([["Title only"]]), "new-layout", 2026), /Unrecognized/);
  assert.throws(() => readList(workbook([header]), "empty", 2026), /Unrecognized/);
});

test("accepts application numbers with or without the CA prefix", () => {
  assert.equal(fileNumber("25-596"), "CA-25-596");
  assert.equal(fileNumber("CA-25-596"), "CA-25-596");
  assert.equal(fileNumber("596"), null);
});

const now = new Date("2026-12-25T12:00:00Z");
const row = (id: string, stage = "open", missedChecks = 0) =>
  ({ id, sourceId: "doorway", data: { stage }, firstSeenAt: now, updatedAt: now, stageChangedAt: null, missedChecks });

test("one missed check changes nothing a visitor sees; two close a portal listing", () => {
  const once = planSave("doorway", [row("a")], [], new Set(), now);
  assert.deepEqual([once.remove.length, once.writes[0]?.data.stage, once.writes[0]?.missedChecks], [0, "open", 1]);
  const twice = planSave("doorway", [row("a", "open", 1)], [], new Set(), now);
  assert.equal(twice.writes[0]?.data.stage, "waitlist_closed");
  assert.deepEqual(planSave("state", [row("a", "planned")], [], new Set(["a"]), now).remove, ["a"]);
});

test("records when a stage changes", () => {
  const plan = planSave("doorway", [row("a", "opening_soon")], [{ id: "a", stage: "open" } as never], new Set(), now);
  assert.equal(plan.writes[0]?.stageChangedAt, now);
});

test("does not match buildings in different cities", () => {
  const at = (name: string, address: string, city: string, rank: number) => ({ rank, data: { county: "Alameda", name, address, city } });
  const rows = [at("A", "100 Main Street", "Oakland", 0), at("B", "100 Main Avenue", "Fremont", 2), at("C", "100 Main St", "Oakland", 2)];
  assert.deepEqual(dedupe(rows, (r) => r.rank).shown.map((r) => r.data.name), ["A", "B"]);
});
