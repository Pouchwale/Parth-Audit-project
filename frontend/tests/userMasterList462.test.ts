// THE USER-WISE MASTER LIST (REQUIREMENTS §462, engine/masterList.ts userWise; the page is pages/UserMasterListPage.tsx).
//
// The owner, 29-Dec-2026: "now i want the user wise master list in the superadmin section that shows which documents are
// assigned to which user . and it should be openable from that master list also". Held here: every active staff account
// once, by name (no super admin, nobody switched off or removed); each person's documents are exactly what the
// document-wise list says of them (who fills it, their level), in F/SYS/02's order; a change of who fills a document moves
// it from one person's list to the other's; every document has a page to open.
// Run: npm run test:unit -- userMasterList462
import test from "node:test";
import assert from "node:assert/strict";
import { documentRepository, ensureSeeded as ensureDocumentsSeeded } from "../src/data/repositories/documentRepository";
import { accessDocOf } from "../src/engine/departmentScope";
import { normalizeAccessRules, type AccessRules } from "../src/engine/accessRules";
import { documentOpenRoute } from "../src/engine/documentRoutes";
import { accountOfPerson, masterAccess, masterSections, setFillers, userWise, type MasterPerson } from "../src/engine/masterList";

ensureDocumentsSeeded();
const all = documentRepository.getAllUnscoped();
const docs = all.map(accessDocOf);
const sections = masterSections(all);
const order = sections.flatMap((s) => s.rows.map((r) => r.id));
const EMPTY: AccessRules = normalizeAccessRules(null);

const KAPILA = "kapila.barad@gpp.local";
const RAGHUNATH = "raghunath.mane@gpp.local";
const person = (id: string, name: string, email: string, extra: Partial<MasterPerson> = {}): MasterPerson => ({ id, name, email, role: "staff", departments: [], active: true, removedAt: null, ...extra });
const PEOPLE: MasterPerson[] = [
  person("a", "Super Admin", "admin@gpp.local", { role: "admin" }),
  person("r", "Raghunath Mane", RAGHUNATH, { departments: ["MNT"] }),
  person("k", "Kapila Barad", KAPILA, { departments: ["QC"] }),
  person("o", "Gone Off", "gone.off@gpp.local", { active: false }),
  person("x", "Removed One", "removed.one@gpp.local", { active: false, removedAt: "2026-10-12T06:00:00.000Z" }),
];

test("§462 every active staff account once, by name; no super admin, nobody switched off or removed", () => {
  const lines = userWise(sections, masterAccess(sections, EMPTY), PEOPLE);
  assert.deepEqual(
    lines.map((l) => l.person.name),
    ["Kapila Barad", "Raghunath Mane"]
  );
});

test("§462 each person's documents are what the rules say of them, in F/SYS/02's order", () => {
  const access = masterAccess(sections, EMPTY);
  for (const line of userWise(sections, access, PEOPLE)) {
    const account = accountOfPerson(line.person);
    const ids = line.documents.map((d) => d.row.id);
    assert.deepEqual(ids, order.filter((id) => ids.includes(id)), `${line.person.name}: in the list's order`);
    for (const id of order) {
      const fills = access.responsible(id).includes(line.person.email);
      const level = access.level(account, id);
      const on = line.documents.find((d) => d.row.id === id);
      if (fills || level !== "none") {
        assert.ok(on, `${line.person.name} has ${id}`);
        assert.equal(on!.level, level);
      } else assert.equal(on, undefined, `${line.person.name} does not have ${id}`);
    }
    assert.equal(line.fills, line.documents.filter((d) => d.fills).length);
  }
  const kapila = userWise(sections, access, PEOPLE).find((l) => l.person.email === KAPILA)!;
  assert.ok(kapila.fills > 0, "Kapila fills documents by the owner's table");
});

test("§462 a change of who fills a document moves it from one person's list to the other's", () => {
  const id = order.find((d) => masterAccess(sections, EMPTY).responsible(d).includes(KAPILA))!;
  assert.ok(id, "a document Kapila fills");
  const next = setFillers(EMPTY, docs, id, [RAGHUNATH]);
  const lines = userWise(sections, masterAccess(sections, next), PEOPLE);
  const fillsOf = (email: string) => lines.find((l) => l.person.email === email)!.documents.filter((d) => d.fills).map((d) => d.row.id);
  assert.ok(fillsOf(RAGHUNATH).includes(id), "Raghunath now fills it");
  assert.ok(!fillsOf(KAPILA).includes(id), "Kapila no longer fills it");
});

test("§462 every document on anybody's list has a page to open", () => {
  const byId = new Map(all.map((d) => [d.id, d] as const));
  for (const line of userWise(sections, masterAccess(sections, EMPTY), PEOPLE)) {
    for (const d of line.documents) {
      const route = documentOpenRoute(byId.get(d.row.id)!);
      assert.ok(route.startsWith("/") && route.length > 1, `${d.row.id} opens at ${route}`);
    }
  }
});
