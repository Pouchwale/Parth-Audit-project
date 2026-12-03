import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyLogRows } from "../src/engine/recordDefaults";
import { haraMonthlyFillOnOpen } from "../src/engine/haraMonthlyFill";

test("F/SYS/12: C on every line of a new sheet, on an unfilled earlier one when opened, never over a choice (§419)", () => {
  const rows = emptyLogRows("sys-hara-monthly");
  assert.equal(rows.length, 28);
  assert.ok(rows.every((r) => r.verification === "C" && r.status === ""));
  const old = { header: {}, rows: rows.map((r) => ({ ...r, verification: "" })) };
  assert.ok(haraMonthlyFillOnOpen("sys-hara-monthly", old)!.rows.every((r) => r.verification === "C"));
  old.rows[3].verification = "NC";
  assert.equal(haraMonthlyFillOnOpen("sys-hara-monthly", old), null);
});
