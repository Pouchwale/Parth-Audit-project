// Who is on which document now, for the super admin (REQUIREMENTS §453).
import test from "node:test";
import assert from "node:assert/strict";
import { createPresence, LIVE_SECONDS } from "../presenceRoutes.ts";
import type { PublicUser } from "../auth.ts";

const person = (id: string, name: string): PublicUser => ({ id, name, email: `${id}@example.com`, role: "staff", departments: [] }) as PublicUser;

test("each session's last page is listed, keeps its since while it stays, and drops off when quiet", () => {
  let now = Date.parse("2026-12-18T10:00:00Z");
  const p = createPresence(() => now);
  p.say("s1", person("u1", "Ravi"), { path: "/record/r1", documentId: "hr-induction-operators", formatNo: "F/HR/06", documentName: "Induction", recordId: "r1", recordDate: "2026-12-18", doing: "editing" });
  p.say("s2", person("u2", "Asha"), { path: "/dashboard" });
  now += 30_000;
  p.say("s1", person("u1", "Ravi"), { path: "/record/r1", recordId: "r1", documentId: "hr-induction-operators", doing: "editing" });
  const list = p.list();
  assert.deepEqual(list.map((l) => l.name), ["Asha", "Ravi"]);
  const ravi = list.find((l) => l.name === "Ravi")!;
  assert.equal(ravi.since, "2026-12-18T10:00:00.000Z");
  assert.equal(ravi.doing, "editing");
  now += (LIVE_SECONDS - 10) * 1000;
  assert.deepEqual(p.list().map((l) => l.name), ["Ravi"]);
  p.leave("s1");
  assert.equal(p.list().length, 0);
});

test("what a browser says is cut short and cleaned", () => {
  const p = createPresence(() => 0);
  p.say("s", person("u", "X"), { path: "/x\n".repeat(200), recordDate: "not a date", doing: "anything" });
  const [l] = p.list();
  assert.ok(l.path.length <= 160 && !l.path.includes("\n"));
  assert.equal(l.recordDate, "");
  assert.equal(l.doing, "viewing");
});
