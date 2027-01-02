// THE DCRS API'S KEYS (REQUIREMENTS §501; the owner, 2-Jan-2027: build the API "according to" the API master prompt, the
// OneDesk CRM way, scores only, read only, Send + Ask). The rules of the list alone: nothing here reads the database.
//
// A key is "DcrsApi" and 64 lowercase hex letters (32 random bytes). It is shown once, in the answer that makes it; after
// that only its last 4 letters. DCRS keeps, in the same stored item as the §499 keys (app_storage developer-kit/keys, the
// field apiKeys, a scope the browsers' /api/storage never serves):
//   * its SHA-256 digest, which the /api/v1 routes compare in constant time;
//   * the key itself SEALED (AES-256-GCM, bound to the key's id), because the sender must send it to the other app. The
//     seal's secret is the file backend/data/api-key-secret of the DCRS folder, made by DCRS's server at the first key and
//     read by the Scores API program on the same PC. It is never in the database, a list, a log or the browser.
// A key lasts 30 days, 90 days, a year or until removed. Removed, it stops at once and stays listed as removed; only a
// removed or expired key can be deleted from the list. At most 50 keys work at a time.
import crypto from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { API_KEY_LASTS, API_KEY_PREFIX, scopeById, type ApiAccess, type ApiKeyLasts } from "../frontend/src/data/apiScopes.ts";

export const MOST_WORKING_KEYS = 50;
export const SECRET_FILE_NAME = "api-key-secret";
const SHORTEST_NAME = 2;
const LONGEST_NAME = 60;
const LONGEST_ADDRESS = 500;
const KEY_SHAPE = new RegExp(`^${API_KEY_PREFIX}[0-9a-f]{64}$`);

export interface ApiKeyScope {
  id: string;
  access: ApiAccess;
}

export interface ApiKey {
  id: string;
  name: string;
  digest: string;
  last4: string;
  sealed: string;
  scopes: ApiKeyScope[];
  /** The full address of the other app's one POST route, or null when this key is only asked. */
  address: string | null;
  createdAt: string;
  createdBy: string;
  expiresAt: string | null;
  removedAt: string | null;
  removedBy: string | null;
}

export type ApiKeyState = "active" | "expired" | "removed";
export type PublicApiKey = Omit<ApiKey, "digest" | "sealed"> & { state: ApiKeyState };

const str = (v: unknown): string | null => (typeof v === "string" ? v : null);
const strOrNull = (v: unknown): boolean => v === null || typeof v === "string";

export function isApiKey(v: unknown): v is ApiKey {
  const o = v as Record<string, unknown> | null;
  return (
    !!o &&
    typeof o === "object" &&
    [o.id, o.name, o.digest, o.last4, o.sealed, o.createdAt, o.createdBy].every((x) => typeof x === "string") &&
    Array.isArray(o.scopes) &&
    o.scopes.every((s) => !!s && typeof (s as ApiKeyScope).id === "string" && ((s as ApiKeyScope).access === "read" || (s as ApiKeyScope).access === "act")) &&
    strOrNull(o.address) &&
    strOrNull(o.expiresAt) &&
    strOrNull(o.removedAt) &&
    strOrNull(o.removedBy)
  );
}

export function apiKeyState(k: ApiKey, now: Date): ApiKeyState {
  if (k.removedAt) return "removed";
  if (k.expiresAt && Date.parse(k.expiresAt) <= now.getTime()) return "expired";
  return "active";
}

export const digestOfKey = (key: string): string => crypto.createHash("sha256").update(key).digest("hex");
export const newApiKey = (): string => API_KEY_PREFIX + crypto.randomBytes(32).toString("hex");
export const isApiKeyShape = (s: string): boolean => KEY_SHAPE.test(s);

// ---------------------------------------------------------------------------------------------------------------- SEAL

/** The seal's secret (32 bytes), made when `create` and missing; null when it is missing or broken and not made. */
export function loadSecret(file: string, create: boolean): Buffer | null {
  if (!existsSync(file)) {
    if (!create) return null;
    writeFileSync(file, `${crypto.randomBytes(32).toString("hex")}\n`, { mode: 0o600, flag: "wx" });
  }
  const hex = readFileSync(file, "utf-8").trim();
  return /^[0-9a-f]{64}$/.test(hex) ? Buffer.from(hex, "hex") : null;
}

export function seal(key: string, id: string, secret: Buffer): string {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", secret, iv);
  c.setAAD(Buffer.from(id));
  const body = Buffer.concat([c.update(key, "utf-8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString("base64");
}

/** The key, or null when the seal was made with another secret, for another key, or is broken. */
export function unseal(sealed: string, id: string, secret: Buffer): string | null {
  try {
    const all = Buffer.from(sealed, "base64");
    if (all.length < 29) return null;
    const d = crypto.createDecipheriv("aes-256-gcm", secret, all.subarray(0, 12));
    d.setAAD(Buffer.from(id));
    d.setAuthTag(all.subarray(12, 28));
    return Buffer.concat([d.update(all.subarray(28)), d.final()]).toString("utf-8");
  } catch {
    return null;
  }
}

// ------------------------------------------------------------------------------------------------------------- ADDRESS

const privateHost = (host: string): boolean => {
  const h = host.replace(/^\[|\]$/g, "").toLowerCase();
  if (h === "localhost" || h === "127.0.0.1" || h === "::1") return true;
  const m = /^(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/.exec(h);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
};

/** The other app's receiving address as the rules allow it; empty is none. */
export function checkAddress(raw: unknown): { address: string | null } | { wrong: string } {
  const said = String(raw ?? "").trim();
  if (!said) return { address: null };
  if (said.length > LONGEST_ADDRESS) return { wrong: `The address must be at most ${LONGEST_ADDRESS} letters.` };
  if (said.includes("?") || said.includes("#")) return { wrong: "The address must have no ? or # in it." };
  let url: URL;
  try {
    url = new URL(said);
  } catch {
    return { wrong: "The address must be a full web address, like https://their-app.example.com/api/receive." };
  }
  if (url.username || url.password) return { wrong: "The address must have no user name or password in it." };
  if (url.protocol === "http:" && !privateHost(url.hostname)) return { wrong: "The address must start with https://. Plain http:// is only for an office address (10.x, 192.168.x, 172.16-31.x or localhost)." };
  if (url.protocol !== "https:" && url.protocol !== "http:") return { wrong: "The address must start with https://." };
  if (url.pathname === "/" || url.pathname === "") return { wrong: "Give the full address of the route that receives the data, like https://their-app.example.com/api/receive, not the website's home page." };
  return { address: url.href };
}

// ---------------------------------------------------------------------------------------------------------------- LIST

export function publicApiKey(k: ApiKey, now: Date): PublicApiKey {
  const { digest: _d, sealed: _s, ...shown } = k;
  return { ...shown, state: apiKeyState(k, now) };
}

const scopesFrom = (given: unknown): ApiKeyScope[] | { wrong: string } => {
  const asked = Array.isArray(given) ? given : [];
  const out: ApiKeyScope[] = [];
  for (const g of asked) {
    const id = str(g) ?? str((g as { id?: unknown } | null)?.id) ?? "";
    const access: ApiAccess = (g as { access?: unknown } | null)?.access === "act" ? "act" : "read";
    const scope = scopeById(id);
    if (!scope) return { wrong: `There is no submodule ${id || "(blank)"}.` };
    if (access === "act" && !scope.canAct) return { wrong: `${scope.module}: ${scope.label} can only be read.` };
    if (!out.some((s) => s.id === id)) out.push({ id, access });
  }
  if (out.length === 0) return { wrong: "Tick at least one submodule the key may use." };
  return out;
};

export function addApiKey(
  keys: ApiKey[],
  input: { name: unknown; scopes: unknown; lasts: unknown; address: unknown },
  by: string,
  now: Date,
  secret: Buffer
): { keys: ApiKey[]; key: string; made: PublicApiKey } | { wrong: string } {
  const name = String(input.name ?? "").trim();
  if (name.length < SHORTEST_NAME || name.length > LONGEST_NAME) return { wrong: `The name must be ${SHORTEST_NAME} to ${LONGEST_NAME} letters: who the key is for.` };
  if (keys.some((k) => k.name.toLowerCase() === name.toLowerCase())) return { wrong: `There is already a key named ${name}.` };
  const scopes = scopesFrom(input.scopes);
  if ("wrong" in scopes) return scopes;
  const lasts = API_KEY_LASTS.find((l) => l.id === (input.lasts as ApiKeyLasts));
  if (!lasts) return { wrong: "Say how long the key lasts: 30 days, 90 days, 1 year or until removed." };
  const address = checkAddress(input.address);
  if ("wrong" in address) return address;
  if (keys.filter((k) => apiKeyState(k, now) === "active").length >= MOST_WORKING_KEYS) return { wrong: `There are already ${MOST_WORKING_KEYS} working keys. Remove one first.` };
  const key = newApiKey();
  const id = `api-${crypto.randomBytes(6).toString("hex")}`;
  const made: ApiKey = {
    id,
    name,
    digest: digestOfKey(key),
    last4: key.slice(-4),
    sealed: seal(key, id, secret),
    scopes,
    address: address.address,
    createdAt: now.toISOString(),
    createdBy: by,
    expiresAt: lasts.days === null ? null : new Date(now.getTime() + lasts.days * 86_400_000).toISOString(),
    removedAt: null,
    removedBy: null,
  };
  return { keys: [...keys, made], key, made: publicApiKey(made, now) };
}

export function setApiKeyAddress(keys: ApiKey[], id: string, raw: unknown): { keys: ApiKey[] } | { wrong: string } | null {
  if (!keys.some((k) => k.id === id)) return null;
  const address = checkAddress(raw);
  if ("wrong" in address) return address;
  return { keys: keys.map((k) => (k.id === id ? { ...k, address: address.address } : k)) };
}

/** Stops the key at once; it stays listed as removed. A key already removed is left as it was. */
export function removeApiKey(keys: ApiKey[], id: string, by: string, now: Date): ApiKey[] | null {
  if (!keys.some((k) => k.id === id)) return null;
  return keys.map((k) => (k.id === id && !k.removedAt ? { ...k, removedAt: now.toISOString(), removedBy: by } : k));
}

/** Takes a removed or expired key off the list; a working key must be removed first. */
export function deleteApiKey(keys: ApiKey[], id: string, now: Date): { keys: ApiKey[] } | { wrong: string } | null {
  const k = keys.find((x) => x.id === id);
  if (!k) return null;
  if (apiKeyState(k, now) === "active") return { wrong: "Remove the key first; only a removed or expired key can be deleted from the list." };
  return { keys: keys.filter((x) => x.id !== id) };
}

/** The working key this is: shape first, then digests compared in constant time, then not removed and not expired. */
export function findApiKey(keys: ApiKey[], given: string, now: Date): ApiKey | null {
  if (!isApiKeyShape(given)) return null;
  const wanted = Buffer.from(digestOfKey(given), "hex");
  let found: ApiKey | null = null;
  for (const k of keys) {
    const have = Buffer.from(k.digest, "hex");
    if (have.length === wanted.length && crypto.timingSafeEqual(have, wanted)) found = k;
  }
  return found && apiKeyState(found, now) === "active" ? found : null;
}
