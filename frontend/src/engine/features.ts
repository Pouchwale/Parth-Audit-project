// WHAT THIS SERVER HAS SWITCHED ON (REQUIREMENTS §65).
//
// Demo Mode — the switch in the top bar, its page, its banner and watermark —
// is not part of the product: the portal is in real use, and a person must
// never be able to reach a screen of synthetic records. The year of synthetic
// records it makes is still what the Playwright suites stand on, so the SERVER
// decides: started with DEMO_MODE=1 (scripts/run-e2e.ts does) it says so in the
// answer the app already waits for before it draws anything — who is signed in
// (backend/index.ts, store/AuthContext.tsx) — and everything here reads that
// answer synchronously. Anything else, no answer included, is OFF.
//
// Only the SWITCH lives here. A record's isDemo field, the pages' isDemo
// filters and the demo year's behaviour model (engine/plantSimulation.ts,
// which since 8-Oct-2026 never reaches a Live record: REQUIREMENTS §98) stay
// exactly as they are.
let demoMode = false;
// Whether anybody may create their own account. The portal is login-only
// (REQUIREMENTS §66): the administrator makes each account, so the sign-in
// screen offers no way to make one unless the server says it is open.
let signup = false;
// Whether the server has answered at all. Hiding Demo Mode needs no answer;
// REMOVING the demo records an earlier version left behind does (data/bootstrap.ts).
let told = false;
// Whether this server has a model for Mitra to ask (REQUIREMENTS §72). Without
// one the assistant still answers from the app's own tables, but it says that
// is what it is doing instead of passing the answer off as the model's.
let assistant = false;
// Whether "fill it with sample data" may fill a LIVE record (REQUIREMENTS §98).
// Sample data is realistic but made up, so in the plant it is for Demo Mode's
// records only; a test server switches it on for Live records too, because the
// suites stand on it (ALLOW_SAMPLE_FILL=1, which scripts/run-e2e.ts and
// scripts/unit-tests.ts set; off by default). The server says so with who is
// signed in (`features.sampleFill`); a server that does not say yet is taken at
// its Demo Mode word, since only a test server runs with DEMO_MODE=1.
let sampleFill = false;
// Whether the server has a natural voice for Mitra (`features.voice`, 23-Oct-2026): an AI key, or Google's free Gemini
// voice (GEMINI_API_KEY) with no AI key at all. A server that does not say yet is taken at its AI key's word.
let voice = false;
// Whether THIS PERSON has Mitra at all (`features.mitra`, the owner, 2-Nov-2026): the super admin always; the staff
// until the super admin switches Mitra off for them (backend/assistantSwitch.ts). Off, the app draws no Ask Mitra
// page, no floating Mitra and no Mitra buttons — and the server refuses Mitra's routes for them whatever the app
// draws. A server that does not say yet (an older one) is taken to allow it.
let mitra = true;
// Whether the Daylight theme is offered (`features.daylightTheme`, REQUIREMENTS §166): the server started with
// DAYLIGHT_THEME=1 says so (the local run does; the plant's server once the owner has seen it and said yes). Off, the
// switch offers the three themes of §90, and a settings record that still says daylight paints light.
let daylightTheme = false;
// AUDITOR MODE (`features.auditor`, the owner, 23-Dec-2026, §456): the super admin's top-bar button. On, nobody has Mitra,
// the super admin too (`mitra` is false for everybody), and Mitra's sounds, voice and reactions are gone as well.
let auditor = false;

export function setFeatures(f: { demoMode?: boolean; signup?: boolean; assistant?: boolean; sampleFill?: boolean; voice?: boolean; mitra?: boolean; daylightTheme?: boolean; auditor?: boolean } | undefined): void {
  auditor = f?.auditor === true;
  daylightTheme = f?.daylightTheme === true;
  demoMode = f?.demoMode === true;
  signup = f?.signup === true;
  assistant = f?.assistant === true;
  voice = typeof f?.voice === "boolean" ? f.voice : assistant;
  sampleFill = typeof f?.sampleFill === "boolean" ? f.sampleFill : demoMode;
  mitra = typeof f?.mitra === "boolean" ? f.mitra : true;
  told = typeof f?.demoMode === "boolean";
}

/** Whether Auditor mode is on (§456): Mitra hidden for everybody, the super admin too. */
export function auditorMode(): boolean {
  return auditor;
}

/** Whether the signed-in person has Mitra: the super admin always; the staff unless the super admin switched it off for them. */
export function assistantAvailable(): boolean {
  return mitra;
}

// THE PLANT'S MITRA SWITCH, for the menu (the owner, 24-Nov-2026: "when superadmin switch off ai assistant then in here also
// ask mitra assistant should also vanish and when switch on then it should come"). Off, the Ask Mitra link leaves
// the menu for everybody, the super admin too; the super admin's floating Mitra stays. Read by the super admin's
// menu from GET /api/assistant/access and set again the moment the switch on Users & Access is turned.
let mitraForStaff = true;
const mitraSwitchListeners = new Set<() => void>();

/** Whether the super admin's switch has Mitra on for the plant (true until known otherwise). */
export function mitraSwitchedOn(): boolean {
  return mitraForStaff;
}

export function setMitraSwitchedOn(on: boolean): void {
  if (on === mitraForStaff) return;
  mitraForStaff = on;
  mitraSwitchListeners.forEach((fn) => fn());
}

export function onMitraSwitch(fn: () => void): () => void {
  mitraSwitchListeners.add(fn);
  return () => mitraSwitchListeners.delete(fn);
}

/** Whether the menu shows Ask Mitra: the person has Mitra and the plant's switch is on. */
export function assistantInMenu(): boolean {
  return mitra && mitraForStaff;
}

/** Whether this server offers the Daylight theme (REQUIREMENTS §166). */
export function daylightThemeAvailable(): boolean {
  return daylightTheme;
}

/** Unit tests and the local run: switches the Daylight theme on without a server. */
export function setDaylightThemeAvailable(on: boolean): void {
  daylightTheme = on;
}

/**
 * Whether sample data may go into a Live record here: on a test server only (REQUIREMENTS §98). The engine
 * host, which runs this engine in a worker on the server, reads the server's own ALLOW_SAMPLE_FILL.
 */
export function sampleFillSwitchedOn(): boolean {
  if (sampleFill) return true;
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
  return env?.ALLOW_SAMPLE_FILL === "1";
}

/**
 * Whether Mitra has a model to ask — an AI key is set on the server (REQUIREMENTS §72): since §109 the owner's ChatGPT
 * key, CHATGPT_API_KEY (or OPENAI_API_KEY), else GROQ_API_KEY on a server set up before it (backend/ai.ts).
 */
export function assistantConfigured(): boolean {
  return assistant;
}

/** Whether the server has a natural voice for Mitra's lines (an AI key, or Google's free Gemini voice): asked about first. */
export function serverVoiceConfigured(): boolean {
  return voice || assistant;
}

/** Whether this server lets somebody create their own account — off in the plant (REQUIREMENTS §66). */
export function signupAllowed(): boolean {
  return signup;
}

export function demoModeAvailable(): boolean {
  return demoMode;
}

/** The server itself said this installation has no Demo Mode — not merely said nothing. */
export function demoModeRuledOut(): boolean {
  return told && !demoMode;
}
