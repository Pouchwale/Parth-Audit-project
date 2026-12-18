import { useEffect, useRef } from "react";
import { useAssistantTarget } from "../../store/AssistantContext";
import { useAuth } from "../../store/AuthContext";
import { useRouter } from "../../store/router";
import { documentRepository } from "../../data/repositories/documentRepository";
import { recordRepository } from "../../data/repositories/recordRepository";
import { hrPageForSlug } from "../../data/seed/hrModule";

// WHERE THIS PERSON IS, FOR THE SUPER ADMIN'S "LIVE NOW" (the owner, 18-Dec-2026, REQUIREMENTS §453). Every 20 seconds, and
// whenever the page or the open record changes, the browser tells the server what it has open (backend/presenceRoutes.ts):
// the screen's address, and on a document or a record its format and the record's date. Nothing on the screen; a failed
// beat is let go (the next one says it again). Leaving the site says so, so the line goes at once.

const EVERY_MS = 20_000;

/** The format on a page that holds no record: /document/{id}, or /hr/{slug} for an HR format. */
function documentOnPath(path: string): string | null {
  const [root, slug] = path.split("/").filter(Boolean);
  if (root === "document" && slug) return slug;
  if (root === "hr" && slug) return hrPageForSlug(slug)?.docId ?? null;
  return null;
}

export function PresenceBeat(): null {
  const { user } = useAuth();
  const { path } = useRouter();
  const { targetSignature, getTarget } = useAssistantTarget();
  const said = useRef("");

  useEffect(() => {
    if (!user) return;
    const beat = (force: boolean) => {
      const t = getTarget();
      const documentId = t?.documentId ?? documentOnPath(path) ?? "";
      const doc = documentId ? documentRepository.getById(documentId) : undefined;
      const record = t?.recordId ? recordRepository.getById(t.recordId) : undefined;
      const body = JSON.stringify({
        path,
        documentId,
        formatNo: doc?.formatNo ?? "",
        documentName: doc?.name ?? "",
        recordId: t?.recordId ?? "",
        recordDate: record?.dueDate ?? "",
        doing: t?.editable ? "editing" : "viewing",
      });
      if (!force && body === said.current) return;
      said.current = body;
      void fetch("/api/presence", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => undefined);
    };
    beat(false);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") beat(true);
    }, EVERY_MS);
    const back = () => {
      if (document.visibilityState === "visible") beat(true);
    };
    document.addEventListener("visibilitychange", back);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", back);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, path, targetSignature]);

  useEffect(() => {
    if (!user) return;
    const left = () => {
      said.current = "";
      void fetch("/api/presence", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ left: true }), keepalive: true }).catch(() => undefined);
    };
    window.addEventListener("pagehide", left);
    return () => window.removeEventListener("pagehide", left);
  }, [user?.id]);

  return null;
}
