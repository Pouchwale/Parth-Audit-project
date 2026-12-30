// IMAGES UPLOADED TO AN F/QC/13 RECORD (the owner, 30-Dec-2026, REQUIREMENTS §468).
// Held to it: F/QC/13 holds four images and has the photo list; other formats have no Upload image button.
// Run: npm run test:unit -- sheetPhotos468
import test from "node:test";
import assert from "node:assert/strict";
import { uploadPhotoLimit, UPLOAD_PHOTO_LIMITS } from "../src/engine/sheetPhotos";
import { lineRulesFor } from "../src/engine/recordLines";

test("§468 F/QC/13 holds four uploaded images", () => {
  assert.equal(uploadPhotoLimit("qc-inprocess-printing"), 4);
  assert.deepEqual(Object.keys(UPLOAD_PHOTO_LIMITS), ["qc-inprocess-printing"]);
});

test("§468 no other format has the Upload image button", () => {
  for (const id of ["qc-inspection-printed-film", "qc-inspection-pouching", "qc-bopp-film", "str-issue-register"]) assert.equal(uploadPhotoLimit(id), 0, id);
});

test("§468 F/QC/13's records list their photos as a line list", () => {
  const keys = lineRulesFor("log-sheet", "qc-inprocess-printing").map((r) => r.key);
  assert.ok(keys.includes("photos"), keys.join(","));
});
