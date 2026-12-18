// WHO IS ON WHICH DOCUMENT, NOW (the owner, 18-Dec-2026, REQUIREMENTS §453): "show me which user is working on which
// document like live only on superadmin".
//
// Every signed-in browser says, every 20 seconds and whenever its page changes, what it has open: the screen's address
// and, on a document or a record, the format and the record's date (frontend/src/components/common/PresenceBeat.tsx).
// The server keeps the last word of each session in memory - nothing is written to the database, and a restart starts
// the list afresh - and drops a session it has not heard from for LIVE_SECONDS. Only the super admin can read the list
// (GET /api/presence); anybody signed in may say where they are (POST /api/presence), for their own session only.
import type { Express, Request, Response, RequestHandler } from "express";
import type { PublicUser } from "./auth.ts";

/** A session not heard from for this long is no longer listed. */
export const LIVE_SECONDS = 70;
const MAX_TEXT = 160;
const MAX_SESSIONS = 2000;

export interface PresenceLine {
  userId: string;
  name: string;
  email: string;
  role: "admin" | "staff";
  /** The screen's address in the website, "/record/rec-..." or "/hr/induction-operators". */
  path: string;
  /** The open format, when there is one. */
  documentId: string;
  formatNo: string;
  documentName: string;
  /** The open record, when there is one, and the day it is for. */
  recordId: string;
  recordDate: string;
  /** What the person is doing there, in a word: "viewing" a list or a format, "editing" a record they can write in. */
  doing: "viewing" | "editing";
  /** When this session first said this page, and when it was last heard from (ISO). */
  since: string;
  seen: string;
}

const text = (v: unknown): string => (typeof v === "string" ? v.slice(0, MAX_TEXT).replace(/[\u0000-\u001f]/g, " ").trim() : "");

export function createPresence(clock: () => number = Date.now) {
  const bySession = new Map<string, PresenceLine & { seenMs: number }>();
  const prune = () => {
    const cut = clock() - LIVE_SECONDS * 1000;
    for (const [k, v] of bySession) if (v.seenMs < cut) bySession.delete(k);
  };
  return {
    say(sessionKey: string, user: PublicUser, body: Record<string, unknown>): void {
      prune();
      const now = clock();
      const before = bySession.get(sessionKey);
      const path = text(body.path) || "/";
      const recordId = text(body.recordId);
      const samePage = before && before.path === path && before.recordId === recordId;
      if (!before && bySession.size >= MAX_SESSIONS) return;
      bySession.set(sessionKey, {
        userId: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        path,
        documentId: text(body.documentId),
        formatNo: text(body.formatNo),
        documentName: text(body.documentName),
        recordId,
        recordDate: /^\d{4}-\d{2}-\d{2}$/.test(text(body.recordDate)) ? text(body.recordDate) : "",
        doing: body.doing === "editing" ? "editing" : "viewing",
        since: samePage ? before.since : new Date(now).toISOString(),
        seen: new Date(now).toISOString(),
        seenMs: now,
      });
    },
    leave(sessionKey: string): void {
      bySession.delete(sessionKey);
    },
    list(): PresenceLine[] {
      prune();
      return [...bySession.values()]
        .map(({ seenMs: _s, ...line }) => line)
        .sort((a, b) => a.name.localeCompare(b.name) || a.since.localeCompare(b.since));
    },
  };
}

export type Presence = ReturnType<typeof createPresence>;

export function registerPresenceRoutes(app: Express, deps: { requireAuth: RequestHandler; presence?: Presence }): Presence {
  const presence = deps.presence ?? createPresence();
  const who = (req: Request) => (req as Request & { user?: PublicUser }).user;
  const sessionOf = (req: Request) => (req as Request & { sessionKey?: string }).sessionKey ?? "";

  app.post("/api/presence", deps.requireAuth, (req: Request, res: Response): void => {
    const user = who(req);
    const key = sessionOf(req);
    if (user && key) {
      const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>;
      if (body.left === true) presence.leave(key);
      else presence.say(key, user, body);
    }
    res.set("Cache-Control", "no-store");
    res.status(204).end();
  });

  app.get("/api/presence", deps.requireAuth, (req: Request, res: Response): void => {
    const user = who(req);
    if (!user || user.role !== "admin") {
      res.status(403).json({ error: "Only the super admin can see who is on which document.", code: "super-admin-only" });
      return;
    }
    res.set("Cache-Control", "no-store");
    res.json({ now: new Date().toISOString(), liveSeconds: LIVE_SECONDS, people: presence.list() });
  });

  return presence;
}
