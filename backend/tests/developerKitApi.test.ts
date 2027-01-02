// THE DEVELOPER KIT'S ADDRESSES ON THE SCORES API PROGRAM (REQUIREMENTS §499), backend/developerKitApi.ts in
// backend/scoresApi.ts:
//   * a key reads its ticked modules and nothing else: another module's list, document or record is "not found";
//   * a key switched off or deleted stops within a minute; a missing or broken key list is no keys;
//   * the old scores key reads the scores only; a kit key reads them only with Scores ticked;
//   * 120 calls a minute per key; no key in a log line; no person-only field in an answer.
// Run: npm run test:unit -- developerKitApi
import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import { addKey, removeKey, setActive, type KitList } from "../developerKitKeys.ts";
import type { EngineAnswer, EngineCaller } from "../engineHost.ts";
import { createScoresApi } from "../scoresApi.ts";

const OLD_KEY = "old-scores-key-0123456789-0123456789-0123";
const NOW = new Date("2027-01-02T10:00:00Z");
let list: KitList = { keys: [], publicAddress: "", apiKeys: [] };
const make = (name: string, modules: string[]): { key: string; id: string } => {
  const out = addKey(list, { name, modules }, "admin@gpp.local", NOW);
  if ("wrong" in out) throw new Error(out.wrong);
  list = out.list;
  return { key: out.key, id: out.made.id };
};
const QC = make("QC portal", ["QC"]);
const HR = make("HR portal", ["HR", "SCORES"]);
const MNT = make("Maintenance board", ["MNT"]);

let stored: string | null = JSON.stringify(list);
let broken = false;
let clock = NOW.getTime();
const asked: { op: string; args: Record<string, unknown>; caller: EngineCaller }[] = [];
const logs: string[] = [];

const doc = (id: string, code: string) => ({ id, formatNo: id, name: id, department: { code, name: code }, route: `/documents/${id}` });
async function read(caller: EngineCaller, op: string, args: Record<string, unknown>): Promise<EngineAnswer> {
  asked.push({ op, args, caller });
  const ok = (body: unknown): EngineAnswer => ({ status: 200, body }) as EngineAnswer;
  switch (op) {
    case "documents":
      return ok({ documents: [doc("qc-viscosity", "QC")], total: 1 });
    case "document":
      if (args.id === "training") return { status: 400, body: { error: "Which one?", code: "ambiguous", candidates: [{ id: "hr-training", formatNo: "F/HR/12", name: "Training record" }] } } as EngineAnswer;
      return args.id === "hr-training" ? ok(doc("hr-training", "HR")) : ok(doc(String(args.id), "QC"));
    case "records":
      if (args.documentId) return ok({ records: [], document: doc(String(args.documentId), "HR") });
      if (args.status === "odd") return { status: 400, body: { error: "status is not one DCRS knows.", code: "bad-request", candidates: [{ id: "hr-training" }], note: "HR things" } } as EngineAnswer;
      return ok({ from: "2027-01-01", to: "2027-01-02", records: [{ recordId: "rec-1", documentId: "qc-viscosity", route: "/records/rec-1", link: "http://x/records/rec-1" }] });
    case "search":
      return ok({ hits: [] });
    case "record":
      return args.id === "rec-hr"
        ? ok({ recordId: "rec-hr", document: { department: { code: "HR" } } })
        : ok({ recordId: String(args.id), document: { department: { code: "QC" } }, editable: true, actions: ["submit"], canSubmit: true, canVerify: false, canReopen: false, problems: [], waiting: 0, route: "/r" });
    case "people":
      return ok({ total: 1, people: [{ gp3No: "GP3.1", name: "A", designation: "Operator", department: "Flexo" }] });
    case "equipment":
      return ok({ total: 1, machines: [{ machineNo: "M-01" }] });
    case "scores":
      return ok({ people: [] });
  }
  return { status: 404, body: { error: "no op" } } as EngineAnswer;
}

let base = "";
let server: Server;
before(async () => {
  const app = createScoresApi({ key: OLD_KEY, accounts: async () => [], read, now: () => clock, log: (l) => logs.push(l), kitList: async () => { if (broken) throw new Error("database down"); return stored; } });
  server = await new Promise<Server>((r) => {
    const s = app.listen(0, "127.0.0.1", () => r(s));
  });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(() => new Promise<void>((r) => server.close(() => r())));

const get = (path: string, key?: string) => fetch(base + path, { headers: key ? { Authorization: `Bearer ${key}` } : {} });
const json = async (path: string, key?: string) => {
  const res = await get(path, key);
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
};

describe("the developer kit's addresses", () => {
  it("says which modules a key may read", async () => {
    const r = await json("/api/v1/modules", QC.key);
    assert.equal(r.status, 200);
    assert.deepEqual(r.body, { name: "QC portal", modules: ["QC"] });
  });

  it("refuses a missing or wrong key", async () => {
    assert.equal((await get("/api/v1/qc/records")).status, 401);
    assert.equal((await get("/api/v1/qc/records", "dcrs_kit_wrong")).status, 401);
  });

  it("reads its own module, in capitals too, and asks the engine for that department only", async () => {
    asked.length = 0;
    const r = await json("/api/v1/QC/records?from=2027-01-01&to=2027-01-02&status=Verified", QC.key);
    assert.equal(r.status, 200);
    const call = asked.find((a) => a.op === "records")!;
    assert.equal(call.args.department, "QC");
    assert.equal(call.args.from, "2027-01-01");
    assert.equal(call.args.status, "Verified");
    assert.equal(call.caller.departments, null);
    assert.match(call.caller.client, /QC portal/);
    assert.equal(JSON.stringify(r.body).includes("route"), false);
    assert.equal(JSON.stringify(r.body).includes("link"), false);
  });

  it("answers another module, an unknown module and another module's things as not found", async () => {
    assert.equal((await get("/api/v1/hr/records", QC.key)).status, 404);
    assert.equal((await get("/api/v1/xyz/records", QC.key)).status, 404);
    assert.equal((await get("/api/v1/qc/records/rec-hr", QC.key)).status, 404);
    assert.equal((await get("/api/v1/qc/documents/hr-training", QC.key)).status, 404);
    assert.equal((await get("/api/v1/people", QC.key)).status, 404);
    assert.equal((await get("/api/v1/equipment", QC.key)).status, 404);
  });

  it("gives one record without the buttons a person would press", async () => {
    const r = await json("/api/v1/qc/records/rec-9", QC.key);
    assert.equal(r.status, 200);
    assert.equal(r.body.recordId, "rec-9");
    for (const gone of ["editable", "actions", "canSubmit", "canVerify", "canReopen", "problems", "waiting", "route"]) assert.equal(gone in r.body, false, gone);
  });

  it("lists documents, searches, and reads one document of its module", async () => {
    asked.length = 0;
    assert.equal((await get("/api/v1/qc/documents", QC.key)).status, 200);
    assert.equal(asked.find((a) => a.op === "documents")!.args.department, "QC");
    assert.equal((await get("/api/v1/qc/documents/qc-viscosity", QC.key)).status, 200);
    assert.equal((await get("/api/v1/qc/records/search?q=batch", QC.key)).status, 200);
    assert.equal(asked.find((a) => a.op === "search")!.args.department, "QC");
  });

  it("gives the HR list to a key with HR, and the machines to a key with Maintenance", async () => {
    asked.length = 0;
    const people = await json("/api/v1/people", HR.key);
    assert.equal(people.status, 200);
    assert.equal(asked.find((a) => a.op === "people")!.args.all, true);
    assert.equal((await get("/api/v1/equipment", MNT.key)).status, 200);
  });

  it("reads the scores with the old key or a kit key with Scores, not with another kit key", async () => {
    assert.equal((await get("/api/v1/scores", OLD_KEY)).status, 200);
    assert.equal((await get("/api/v1/scores", HR.key)).status, 200);
    assert.equal((await get("/api/v1/scores", QC.key)).status, 404);
    assert.equal((await get("/api/v1/qc/records", OLD_KEY)).status, 401);
  });

  it("stops a key switched off or deleted within a minute", async () => {
    stored = JSON.stringify(setActive(list, QC.id, false));
    clock += 61_000;
    assert.equal((await get("/api/v1/qc/records", QC.key)).status, 401);
    stored = JSON.stringify(list);
    clock += 61_000;
    assert.equal((await get("/api/v1/qc/records", QC.key)).status, 200);
    stored = JSON.stringify(removeKey(list, QC.id));
    clock += 61_000;
    assert.equal((await get("/api/v1/qc/records", QC.key)).status, 401);
    stored = JSON.stringify(list);
    clock += 61_000;
  });

  it("knows a key made a moment ago at once, without waiting for the minute", async () => {
    clock += 61_000;
    assert.equal((await get("/api/v1/modules", QC.key)).status, 200, "the list is now held");
    const out = addKey(list, { name: "Fresh board", modules: ["PRD"] }, "admin@gpp.local", NOW);
    if ("wrong" in out) throw new Error(out.wrong);
    stored = JSON.stringify(out.list);
    clock += 1_500;
    assert.equal((await get("/api/v1/prd/documents", out.key)).status, 200);
    stored = JSON.stringify(list);
    clock += 61_000;
  });

  it("reads the key list again for unknown keys at most once a second", async () => {
    clock += 61_000;
    let reads = 0;
    const was = stored;
    const counting = createScoresApi({ key: OLD_KEY, accounts: async () => [], read, now: () => clock, log: () => {}, kitList: async () => { reads++; return was; } });
    const s = await new Promise<Server>((r) => { const x = counting.listen(0, "127.0.0.1", () => r(x)); });
    const at = `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
    for (let i = 0; i < 20; i++) await fetch(`${at}/api/v1/qc/records`, { headers: { Authorization: "Bearer dcrs_kit_nobody" } });
    await new Promise<void>((r) => s.close(() => r()));
    assert.ok(reads <= 2, `read ${reads} times`);
  });

  it("answers another module's document named in documentId as not found, without asking for records", async () => {
    asked.length = 0;
    const r = await get("/api/v1/qc/records?documentId=hr-training", QC.key);
    assert.equal(r.status, 404);
    assert.equal(JSON.stringify(await r.json()).includes("hr-training"), false);
    assert.equal(asked.some((a) => a.op === "records"), false);
    assert.equal((await get("/api/v1/qc/records/search?q=x&documentId=hr-training", QC.key)).status, 404);
    assert.equal((await get("/api/v1/qc/records?documentId=qc-viscosity", QC.key)).status, 200);
  });

  it("never passes on an ambiguous answer's candidates or a refusal's extra fields", async () => {
    const amb = await get("/api/v1/qc/documents/training", QC.key);
    assert.equal(amb.status, 404);
    assert.equal(JSON.stringify(await amb.json()).includes("hr-training"), false);
    const bad = await get("/api/v1/qc/records?status=odd", QC.key);
    assert.equal(bad.status, 400);
    const body = (await bad.json()) as Record<string, unknown>;
    assert.deepEqual(Object.keys(body).sort(), ["code", "error"]);
  });

  it("keeps a held key list for a while when the database cannot be read, then trusts no key", async () => {
    clock += 61_000;
    assert.equal((await get("/api/v1/modules", QC.key)).status, 200);
    broken = true;
    clock += 61_000;
    assert.equal((await get("/api/v1/modules", QC.key)).status, 200, "a short outage keeps the keys");
    clock += 5 * 60_000;
    assert.equal((await get("/api/v1/modules", QC.key)).status, 401, "a long one trusts none");
    broken = false;
    clock += 61_000;
    assert.equal((await get("/api/v1/modules", QC.key)).status, 200);
  });

  it("reads a missing or broken key list as no keys, and the old scores key still works", async () => {
    for (const bad of [null, "{oops"]) {
      stored = bad;
      clock += 61_000;
      assert.equal((await get("/api/v1/qc/records", QC.key)).status, 401);
      assert.equal((await get("/api/v1/scores", OLD_KEY)).status, 200);
    }
    stored = JSON.stringify(list);
    clock += 61_000;
  });

  it("stops one key after 120 calls in a minute while another key goes on", async () => {
    clock += 61_000;
    let last = 0;
    for (let i = 0; i < 121; i++) last = (await get("/api/v1/mnt/documents", MNT.key)).status;
    assert.equal(last, 429);
    assert.equal((await get("/api/v1/qc/documents", QC.key)).status, 200);
  });

  it("never writes a key into a log line", () => {
    for (const k of [QC.key, HR.key, MNT.key, OLD_KEY]) assert.equal(logs.some((l) => l.includes(k)), false);
    assert.ok(logs.some((l) => l.includes("QC portal")));
  });
});
