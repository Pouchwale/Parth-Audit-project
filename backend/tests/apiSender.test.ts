// THE DCRS API'S SENDER (REQUIREMENTS §501), backend/apiSender.ts, against a small receiver of our own on this computer:
//   * a receiver that accepts a wrong key gets no data; one that answers 200 with a web page, or without the id and
//     revision, is not counted as taken; 401/403 to the right key, 404, no answer and a redirect are said in words;
//   * unchanged data is not sent again; changed data is sent once; after the receiver was down, everything that waited
//     arrives; a redirect is not followed; `sequence` still goes up after a restart; a new address gets everything again;
//   * the data sent is the submodule reader's, the GET route's; one run per key at a time; "last used" saved once a minute;
//   * the local control port gives the status and runs Send now.
// Run: node --test tests/apiSender.test.ts (from backend)
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import type { IncomingMessage, Server, ServerResponse } from "node:http";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { after, before, beforeEach, describe, it } from "node:test";
import { createSender, createSenderControl, revisionOf, WHY, type Sender } from "../apiSender.ts";
import type { ScopeData } from "../dcrsApi.ts";
import { addApiKey, removeApiKey, setApiKeyAddress, type ApiKey } from "../dcrsApiKeys.ts";

const SECRET = crypto.randomBytes(32);
type Mode = "good" | "acceptsAll" | "page" | "noConfirm" | "refuse" | "notHere" | "redirect" | "slow" | "down";
let mode: Mode = "good";
let got: { key: string; body: Record<string, unknown> }[] = [];
let otherHits = 0;
let rightKey = "";

const bodyOf = (req: IncomingMessage): Promise<string> =>
  new Promise((r) => {
    let s = "";
    req.on("data", (c) => (s += c));
    req.on("end", () => r(s));
  });
const send = (res: ServerResponse, status: number, body: unknown, type = "application/json"): void => {
  res.writeHead(status, { "Content-Type": type });
  res.end(typeof body === "string" ? body : JSON.stringify(body));
};

let receiver: Server;
let other: Server;
let port = 0;
let otherPort = 0;
const address = (p = "/api/receive") => `http://127.0.0.1:${port}${p}`;

before(async () => {
  other = createServer((_req, res) => {
    otherHits++;
    send(res, 200, { ok: true });
  });
  receiver = createServer(async (req, res) => {
    const text = await bodyOf(req);
    const key = String(req.headers["x-api-key"] ?? "");
    const body = JSON.parse(text || "{}") as Record<string, unknown>;
    got.push({ key, body });
    const confirm = () => send(res, 200, body.type === "test" ? { ok: true, type: "test", revision: body.revision } : { ok: true, id: (body.submodule as { id: string }).id, revision: body.revision });
    switch (mode) {
      case "acceptsAll":
        return confirm();
      case "page":
        return send(res, 200, "<!doctype html><html><body>Sleeping</body></html>", "text/html");
      case "notHere":
        return send(res, 404, { error: "no" });
      case "redirect":
        res.writeHead(302, { Location: `http://127.0.0.1:${otherPort}/api/receive` });
        return res.end();
      case "slow":
        return setTimeout(() => send(res, 200, { ok: true }), 1_500);
      case "down":
        return send(res, 503, { error: "down" });
      default:
        if (key !== rightKey || mode === "refuse") return send(res, 401, { error: "bad key" });
        if (mode === "noConfirm") return send(res, 200, { ok: true });
        return confirm();
    }
  });
  await new Promise<void>((r) => receiver.listen(0, "127.0.0.1", () => r()));
  await new Promise<void>((r) => other.listen(0, "127.0.0.1", () => r()));
  port = (receiver.address() as AddressInfo).port;
  otherPort = (other.address() as AddressInfo).port;
});
after(() => {
  receiver.close();
  other.close();
});

let keys: ApiKey[] = [];
let stateFile = "";
const data: Record<string, ScopeData> = {};
const readScope = async (id: string): Promise<ScopeData> => structuredClone(data[id]);
const listValue = async (): Promise<string> => JSON.stringify({ keys: [], publicAddress: "", apiKeys: keys });
const newSender = (timeoutMs = 5_000): Sender => createSender({ kitList: listValue, readScope, secret: () => SECRET, stateFile, log: () => undefined, timeoutMs });
const dataMessages = () => got.filter((g) => g.body.type === "submodule");
const testMessages = () => got.filter((g) => g.body.type === "test");

beforeEach(() => {
  mode = "good";
  got = [];
  otherHits = 0;
  stateFile = path.join(mkdtempSync(path.join(os.tmpdir(), "dcrs-api-sender-")), "api-sender-state.json");
  data["scores.this-month"] = { count: 1, period: { from: "2027-01-01", to: "2027-01-31" }, rows: [{ id: "GP3.0001", name: "Example Person", score: -20 }] };
  data["scores.last-month"] = { count: 1, period: { from: "2026-12-01", to: "2026-12-31" }, rows: [{ id: "GP3.0001", name: "Example Person", score: 0 }] };
  const out = addApiKey([], { name: "Scores portal", scopes: ["scores.this-month", "scores.last-month"], lasts: "90d", address: address() }, "admin@gpp.local", new Date(), SECRET);
  if ("wrong" in out) throw new Error(out.wrong);
  keys = out.keys;
  rightKey = out.key;
});
const id = () => keys[0].id;

describe("the DCRS API's sender", () => {
  it("proves the connection (wrong key refused, right key confirmed), then sends every submodule whole, in the agreed form", async () => {
    const sender = newSender();
    const status = await sender.runKey(id());
    assert.equal(status?.working, true, status?.problem ?? "");
    assert.equal(status?.confirmed, 2);
    assert.equal(status?.waiting, 0);
    const tests = testMessages();
    assert.equal(tests.length, 2);
    assert.notEqual(tests[0].key, rightKey, "the first test carries a wrong key");
    assert.match(tests[0].key, /^DcrsApi[0-9a-f]{64}$/);
    assert.equal(tests[1].key, rightKey);
    const sent = dataMessages();
    assert.equal(sent.length, 2);
    const m = sent.find((s) => (s.body.submodule as { id: string }).id === "scores.this-month")!.body;
    assert.equal(m.version, 1);
    assert.equal(m.source, "dcrs");
    assert.deepEqual(m.submodule, { id: "scores.this-month", module: "Scores", label: "This month", access: "read" });
    assert.deepEqual(m.data, data["scores.this-month"], "the reader's data, as the GET route answers it");
    assert.equal(m.revision, revisionOf(data["scores.this-month"]));
    assert.ok(typeof m.sentAt === "string");
    const seqs = got.map((g) => g.body.sequence as number);
    assert.ok(seqs.every((s, i) => i === 0 || s > seqs[i - 1]), "sequence only goes up");
    assert.ok(!readFileSync(stateFile, "utf-8").includes(rightKey), "no key in the state file");
  });

  it("does not send unchanged data again; sends changed data once", async () => {
    const sender = newSender();
    await sender.runKey(id());
    got = [];
    await sender.runKey(id());
    assert.equal(got.length, 0, "nothing again, not even a test, once proved");
    data["scores.this-month"] = { ...data["scores.this-month"], rows: [{ id: "GP3.0001", name: "Example Person", score: -30 }] };
    await sender.runKey(id());
    assert.deepEqual(dataMessages().map((g) => (g.body.submodule as { id: string }).id), ["scores.this-month"]);
    got = [];
    await sender.runKey(id());
    assert.equal(got.length, 0);
  });

  it("sends no data to a receiver that accepts a wrong key", async () => {
    mode = "acceptsAll";
    const status = await newSender().runKey(id());
    assert.equal(status?.working, false);
    assert.equal(status?.problem, WHY.wrongKeyAccepted);
    assert.equal(dataMessages().length, 0);
    assert.equal(testMessages().length, 1, "stopped after the wrong-key test");
  });

  it("does not count a 200 web page, or a 200 without the id and revision, as taken", async () => {
    mode = "page";
    let status = await newSender().runKey(id());
    assert.equal(status?.problem, WHY.webPage);
    assert.equal(dataMessages().length, 0);

    mode = "noConfirm";
    status = await newSender().runKey(id());
    assert.equal(status?.problem, WHY.notConfirmed);
    assert.equal(status?.confirmed, 0);
    assert.equal(dataMessages().length, 0, "stopped at the right-key test");
  });

  it("says in words: the right key refused, not at this address, no answer", async () => {
    mode = "refuse";
    assert.equal((await newSender().runKey(id()))?.problem, WHY.refusedKey);
    mode = "notHere";
    assert.equal((await newSender().runKey(id()))?.problem, WHY.notHere);
    mode = "slow";
    assert.equal((await newSender(300).runKey(id()))?.problem, WHY.noAnswer);
  });

  it("does not follow a redirect", async () => {
    mode = "redirect";
    const status = await newSender().runKey(id());
    assert.equal(status?.problem, WHY.redirect);
    assert.equal(otherHits, 0, "the other address got nothing, key or data");
  });

  it("says when the receiver cannot be reached", async () => {
    const closed = createServer();
    await new Promise<void>((r) => closed.listen(0, "127.0.0.1", () => r()));
    const gonePort = (closed.address() as AddressInfo).port;
    await new Promise<void>((r) => closed.close(() => r()));
    keys = (setApiKeyAddress(keys, id(), `http://127.0.0.1:${gonePort}/api/receive`) as { keys: ApiKey[] }).keys;
    assert.equal((await newSender().runKey(id()))?.problem, WHY.unreachable);
  });

  it("sends everything that waited once the receiver is back", async () => {
    const sender = newSender();
    mode = "down";
    const down = await sender.runKey(id());
    assert.equal(down?.working, false);
    assert.match(down?.problem ?? "", /HTTP 503/);
    mode = "good";
    got = [];
    const back = await sender.runKey(id());
    assert.equal(back?.working, true);
    assert.equal(testMessages().length, 2, "proved again after the failure");
    assert.equal(dataMessages().length, 2);
  });

  it("keeps sequence going up after a restart, and proves the connection again", async () => {
    await newSender().runKey(id());
    const last = Math.max(...got.map((g) => g.body.sequence as number));
    got = [];
    data["scores.last-month"] = { ...data["scores.last-month"], count: 2, rows: [...data["scores.last-month"].rows, { id: "GP3.0002", name: "Second", score: 0 }] };
    const restarted = newSender();
    await restarted.runKey(id());
    assert.equal(testMessages().length, 2, "a restart proves again");
    assert.deepEqual(dataMessages().map((g) => (g.body.submodule as { id: string }).id), ["scores.last-month"], "confirmed revisions survive the restart");
    assert.ok(got.every((g) => (g.body.sequence as number) > last));
  });

  it("sends everything again to a new address, the sequence still going up", async () => {
    const sender = newSender();
    await sender.runKey(id());
    const last = Math.max(...got.map((g) => g.body.sequence as number));
    got = [];
    keys = (setApiKeyAddress(keys, id(), address("/api/receive-2")) as { keys: ApiKey[] }).keys;
    await sender.runKey(id());
    assert.equal(testMessages().length, 2);
    assert.equal(dataMessages().length, 2);
    assert.ok(got.every((g) => (g.body.sequence as number) > last));
  });

  it("runs one key once at a time; skips removed keys and keys with no address", async () => {
    const sender = newSender();
    await Promise.all([sender.runKey(id()), sender.runKey(id()), sender.runAll()]);
    assert.equal(testMessages().length, 2, "one proof only");
    assert.equal(dataMessages().length, 2);

    got = [];
    keys = removeApiKey(keys, id(), "admin@gpp.local", new Date()) as ApiKey[];
    assert.equal(await newSender().runKey(id()), null);
    await newSender().runAll();
    assert.equal(got.length, 0);
  });

  it("says when the saved key cannot be unlocked", async () => {
    const sender = createSender({ kitList: listValue, readScope, secret: () => null, stateFile, log: () => undefined });
    assert.equal((await sender.runKey(id()))?.problem, WHY.locked);
    assert.equal(got.length, 0);
  });

  it("saves 'last used' at most once a minute", async () => {
    let clock = Date.parse("2027-01-02T10:00:00Z");
    const sender = createSender({ kitList: listValue, readScope, secret: () => SECRET, stateFile, log: () => undefined, now: () => clock });
    sender.used(id());
    assert.equal((await sender.status()).keys[id()].lastUsedAt, "2027-01-02T10:00:00.000Z");
    clock += 30_000;
    sender.used(id());
    assert.equal((await sender.status()).keys[id()].lastUsedAt, "2027-01-02T10:00:00.000Z");
    clock += 31_000;
    sender.used(id());
    assert.equal((await sender.status()).keys[id()].lastUsedAt, "2027-01-02T10:01:01.000Z");
    assert.ok(existsSync(stateFile) && readFileSync(stateFile, "utf-8").includes("2027-01-02T10:01:01.000Z"));
  });

  it("gives the status and runs Send now on its local control port; a broken list is said", async () => {
    const sender = newSender();
    const control = createSenderControl(sender);
    const srv = await new Promise<Server>((r) => {
      const s = control.listen(0, "127.0.0.1", () => r(s));
    });
    const base = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
    try {
      let st = (await (await fetch(`${base}/status`)).json()) as { listBroken: boolean; keys: Record<string, { working: boolean | null }> };
      assert.equal(st.listBroken, false);
      assert.equal(st.keys[id()].working, null, "not tried yet");
      const now = await fetch(`${base}/send-now/${id()}`, { method: "POST" });
      assert.equal(now.status, 200);
      assert.equal(((await now.json()) as { working: boolean }).working, true);
      st = (await (await fetch(`${base}/status`)).json()) as typeof st;
      assert.equal(st.keys[id()].working, true);
      assert.equal((await fetch(`${base}/send-now/api-none`, { method: "POST" })).status, 404);
      assert.equal((await fetch(`${base}/anything`)).status, 404);
    } finally {
      srv.close();
    }
    const broken = createSender({ kitList: async () => "{broken", readScope, secret: () => SECRET, stateFile, log: () => undefined });
    assert.equal((await broken.status()).listBroken, true);
    const down = createSender({ kitList: () => Promise.reject(new Error("db down")), readScope, secret: () => SECRET, stateFile, log: () => undefined });
    assert.equal((await down.status()).listBroken, true);
  });
});
