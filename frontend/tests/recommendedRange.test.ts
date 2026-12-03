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
