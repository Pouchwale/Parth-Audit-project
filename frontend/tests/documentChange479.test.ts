// F/SYS/03 FILLED FROM WHAT IS PICKED (REQUIREMENTS §479; the owner, 30-Dec-2026).
// Run: npm run test:unit -- documentChange479
import test from "node:test";
import assert from "node:assert/strict";
import { ensureSeeded as ensureDocumentsSeeded, documentRepository } from "../src/data/repositories/documentRepository";
import { ensureSeeded as ensureMasterSeeded, masterRepository } from "../src/data/repositories/masterRepository";
import { ensureSeeded as ensureRecordsSeeded } from "../src/data/repositories/recordRepository";
import { getLogSheetLayout } from "../src/data/seed/logSheetLayouts";
import { autoFillRecord } from "../src/engine/autoFill";
import { startingData } from "../src/engine/recordCrud";
import type { LogSheetData } from "../src/types";
import {
  changeWords,
  controlledDocuments,
  designationOf,
  documentChangeFill,
  documentKey,
  documentOption,
  documentPicked,
  kindForMachine,
  listDate,
  nextChangeRequestId,
  NO_MACHINE,
  withChangeWords,
  wordsOfPicked,
  type ChangeMachine,
} from "../src/engine/documentChange";

ensureDocumentsSeeded();
ensureMasterSeeded();
ensureRecordsSeeded();

const DOC = "sys-document-change";
const docs = controlledDocuments();
const by = (no: string) => docs.find((d) => documentKey(d.no) === documentKey(no))!;
const M87: ChangeMachine = { no: "M-87", description: "Standy Zipper pouch machine", manufacturer: "Star Technologies", model: "400SP-437", country: "India", department: "Pouching", installed: "2026-06-15" };
/** What a person signs or decides. */
const BY_HAND = ["requestedBySign", "verifiedBy", "requestApproved", "approvedBySign", "dateOfApproval"];

test("the documents to pick: the formats at DCRS's revision, then the master lists' own lines", () => {
  assert.ok(docs.length > 100, `${docs.length} documents`);
  assert.equal(by("F/MNT/01").revisionNo, "00");
  const complaint = by("FLEXO/PRO/MKT/03");
  assert.equal(complaint.no, "FLX/PRO/MKT/03");
  assert.equal(complaint.revisionNo, "02");
  assert.ok(!docs.some((d) => documentKey(d.no) === "FQC41"), "an obsolete format is not offered");
  assert.equal(documentPicked(documentOption(complaint), docs), complaint);
  assert.equal(documentPicked("Procedure for", docs), null, "a title half typed picks nothing");
  assert.equal(listDate("01.12.21"), "2021-12-01");
  assert.equal(listDate("Merged in one sheet"), "");
});

test("a document picked fills its number, revision, date, the new title and the next revision, and signs nothing", () => {
  const d = by("FLX/PRO/MKT/03");
  const f = documentChangeFill(DOC, "currentDocumentTitle", documentOption(d), {}, () => docs)!;
  assert.equal(f.currentDocumentNo, d.no);
  assert.equal(f.currentRevisionNo, "02");
  assert.equal(f.currentDate, "2026-07-15");
  assert.equal(f.documentTitle, d.title);
  assert.equal(f.revisionNo, "03");
  assert.match(f.descriptionOfChange, /from Rev\. 02 to Rev\. 03 to add root cause analysis/);
  assert.match(f.reasonForChange, /Customer audit/);
  assert.equal(f.requestSource, "Audit Observation");
  for (const k of BY_HAND) assert.ok(!(k in f), k);
  const removal = documentChangeFill(DOC, "currentDocumentTitle", documentOption(d), { requestType: "Existing Document Removal" }, () => docs)!;
  assert.equal(removal.revisionNo ?? "", "");
  assert.ok(!("descriptionOfChange" in removal));
  assert.equal(documentChangeFill(DOC, "currentDocumentTitle", documentOption(d), { requestType: "New Document Introduction" }, () => docs), null);
  assert.equal(documentChangeFill("qc-master-list", "currentDocumentTitle", documentOption(d), {}, () => docs), null);
});

test("another document picked: the words follow it, what a person wrote stays", () => {
  const a = documentChangeFill(DOC, "currentDocumentTitle", documentOption(by("FLX/PRO/MKT/03")), {}, () => docs)!;
  const own = { ...a, pstlComments: "My own words." };
  const b: Record<string, string> = { ...own, ...documentChangeFill(DOC, "currentDocumentTitle", documentOption(by("FLX/PRO/PRD/01")), own, () => docs)! };
  assert.match(b.descriptionOfChange, /Inventory app/);
  assert.equal(b.pstlComments, "My own words.");
  assert.equal(b.response4, "No");
});

test("a machine: its details in the words, F/MNT/01 at its own revision, every key a box of the format", () => {
  const w = changeWords("pouch-machine", {}, M87, docs)!;
  assert.equal(w.currentDocumentNo, "F/MNT/01");
  assert.equal(w.revisionNo, "00");
  assert.match(w.descriptionOfChange, /M-87 \(Star Technologies, Model 400SP-437, Country of origin: India\), in the Pouching department/);
  assert.match(w.descriptionOfChange, /Installation date: 15\.06\.2026/);
  assert.match(w.pstlComments, /M-87/);
  const layout = getLogSheetLayout(DOC)!;
  const fields = new Map([...layout.headerFields, ...(layout.footerFields ?? [])].map((f) => [f.key, f]));
  const kinds = ["pouch-machine", "gravure-machine", "cutting-machine", "other-machine", "customer-audit", "system-app"] as const;
  for (const kind of kinds) {
    const words = changeWords(kind, { documentTitle: "Procedure for Flexo Department", currentDocumentNo: "FLX/PRO/PRD/01", currentRevisionNo: "00", revisionNo: "01" }, M87, docs)!;
    for (const [k, v] of Object.entries(words)) {
      assert.ok(fields.has(k), `${kind}: ${k}`);
      assert.ok(!BY_HAND.includes(k), `${kind}: ${k} is a person's`);
      const options = fields.get(k)!.options;
      if (options) assert.ok(options.includes(v), `${kind}: ${k} = ${v}`);
      assert.ok(!/undefined|\(\)|  /.test(v), `${kind}: ${k}: ${v}`);
    }
  }
  assert.equal(changeWords("pouch-machine", {}, NO_MACHINE, docs), null, "no machine, no words");
  assert.equal(changeWords("customer-audit", {}, M87, docs), null, "no procedure, no words");
  assert.equal(kindForMachine("Gravure Combo printing machine"), "gravure-machine");
});

test("words put in: blank boxes and the last pick's own words only, a person's words named", () => {
  const first = withChangeWords({ reasonForChange: "Mine" }, { reasonForChange: "A", pstlComments: "B", impact1: "C" });
  assert.deepEqual(first, { header: { reasonForChange: "Mine", pstlComments: "B", impact1: "C" }, kept: ["reasonForChange"] });
  const second = withChangeWords(first.header, { reasonForChange: "D", pstlComments: "E" }, { reasonForChange: "A", pstlComments: "B", impact1: "C" });
  assert.deepEqual(second, { header: { reasonForChange: "Mine", pstlComments: "E", impact1: "" }, kept: ["reasonForChange"] });
});

test("a machine after a picked procedure: every box the pick filled follows, nothing to ask", () => {
  const title = documentOption(by("FLX/PRO/MKT/03"));
  const h = { currentDocumentTitle: title, ...documentChangeFill(DOC, "currentDocumentTitle", title, {}, () => docs)! };
  const words = changeWords("pouch-machine", h, M87, docs)!;
  const next = withChangeWords(h, words, wordsOfPicked(h, words, () => docs));
  assert.deepEqual(next.kept, []);
  assert.equal(next.header.currentDocumentNo, "F/MNT/01");
  assert.deepEqual(withChangeWords({ ...h, pstlComments: "Mine" }, words, wordsOfPicked({ ...h, pstlComments: "Mine" }, words, () => docs)).kept, ["pstlComments"]);
  // The procedure's own words written again leave its title and number where they are.
  const again = changeWords("customer-audit", h, M87, docs)!;
  assert.deepEqual(withChangeWords(h, again, wordsOfPicked(h, again, () => docs)), { header: h, kept: [] });
});

test("the number, the designation, and a new request with nothing signed", () => {
  assert.equal(nextChangeRequestId("2026-12-30", []), "07/30.12.2026");
  assert.equal(nextChangeRequestId("2026-12-30", ["07/30.12.2026", "3/01.02.2027"]), "08/30.12.2026");
  assert.equal(nextChangeRequestId("2027-01-05", ["07/30.12.2026"]), "01/05.01.2027");
  assert.equal(designationOf("Vishnu Jadav"), "HOD- Flexible packaging");
  assert.equal(designationOf("Nobody At All"), "");
  const doc = documentRepository.getByIdUnscoped(DOC)!;
  const h = (autoFillRecord(doc, "2026-12-30", masterRepository.get(), undefined)!.data as LogSheetData).header as Record<string, string>;
  assert.equal(h.changeRequestId, "07/30.12.2026");
  assert.equal(h.approvedByName, "Shail Patel");
  for (const k of BY_HAND) assert.equal(h[k] ?? "", "", k);
  assert.equal(h.descriptionOfChange ?? "", "");
  // ...and the one New record starts.
  const n = (startingData(doc, "2026-12-30", false) as LogSheetData).header as Record<string, string>;
  assert.deepEqual([n.changeRequestId, n.dateOfChangeRequest, n.approvedByName, n.approvedByDesignation], ["07/30.12.2026", "2026-12-30", "Shail Patel", "CEO"]);
  for (const k of BY_HAND) assert.equal(n[k] ?? "", "", k);
});
