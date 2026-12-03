// THE RANGE PRINTED ABOVE F-QC-40.A, .B AND .C IS THE RANGE ITS READINGS ARE JUDGED BY (REQUIREMENTS §419).
// Run: npm run test:unit -- recommendedRange
import test from "node:test";
import assert from "node:assert/strict";
import { recommendedBands, RECOMMENDED_40A, RECOMMENDED_40B, RECOMMENDED_40C } from "../src/data/seed/recommendedRange";
import { getLogSheetLayout } from "../src/data/seed/logSheetLayouts";

test("a printed line gives each nominal ± tolerance, with its min and max", () => {
  assert.deepEqual(recommendedBands(RECOMMENDED_40A), [
    { nominal: 25, min: 23, max: 27 },
    { nominal: 45, min: 40, max: 50 },
  ]);
  assert.deepEqual(recommendedBands(RECOMMENDED_40B), [{ nominal: 28, min: 26, max: 30 }]);
  assert.deepEqual(recommendedBands(RECOMMENDED_40C), [{ nominal: 45, min: 43, max: 47 }]);
});

test("F-QC-40.A's temperature and humidity columns are judged by the line printed above them", () => {
  const layout = getLogSheetLayout("qc-temperature-humidity")!;
  const temp = layout.columns.find((c) => c.key === "t0830")!;
  const hum = layout.columns.find((c) => c.key === "t0830Humidity")!;
  assert.deepEqual([temp.nominal, temp.min, temp.max], [25, 23, 27]);
  assert.deepEqual([hum.nominal, hum.min, hum.max], [45, 40, 50]);
  assert.deepEqual(layout.headerFields.find((f) => f.key === "area")?.printedAbove, [RECOMMENDED_40A]);
});

test("F-QC-40.B and F-QC-40.C read their bands from their printed lines", () => {
  const sleeve = getLogSheetLayout("qc-temperature-sleeve")!;
  const sleeveTemp = sleeve.columns.find((c) => c.key === "t0830")!;
  assert.deepEqual([sleeveTemp.nominal, sleeveTemp.min, sleeveTemp.max], [28, 26, 30]);
  const hot = getLogSheetLayout("qc-temperature")!;
  const hotTemp = hot.columns.find((c) => c.key === "t0830")!;
  assert.deepEqual([hotTemp.nominal, hotTemp.min, hotTemp.max], [45, 43, 47]);
});

// A MONTH'S SHEET: a new F-QC-40 sheet has a dated line for every day of its month, 28 to 31, readings left for the person
// (REQUIREMENTS §421).
import { documentRepository, ensureSeeded as ensureDocumentsSeeded } from "../src/data/repositories/documentRepository";
import { masterRepository, ensureSeeded as ensureMasterSeeded } from "../src/data/repositories/masterRepository";
import { createDefaultData } from "../src/engine/recordDefaults";
import type { LogSheetData } from "../src/types";

ensureDocumentsSeeded();
ensureMasterSeeded();

test("a new F-QC-40 sheet has one dated line for every day of its month, readings left blank", () => {
  for (const [id, due, days] of [
    ["qc-temperature-humidity", "2026-02-27", 28],
    ["qc-temperature-sleeve", "2026-04-30", 30],
    ["qc-temperature", "2026-12-15", 31],
  ] as const) {
    const doc = documentRepository.getByIdUnscoped(id)!;
    const data = createDefaultData(doc, due, masterRepository.get()) as LogSheetData;
    assert.equal(data.rows.length, days, `${id} rows`);
    const dates = data.rows.map((r) => String(r.date));
    assert.equal(dates[0], due.slice(0, 8) + "01");
    assert.equal(dates[days - 1], due.slice(0, 8) + String(days).padStart(2, "0"));
    assert.ok(data.rows.every((r) => r.t0830 === null || r.t0830 === ""), `${id} readings blank`);
  }
});
