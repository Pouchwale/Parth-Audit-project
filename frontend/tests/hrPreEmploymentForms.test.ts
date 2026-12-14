// F/HR/04: one form for each Supervisor, HOD, Executive and Assistant on HR Master Data, made, filled and handed in by DCRS
// for the owner to verify and print (REQUIREMENTS §302, §441).
// Run: npm run test:unit -- hrPreEmploymentForms
import test from "node:test";
import assert from "node:assert/strict";
import type { LogSheetData } from "../src/types";
import { documentRepository, ensureSeeded as ensureDocumentsSeeded } from "../src/data/repositories/documentRepository";
import { ensureSeeded as ensureMasterSeeded } from "../src/data/repositories/masterRepository";
import { ensureSeeded as ensureHrSeeded, hrMasterRepository } from "../src/data/repositories/hrMasterRepository";
import { recordRepository } from "../src/data/repositories/recordRepository";
import { filePreEmploymentForms, PRE_EMPLOYMENT_SUBMITTER, takesPreEmploymentForm } from "../src/engine/hrMasterFiling";
import { verifyRecord } from "../src/engine/recordLifecycle";

const DOC = "hr-pre-employment-health";
const forms = () => recordRepository.queryUnscoped({ documentId: DOC, isDemo: false });
const opts = { actorName: "test", isDemo: false };

test("each person in the four roles gets one filled form of their own, handed in, ready to verify; once", () => {
  ensureDocumentsSeeded();
  ensureMasterSeeded();
  ensureHrSeeded();
  for (const d of ["Supervisor", "HOD", "Sr. Executive", "Assistant", "Lab Executive", "Supervision"]) assert.ok(takesPreEmploymentForm({ designation: d }), d);
  for (const d of ["Helper", "Manager", "Operator", "Director"]) assert.ok(!takesPreEmploymentForm({ designation: d }), d);

  const wanted = hrMasterRepository.all().filter((p) => p.fullName.trim() && takesPreEmploymentForm(p));
  assert.ok(wanted.length > 5, `${wanted.length} people in the four roles on the seeded sheet`);
  const { made, submitted, waiting } = filePreEmploymentForms(opts);
  assert.equal(made + waiting.length, wanted.length);
  assert.equal(submitted, made, "every form made is handed in");
  const all = forms();
  assert.equal(all.length, made);
  const names = all.map((r) => String((r.data as LogSheetData).header.name));
  assert.equal(new Set(names).size, names.length, "a different person on every form");
  for (const r of all) {
    const h = (r.data as LogSheetData).header;
    assert.equal(r.status, "Pending Verification");
    assert.equal(r.submittedBy, PRE_EMPLOYMENT_SUBMITTER);
    assert.ok(String(h.deptDesignation ?? "").trim(), `${h.name}: Department & Designation filled`);
    assert.ok((r.data as LogSheetData).rows.every((x) => !x.answer || x.answer === "No"));
    assert.ok(!String(h.signature ?? "").trim(), "the signature is the person's own");
  }

  // The owner verifies one: nothing else asked of him.
  const doc = documentRepository.getById(DOC)!;
  assert.equal(verifyRecord(doc, all[0], "Owner").result.valid, true);

  assert.equal(filePreEmploymentForms(opts).made, 0, "no second form");
  recordRepository.remove(all[1].id);
  assert.equal(filePreEmploymentForms(opts).made, 0, "a deleted form stays deleted");

  // Someone added to the sheet later in one of the roles gets theirs.
  const p = hrMasterRepository.add({ fullName: "Neha Test Shah", department: "ADMIN", designation: "HR Executive" }, "test");
  const later = filePreEmploymentForms(opts);
  assert.equal(later.made, 1);
  const hers = forms().find((r) => (r.data as LogSheetData).header.name === "Neha Test Shah");
  assert.equal(hers?.status, "Pending Verification");
  assert.equal(hrMasterRepository.get(p.id)?.preEmploymentFiled, true);
});
