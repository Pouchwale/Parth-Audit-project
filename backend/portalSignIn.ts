// SIGNING IN WITH THE GP3 PORTAL'S USERNAME AND PASSWORD (the owner, 4-Dec-2026: "they should login to dcrs with the same
// username and password like gp3"; REQUIREMENTS §422).
//
//   * DCRS never holds a portal password. The one typed at DCRS's sign-in is handed to the portal's POST /auth/login once,
//     and only its answer is kept: which employee (employeeCode, the GP3 code) it is.
//   * The portal decides whether the password is right; DCRS decides who may come in: only a DCRS account the super admin
//     made, linked to that GP3 code (users.gp3_no, "Add a person", §414), and not switched off or removed. Its role and
//     departments are DCRS's own. A portal employee with no such account is refused like a wrong password.
//   * The key and app code are read from backend/.env (MASTER_URL, MASTER_API_KEY, MASTER_APP_CODE) and are never in an
//     answer, an error or a log line. The key only goes over https (or to a portal on this same computer, the tests').

export interface PortalSignInConfig {
  url: string;
  apiKey: string;
  appCode: string;
}

/** The settings, or null when one is missing (the spelling without underscores is taken too, as for the customer reader). */
export function portalSignInConfig(env: NodeJS.ProcessEnv = process.env): PortalSignInConfig | null {
  const url = (env.MASTER_URL || env.MASTERURL || "").trim();
  const apiKey = (env.MASTER_API_KEY || env.MASTERAPIKEY || "").trim();
  const appCode = (env.MASTER_APP_CODE || env.MASTERAPPCODE || "").trim();
  return url && apiKey && appCode ? { url, apiKey, appCode } : null;
}

/** The login address, or null when the configured address may not carry the key. */
export function portalLoginUrl(base: string): URL | null {
  let url: URL;
  try {
    url = new URL(`${base.replace(/\/+$/, "")}/auth/login`);
  } catch {
    return null;
  }
  const thisComputer = url.hostname === "127.0.0.1" || url.hostname === "localhost";
  if (url.username || url.password || url.search || url.hash) return null;
  if (!(url.protocol === "https:" || (url.protocol === "http:" && thisComputer))) return null;
  return url;
}

export type PortalSignIn =
  | { ok: true; employeeCode: string; fullName: string }
  /** wrong: the portal said no. unavailable: not set up, not reachable, or an answer DCRS cannot read. */
  | { ok: false; reason: "wrong" | "unavailable" };

export const PORTAL_SIGN_IN_TIMEOUT_MS = 8000;
const MAX_FIELD = 200;

/** The employee's GP3 code from the portal's answer, however the portal spells the field. */
function employeeCodeOf(employee: unknown): string {
  if (!employee || typeof employee !== "object") return "";
  const e = employee as Record<string, unknown>;
  for (const key of ["employeeCode", "employee_code", "gp3No", "gp3_no", "gp3Code"]) {
    const v = e[key];
    if (typeof v === "string" && v.trim() && v.length <= MAX_FIELD) return v.trim();
  }
  return "";
}

/** Asks the portal whether this username and password are right. Never throws. */
export async function askPortalSignIn(
  username: string,
  password: string,
  config: PortalSignInConfig | null = portalSignInConfig(),
  fetchImpl: typeof fetch = fetch,
): Promise<PortalSignIn> {
  if (!config) return { ok: false, reason: "unavailable" };
  const url = portalLoginUrl(config.url);
  if (!url) return { ok: false, reason: "unavailable" };
  if (!username.trim() || username.length > MAX_FIELD || !password || password.length > 1024) return { ok: false, reason: "wrong" };
  let res: Response;
  try {
    res = await fetchImpl(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-API-Key": config.apiKey, "X-App-Code": config.appCode },
      body: JSON.stringify({ username: username.trim(), password }),
      redirect: "error",
      signal: AbortSignal.timeout(PORTAL_SIGN_IN_TIMEOUT_MS),
    });
  } catch {
    return { ok: false, reason: "unavailable" };
  }
  // 400/401/403/404 for a login are the portal saying no to this person; anything else is the portal's own trouble.
  if (res.status === 400 || res.status === 401 || res.status === 404) return { ok: false, reason: "wrong" };
  if (!res.ok) return { ok: false, reason: res.status === 403 ? "wrong" : "unavailable" };
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    return { ok: false, reason: "unavailable" };
  }
  const b = (body ?? {}) as Record<string, unknown>;
  if (b.error) return { ok: false, reason: "wrong" };
  // The employee wherever the answer puts it: { employee }, { data: { employee } }, { user }, { data } (§423).
  const data = b.data && typeof b.data === "object" ? (b.data as Record<string, unknown>) : {};
  let e = ([b.employee, data.employee, b.user, data.user, data, b].find((x) => employeeCodeOf(x)) ?? null) as Record<string, unknown> | null;
  // No GP3 code in the answer: the portal's own employee list, by the username the portal has just accepted.
  if (!e) e = await employeeByUsername(config, username.trim(), fetchImpl);
  const code = employeeCodeOf(e);
  if (!e || !code) return { ok: false, reason: "unavailable" };
  const status = typeof e.status === "string" ? e.status.trim().toLowerCase() : "";
  if (status && status !== "active") return { ok: false, reason: "wrong" };
  const fullName = typeof e.fullName === "string" ? e.fullName.trim().slice(0, MAX_FIELD) : "";
  return { ok: true, employeeCode: code, fullName };
}

/** The portal's employee whose username is this one (letter case aside), or null. Never throws. */
async function employeeByUsername(config: PortalSignInConfig, username: string, fetchImpl: typeof fetch): Promise<Record<string, unknown> | null> {
  const login = portalLoginUrl(config.url);
  if (!login) return null;
  try {
    const res = await fetchImpl(new URL(`${config.url.replace(/\/+$/, "")}/employees`), {
      headers: { "X-API-Key": config.apiKey, "X-App-Code": config.appCode },
      redirect: "error",
      signal: AbortSignal.timeout(PORTAL_SIGN_IN_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const j = (await res.json()) as unknown;
    const list = Array.isArray(j) ? j : Array.isArray((j as { data?: unknown })?.data) ? ((j as { data: unknown[] }).data) : [];
    const want = username.toLowerCase();
    const found = list.filter((x) => x && typeof x === "object" && String((x as Record<string, unknown>).username ?? "").trim().toLowerCase() === want);
    return found.length === 1 ? (found[0] as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** GP3 codes compared as the plant writes them: "GP3.1251", "gp3.1251 " and "GP3 .1251" are one code. */
export function sameGp3Code(a: string, b: string): boolean {
  const norm = (s: string) => s.replace(/\s+/g, "").toUpperCase();
  return norm(a) !== "" && norm(a) === norm(b);
}
