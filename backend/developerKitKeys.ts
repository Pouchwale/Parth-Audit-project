// THE DEVELOPER KIT'S KEY LIST (REQUIREMENTS §499; the owner, 2-Jan-2027: "create the developer kit, end points, api
// inside frontend in superadmin so in that i can give api, end point and make all module api"; read only).
//
// The super admin makes a key for another system (the GP3 portal, an online page of scores), with the modules it may
// read. The key is shown once, when it is made; this list keeps only its SHA-256 digest, so neither DCRS nor its database
// can show it again. DCRS's server writes the list (backend/developerKitRoutes.ts) to app_storage scope "developer-kit",
// a scope the browsers' /api/storage never serves; the Scores API program reads it read only and checks a key against it
// (backend/developerKitApi.ts). Nothing here reads or writes: these are the list's rules alone.
import crypto from "node:crypto";
import { PLANT_DEPARTMENTS } from "../frontend/src/data/seed/documentDepartments.ts";
import { isApiKey, publicApiKey, type ApiKey, type PublicApiKey } from "./dcrsApiKeys.ts";

export const KIT_SCOPE = "developer-kit";
export const KIT_KEY = "keys";
/** What a key may read: DCRS's departments, then the scores (§488). */
export const KIT_MODULES: readonly string[] = [...PLANT_DEPARTMENTS.map((d) => d.code), "SCORES"];
const LONGEST_NAME = 60;
const KEY_PREFIX = "dcrs_kit_";

export interface KitKey {
  id: string;
  name: string;
  modules: string[];
  active: boolean;
  digest: string;
  createdAt: string;
  createdBy: string;
}

export interface KitList {
  keys: KitKey[];
  publicAddress: string;
  /** The DCRS API's keys (§501, backend/dcrsApiKeys.ts), kept in the same item so one write never loses the other. */
  apiKeys: ApiKey[];
}

export type PublicKitKey = Omit<KitKey, "digest">;

const EMPTY = (): KitList => ({ keys: [], publicAddress: "", apiKeys: [] });

export function digestOf(key: string): string {
  return crypto.createHash("sha256").update(key).digest("hex");
}

export function newKey(): string {
  return KEY_PREFIX + crypto.randomBytes(32).toString("hex");
}

const isKey = (k: unknown): k is KitKey => {
  const o = k as Record<string, unknown>;
  return (
    !!o &&
    typeof o.id === "string" &&
    typeof o.name === "string" &&
    Array.isArray(o.modules) &&
    typeof o.active === "boolean" &&
    typeof o.digest === "string" &&
    typeof o.createdAt === "string" &&
    typeof o.createdBy === "string"
  );
};

/** The stored list; missing or broken is an empty list, so a fresh plant has no keys rather than an error. */
export function parseKitList(value: string | null): KitList {
  if (!value) return EMPTY();
  try {
    const o = JSON.parse(value) as Record<string, unknown>;
    if (!o || !Array.isArray(o.keys)) return EMPTY();
    return { keys: o.keys.filter(isKey), publicAddress: typeof o.publicAddress === "string" ? o.publicAddress : "", apiKeys: Array.isArray(o.apiKeys) ? o.apiKeys.filter(isApiKey) : [] };
  } catch {
    return EMPTY();
  }
}

/** True when a list is stored but cannot be read: then no key works, and the super admin's page says so (§501). */
export function isBrokenKitList(value: string | null): boolean {
  if (!value) return false;
  try {
    const o = JSON.parse(value) as Record<string, unknown>;
    return !o || !Array.isArray(o.keys) || (o.apiKeys !== undefined && (!Array.isArray(o.apiKeys) || !o.apiKeys.every(isApiKey)));
  } catch {
    return true;
  }
}

export function addKey(
  list: KitList,
  input: { name: string; modules: string[] },
  by: string,
  now: Date
): { list: KitList; key: string; made: PublicKitKey } | { wrong: string } {
  const name = String(input.name ?? "").trim();
  if (!name) return { wrong: "Give the key a name: who it is for." };
  if (name.length > LONGEST_NAME) return { wrong: `The name must be at most ${LONGEST_NAME} letters.` };
  if (list.keys.some((k) => k.name.toLowerCase() === name.toLowerCase())) return { wrong: `There is already a key named ${name}.` };
  const modules = [...new Set((Array.isArray(input.modules) ? input.modules : []).map((m) => String(m).trim().toUpperCase()))];
  if (modules.length === 0) return { wrong: "Tick at least one module the key may read." };
  const unknown = modules.find((m) => !KIT_MODULES.includes(m));
  if (unknown) return { wrong: `There is no module ${unknown}.` };
  const key = newKey();
  const made: KitKey = {
    id: `kit-${crypto.randomBytes(6).toString("hex")}`,
    name,
    modules: KIT_MODULES.filter((m) => modules.includes(m)),
    active: true,
    digest: digestOf(key),
    createdAt: now.toISOString(),
    createdBy: by,
  };
  const { digest: _digest, ...shown } = made;
  return { list: { ...list, keys: [...list.keys, made] }, key, made: shown };
}

export function setActive(list: KitList, id: string, active: boolean): KitList | null {
  if (!list.keys.some((k) => k.id === id)) return null;
  return { ...list, keys: list.keys.map((k) => (k.id === id ? { ...k, active } : k)) };
}

export function removeKey(list: KitList, id: string): KitList | null {
  if (!list.keys.some((k) => k.id === id)) return null;
  return { ...list, keys: list.keys.filter((k) => k.id !== id) };
}

/** The address the other systems call (the tunnel's), shown on the page's links: https, no path; empty clears it. */
export function setAddress(list: KitList, address: string): KitList | { wrong: string } {
  const said = String(address ?? "").trim().replace(/\/+$/, "");
  if (!said) return { ...list, publicAddress: "" };
  let url: URL;
  try {
    url = new URL(said);
  } catch {
    return { wrong: "The address must be a web address like https://example.ngrok-free.dev." };
  }
  if (url.protocol !== "https:") return { wrong: "The address must start with https://." };
  if (url.pathname !== "/" || url.search || url.hash) return { wrong: "Give the address alone, with nothing after the name." };
  return { ...list, publicAddress: url.origin };
}

export function publicList(list: KitList, now: Date = new Date()): { keys: PublicKitKey[]; publicAddress: string; apiKeys: PublicApiKey[] } {
  return { keys: list.keys.map(({ digest: _digest, ...k }) => k), publicAddress: list.publicAddress, apiKeys: list.apiKeys.map((k) => publicApiKey(k, now)) };
}

/** The switched-on key that is this one, compared by digest in constant time; null for any other. */
export function findKey(list: KitList, given: string): KitKey | null {
  if (!given) return null;
  const wanted = Buffer.from(digestOf(given), "hex");
  let found: KitKey | null = null;
  for (const k of list.keys) {
    const have = Buffer.from(k.digest, "hex");
    if (have.length === wanted.length && crypto.timingSafeEqual(have, wanted) && k.active) found = k;
  }
  return found;
}
