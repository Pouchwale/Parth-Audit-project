// THE ENGINE HOST (REQUIREMENTS §85, backend/engineHost.ts): DCRS's own engine,
// bundled from frontend/src/engineHost/entry.ts and run in a worker, over an
// in-memory stand-in for the stored items. What is proved here:
//   * the bundle is used only while it is newer than every file it was built
//     from, and only when it speaks this server's version;
//   * each request is answered on what is stored NOW — somebody else's write
//     is seen at once — and a department's account is given only its
//     departments' lines, as GET /api/storage gives a browser;
//   * a change is written over every record as stored, other departments'
//     untouched, and the deletions log keeps their lines too;
//   * a stopped worker is started again at the next request.
//   * the engine's clock: a request may be answered at another moment (`now`),
//     and the next one without it is answered on the real clock again;
//   * the server's own jobs (REQUIREMENTS §97), "prepare" and "notifications",
//     run as the system only; a department's account is refused them.
// The routes over it are tested in backend/tests/apiV1Records.test.ts; the jobs
// in backend/tests/notificationJobs.test.ts.
// Run: npm run test:unit -- engineHost
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import type { StoredItem, WriteResult } from "../db.ts";
import { createEngineHost, ENGINE_API_VERSION, engineBundleIsCurrent, type ActivityLine, type EngineCaller, type EngineHost, type EngineStore } from "../engineHost.ts";

const BUNDLE_DIR = path.join(os.tmpdir(), "dcrs-engine-host-tests");

class MemoryStore implements EngineStore {
  items = new Map<string, { value: string; version: number; seq: number }>();
  seq = 0;
  put(key: string, value: unknown): void {
    const now = this.items.get(key);
    this.seq += 1;
    this.items.set(key, { value: typeof value === "string" ? value : JSON.stringify(value), version: (now?.version ?? 0) + 1, seq: this.seq });
  }
  get<T>(key: string): T {
    return JSON.parse(this.items.get(key)?.value ?? "null") as T;
  }
  async itemSeq(_scope: string, key: string): Promise<number | null> {
    return this.items.get(key)?.seq ?? null;
  }
  async readItem(_scope: string, key: string): Promise<StoredItem | null> {
    const i = this.items.get(key);
    return i ? { key, ...i } : null;
  }
  async writeItem(_scope: string, key: string, value: string, baseVersion: number): Promise<WriteResult> {
    const now = this.items.get(key);
    if ((now?.version ?? 0) !== baseVersion) return { ok: false, current: now ? { key, ...now } : null };
    this.put(key, value);
    const w = this.items.get(key)!;
    return { ok: true, version: w.version, seq: w.seq };
  }
}

const record = (id: string, documentId: string, dueDate: string, extra: Record<string, unknown> = {}) => ({
  id,
  documentId,
  periodKey: `${documentId}:${dueDate}:${id}`,
  dueDate,
  status: "In Progress",
  isDemo: false,
  data: { header: {}, rows: [] },
  createdAt: `${dueDate}T04:00:00.000Z`,
  updatedAt: `${dueDate}T05:00:00.000Z`,
  ...extra,
});

const QC: EngineCaller = { userId: "u-qc", userName: "Kapila Barad", email: "qc@test.local", departments: ["QC"], client: "Mitra mobile app" };
const ADMIN: EngineCaller = { userId: "u-admin", userName: "Super Admin", email: "admin@test.local", departments: null, client: "Mitra mobile app" };

describe("the bundle is used only while it is current", () => {
  let dir = "";
  before(() => {
    dir = mkdtempSync(path.join(os.tmpdir(), "dcrs-engine-index-"));
  });
  after(() => rmSync(dir, { recursive: true, force: true }));

  it("older than a file it was built from, of another version, or missing a file: built again", () => {
    const source = path.join(dir, "source.ts");
    const bundle = path.join(dir, "engine-0123456789ab.mjs");
    writeFileSync(source, "export {};");
    writeFileSync(bundle, "export {};");
    const past = new Date(Date.now() - 60_000);
    utimesSync(source, past, past);
    const index = (over: Record<string, unknown> = {}) =>
      writeFileSync(path.join(dir, "current.json"), JSON.stringify({ file: path.basename(bundle), inputs: [source], builtAt: Date.now(), api: ENGINE_API_VERSION, ...over }));
    assert.equal(engineBundleIsCurrent(dir), false, "no index yet");
    index();
    assert.equal(engineBundleIsCurrent(dir), true);
    index({ api: ENGINE_API_VERSION + 1 });
    assert.equal(engineBundleIsCurrent(dir), false, "another version");
    index();
    const later = new Date(Date.now() + 60_000);
    utimesSync(source, later, later);
    assert.equal(engineBundleIsCurrent(dir), false, "a source changed since");
    utimesSync(source, past, past);
    index({ inputs: [source, path.join(dir, "gone.ts")] });
    assert.equal(engineBundleIsCurrent(dir), false, "a source is gone");
  });
});

describe("the host, over a stand-in store", { timeout: 300_000 }, () => {
  let store: MemoryStore;
  let host: EngineHost;
  before(async () => {
    store = new MemoryStore();
    store.put("records", [record("rec-hr-1", "daily-pest-monitoring", "2026-09-01", { status: "Submitted", data: { isHoliday: false, checkpoints: {}, checker: "Roshni", timeOfChecking: "09:00", summaryActions: [], rodentCatches: [], photos: [] } })]);
    store.put("deletions", [{ id: "del-hr-old", recordId: "rec-hr-gone", documentId: "daily-pest-monitoring", documentName: "Daily Pest Control Monitoring Record", dueDate: "2026-08-01", status: "Due", isDemo: false, deletedBy: "Vinay Bhojak", deletedAt: "2026-08-02T05:00:00.000Z", reason: "Duplicate", historyEntries: 0 }]);
    host = createEngineHost({ store, bundleDir: BUNDLE_DIR });
    await host.warm();
  });
  after(() => host.close());

  it("a department's account holds only its departments' records; the super admin holds all", async () => {
    const qc = await host.read(QC, "records", { from: "2026-09-01", to: "2026-09-01", limit: 200 });
    assert.equal(qc.status, 200);
    assert.ok(!(qc.body as { records: { recordId: string }[] }).records.some((r) => r.recordId === "rec-hr-1"));
    const all = await host.read(ADMIN, "records", { from: "2026-09-01", to: "2026-09-01", limit: 200 });
    assert.ok((all.body as { records: { recordId: string }[] }).records.some((r) => r.recordId === "rec-hr-1"));
  });

  // THE DEVELOPER KIT (REQUIREMENTS §499): a key reads one module whole, asked by its department.
  it("reads the records of one department when asked by department", async () => {
    const ids = async (department: string) =>
      ((await host.read(ADMIN, "records", { from: "2026-09-01", to: "2026-09-01", limit: 200, department })).body as { records: { recordId: string }[] }).records.map((r) => r.recordId);
    assert.ok((await ids("HR")).includes("rec-hr-1"));
    assert.ok(!(await ids("QC")).includes("rec-hr-1"));
  });

  it("lists the documents of one department, each saying its department", async () => {
    const qc = await host.read(ADMIN, "documents", { department: "QC", limit: 200 });
    const docs = (qc.body as { documents: { id: string; department: { code: string } | null }[] }).documents;
    assert.ok(docs.length > 3);
    for (const d of docs) assert.equal(d.department?.code, "QC", d.id);
    const one = await host.read(ADMIN, "document", { id: docs[0].id });
    assert.equal((one.body as { department: { code: string } }).department.code, "QC");
  });

  it("finds records of one department only when a search is asked by department", async () => {
    const hits = async (department: string) =>
      JSON.stringify((await host.read(ADMIN, "search", { q: "Roshni", from: "2026-09-01", to: "2026-09-01", department })).body);
    assert.ok((await hits("HR")).includes("rec-hr-1"));
    assert.ok(!(await hits("QC")).includes("rec-hr-1"));
  });

  it("counts only the asked department's records in a search's total, with or without dates", async () => {
    const ask = async (department?: string) => (await host.read(ADMIN, "search", { q: "Roshni", ...(department ? { department } : {}) })).body as { total: number; hits: unknown[] };
    const all = await ask();
    const qc = await ask("QC");
    const hr = await ask("HR");
    assert.equal(qc.total, qc.hits.length);
    assert.equal(hr.total, hr.hits.length);
    assert.ok(qc.total < all.total && hr.total < all.total, `QC ${qc.total}, HR ${hr.total}, all ${all.total}`);
  });

  it("lists every HR Master line with four fields when asked for all, and still wants q otherwise", async () => {
    const all = await host.read(ADMIN, "people", { all: true });
    assert.equal(all.status, 200);
    const people = (all.body as { people: Record<string, unknown>[]; total: number }).people;
    assert.ok(people.length > 5);
    assert.equal((all.body as { total: number }).total, people.length);
    for (const p of people) assert.deepEqual(Object.keys(p).sort(), ["department", "designation", "gp3No", "name"]);
    assert.equal((await host.read(ADMIN, "people", {})).status, 400);
  });

  it("what somebody else stored is seen at the next request", async () => {
    const records = store.get<unknown[]>("records");
    store.put("records", [...records, record("rec-qc-browser", "qc-viscosity", "2026-09-10")]);
    const r = await host.read(QC, "record", { id: "rec-qc-browser" });
    assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 300));
  });

  it("a change is laid over every record as stored; the deletions log keeps other departments' lines", async () => {
    const lines: ActivityLine[] = [];
    const hrBefore = JSON.stringify(store.get<{ id: string }[]>("records").find((r) => r.id === "rec-hr-1"));
    const opened = await host.change(QC, "open", { documentId: "qc-viscosity", date: "2026-09-11" }, (l) => lines.push(l));
    assert.equal(opened.status, 201);
    const id = (opened.body as { record: { recordId: string } }).record.recordId;
    const stored = store.get<{ id: string }[]>("records");
    assert.ok(stored.some((r) => r.id === id));
    assert.equal(JSON.stringify(stored.find((r) => r.id === "rec-hr-1")), hrBefore, "Human Resources' record, byte for byte");
    assert.ok(lines.every((l) => l.detail.startsWith("Through Mitra mobile app")));

    const gone = await host.change(QC, "action", { id, action: "delete", reason: "Opened by mistake" }, () => undefined);
    assert.equal(gone.status, 200);
    const log = store.get<{ id: string; recordId: string; reason: string }[]>("deletions");
    assert.equal(log[0].recordId, id);
    assert.equal(log[0].reason, "Through Mitra mobile app: Opened by mistake");
    assert.ok(log.some((d) => d.id === "del-hr-old"), "the HR line is kept");
    assert.ok(!store.get<{ id: string }[]>("records").some((r) => r.id === id));
  });

  // F/QC-10 STATEMENT OF COMPLIANCE – SHRINK SLEEVES (the owner's paper of 14-Oct-2026, §111 part 8): its words are in
  // data/seed/complianceStatements.ts as the paper prints them, its labels with their colons ("Manufacturer:"), so the
  // phone's text gives such a label ONE colon, never "Manufacturer::". (Held skipped until the words were in.)
  it("F/QC-10, the shrink sleeves' statement, is read through the phone by its number in any spelling (§111 part 8)", async () => {
    for (const id of ["F QC 10", "FQC10", "f-qc-10", "F/QC-10"]) {
      const sleeves = await host.read(QC, "document", { id });
      assert.equal(sleeves.status, 200, `${id}: ${JSON.stringify(sleeves.body).slice(0, 200)}`);
      const body = sleeves.body as { id: string; referenceOnly: boolean; issued: { title: string; text: string } };
      assert.equal(body.id, "soc-shrink-sleeves", id);
      assert.equal(body.referenceOnly, true);
      assert.equal(body.issued.title, "STATEMENT OF COMPLIANCE – SHRINK SLEEVES");
      assert.ok(body.issued.text.includes("Usable for packers of products max up to 30 Deg C."), id);
      assert.ok(body.issued.text.includes("Manufacturer:\n") && !body.issued.text.includes("::"), "a label printed with its colon is given one colon");
    }
  });

  it("a Statement of Compliance is read through the phone by its number in any spelling, never taken for the other (§111)", async () => {
    for (const id of ["F QC 09", "FQC09", "f-qc-9", "F/QC/09"]) {
      const r = await host.read(QC, "document", { id });
      assert.equal(r.status, 200, `${id}: ${JSON.stringify(r.body).slice(0, 200)}`);
      const body = r.body as { id: string; referenceOnly: boolean; layout: unknown; issued: { title: string; text: string; sections: { label: string }[]; validUntil: string | null } };
      assert.equal(body.id, "soc-labels", id);
      assert.equal(body.referenceOnly, true);
      assert.equal(body.layout, null);
      assert.equal(body.issued.title, "STATEMENT OF COMPLIANCE – PRESSURE LABELS");
      assert.ok(body.issued.sections.some((x) => x.label === "Product") && body.issued.text.includes("Pressure Labels"), "its words, to show");
    }
    const other = await host.read(QC, "document", { id: "F QC 38" });
    assert.equal((other.body as { id: string }).id, "soc-flexible-packaging");
    // F/QC-10, the shrink sleeves' statement the owner sent on 14-Oct-2026 (§111 part 8): the test above.
    // Asked to open it, the phone is told it is read, and given its words.
    const opened = await host.change(QC, "open", { documentId: "F QC 09" }, () => undefined);
    assert.equal(opened.status, 409);
    const refusal = opened.body as { code: string; document: { id: string }; issued: { title: string } };
    assert.equal(refusal.code, "reference-only");
    assert.equal(refusal.document.id, "soc-labels");
    assert.equal(refusal.issued.title, "STATEMENT OF COMPLIANCE – PRESSURE LABELS");
  });

  it("a number two papers print names one only as its paper prints it; written loosely the phone is asked which (§111)", async () => {
    const viscosity = await host.read(QC, "document", { id: "F-QC-30" });
    assert.equal((viscosity.body as { id: string }).id, "qc-viscosity");
    const minutes = await host.read(QC, "document", { id: "F/QC/30" });
    assert.equal((minutes.body as { id: string }).id, "qc-minutes-of-meetings");
    const loose = await host.read(QC, "document", { id: "F QC 30" });
    assert.equal(loose.status, 400);
    const asked = loose.body as { code: string; candidates: { id: string }[] };
    assert.equal(asked.code, "ambiguous");
    assert.deepEqual(asked.candidates.map((c) => c.id).sort(), ["qc-minutes-of-meetings", "qc-viscosity"]);
  });

  it("answers at another moment when asked (the engine's clock), and on the real clock again after", async () => {
    // Noon, factory time, on Friday 9 October 2026: the same calendar day in every zone from UTC-6 to UTC+14.
    const at = await host.read(ADMIN, "today", {}, { now: new Date("2026-10-09T06:30:00.000Z") });
    assert.equal(at.status, 200);
    assert.equal((at.body as { date: string }).date, "2026-10-09");
    const real = await host.read(ADMIN, "today", {});
    const d = new Date();
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    assert.equal((real.body as { date: string }).date, today);
  });

  it("the server's own jobs run as the system only: a department's account is refused them", async () => {
    const SYSTEM: EngineCaller = { userId: "system", userName: "The assistant", email: "system", departments: null, client: "the server", role: "admin" };
    const plan = await host.read(SYSTEM, "notifications", { accounts: [{ id: "u-admin", name: "Super Admin", email: "admin@test.local", role: "admin", departments: [], active: true }] });
    assert.equal(plan.status, 200);
    assert.ok(Array.isArray((plan.body as { items: unknown[] }).items));
    assert.deepEqual((plan.body as { users: string[] }).users, ["u-admin"]);
    const refusedPlan = await host.read(QC, "notifications", { accounts: [] });
    assert.equal(refusedPlan.status, 403);
    const refusedPrepare = await host.change(QC, "prepare", {}, () => undefined);
    assert.equal(refusedPrepare.status, 403);
    assert.equal((refusedPrepare.body as { code: string }).code, "system-only");
  });

  it("a change's dry run (REQUIREMENTS §113) is a read: it names the lines and writes nothing", async () => {
    const opened = await host.change(QC, "open", { documentId: "qc-adhesive-mixing", date: "2026-09-12" }, () => undefined);
    assert.ok(opened.status === 201 || opened.status === 200, JSON.stringify(opened.body).slice(0, 300));
    const id = (opened.body as { record: { recordId: string } }).record.recordId;
    const version = store.items.get("records")?.version;
    const dry = await host.read(QC, "change", { id, patch: { addItems: { rows: [{ time: "10:00", viscosity: 20.4 }] } }, dryRun: true });
    assert.equal(dry.status, 200, JSON.stringify(dry.body).slice(0, 300));
    const body = dry.body as { dryRun: boolean; added: { id: string; words: string }[]; removed: string[] };
    assert.equal(body.dryRun, true);
    assert.equal(body.added.length, 1);
    assert.match(body.added[0].words, /10:00/);
    assert.equal(store.items.get("records")?.version, version, "nothing was written");
    const stored = store.get<{ id: string; data: { rows: unknown[] } }[]>("records").find((r) => r.id === id)!;
    assert.ok(!stored.data.rows.some((r) => (r as { time?: string }).time === "10:00"), "the line was not added");
  });

  it("a worker that was stopped is started again", async () => {
    await host.close();
    const r = await host.read(QC, "today", {});
    assert.equal(r.status, 200);
  });
});
