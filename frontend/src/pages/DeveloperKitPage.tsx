import React, { useCallback, useEffect, useMemo, useState } from "react";
import { FiCopy, FiDownload, FiKey, FiPlay, FiTrash2 } from "react-icons/fi";
import { ApiError, developerKitApi, type DeveloperKitKey, type DeveloperKitList } from "../api/client";
import { curlFor, developerGuide, endpointsFor, exampleLink, KIT_PAGE_MODULES, kitModuleName, openApiDocument, type KitEndpoint } from "../data/developerKitEndpoints";
import { useAuth } from "../store/AuthContext";
import { DcrsApiSection } from "./DcrsApiSection";
import { downloadBlob } from "../utils/csv";

// THE DEVELOPER KIT — /developer-kit, the super admin's own (REQUIREMENTS §499).
//
// The owner, 2-Jan-2027: "So you need to create the developer kit , end points, api inside frontend in superadmin so in
// that i can give api, end point and make all module api so i need that in frontend". Read only (the owner's choice),
// answered by the Scores API program on the plant PC (scripts/scores-api.ts) behind the public address.
//
// One page: the public address other systems call; the keys (each made for one system, with the modules it may read;
// shown once when made, then only its name — switched off or deleted here, it stops within a minute); every module's
// addresses with Copy link / Copy curl (never with a key); Try it, which calls the program through DCRS's own server;
// and the OpenAPI file and the developer guide to hand over.

const copy = async (text: string): Promise<boolean> => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
};

const wordOf = (err: unknown): string => (err instanceof ApiError || err instanceof Error ? err.message : "Something went wrong.");

export function DeveloperKitPage() {
  const { user: me } = useAuth();
  const isAdmin = me?.role === "admin";
  const [list, setList] = useState<DeveloperKitList | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const [address, setAddress] = useState("");
  const [name, setName] = useState("");
  const [ticked, setTicked] = useState<Set<string>>(() => new Set());
  const [made, setMade] = useState<{ key: string; made: DeveloperKitKey } | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [tab, setTab] = useState<string>(KIT_PAGE_MODULES[0]);
  const [tryKey, setTryKey] = useState("");
  const [tryPath, setTryPath] = useState("/api/v1/modules");
  const [tryResult, setTryResult] = useState<{ status: number; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const got = await developerKitApi.list();
      setList(got);
      setAddress(got.publicAddress);
      setProblem(null);
    } catch (err) {
      setProblem(wordOf(err));
    }
  }, []);

  useEffect(() => {
    if (isAdmin) void load();
  }, [isAdmin, load]);

  const base = list?.publicAddress ?? "";
  const endpoints = useMemo(() => endpointsFor(tab), [tab]);

  const act = async (work: () => Promise<DeveloperKitList | void>, done?: string): Promise<void> => {
    setBusy(true);
    setProblem(null);
    try {
      const got = await work();
      if (got) {
        setList(got);
        setAddress(got.publicAddress);
      }
      if (done) setNote(done);
    } catch (err) {
      setProblem(wordOf(err));
    } finally {
      setBusy(false);
    }
  };

  const makeKey = async (): Promise<void> => {
    setBusy(true);
    setProblem(null);
    try {
      const out = await developerKitApi.make(name.trim(), [...ticked]);
      setMade(out);
      setName("");
      setTicked(new Set());
      await load();
    } catch (err) {
      setProblem(wordOf(err));
    } finally {
      setBusy(false);
    }
  };

  const runTry = async (): Promise<void> => {
    setBusy(true);
    setTryResult(null);
    try {
      const got = await developerKitApi.tryIt(tryKey.trim(), tryPath.trim());
      setTryResult({ status: got.status, text: JSON.stringify(got.body, null, 2) });
    } catch (err) {
      setTryResult({ status: err instanceof ApiError ? err.status : 0, text: wordOf(err) });
    } finally {
      setBusy(false);
    }
  };

  const copyNote = async (text: string, what: string): Promise<void> => setNote((await copy(text)) ? `${what} copied.` : "Could not copy: select the text and copy it yourself.");

  if (!isAdmin) {
    return (
      <div className="empty-state" data-page="developer-kit" data-state="not-admin">
        <h2 className="text-xl mb-2">Developer kit</h2>
        <p className="text-muted">This page is the super admin's own.</p>
      </div>
    );
  }

  const tryPaths = [{ path: "/api/v1/modules", label: "GET /api/v1/modules" }, ...KIT_PAGE_MODULES.flatMap((m) => endpointsFor(m).filter((e) => !e.params.some((p) => p.inPath)).map((e) => ({ path: exampleLink("", e), label: `GET ${e.path}` })))];

  return (
    <div data-page="developer-kit">
      <div className="mb-3">
        <h1 className="text-2xl mb-1">Developer kit</h1>
        <p className="text-muted text-sm" style={{ maxWidth: 900 }}>
          Read-only API keys for other systems. Each key reads only the modules you tick, and can change nothing in DCRS. The other system calls the public address
          from its own server, with the key in a header. A key is shown once, when you make it: copy it then and send it separately from the guide.
        </p>
      </div>

      {problem && (
        <div className="card mb-3" role="alert" data-state="developer-kit-problem" style={{ borderColor: "var(--color-danger)" }}>
          <div className="card-pad text-sm">{problem}</div>
        </div>
      )}
      {note && (
        <div className="card mb-3" role="status" data-state="developer-kit-note" style={{ borderColor: "var(--color-success)" }}>
          <div className="card-pad text-sm flex items-center justify-between gap-3">
            <span>{note}</span>
            <button className="btn btn-secondary btn-sm" onClick={() => setNote(null)}>
              OK
            </button>
          </div>
        </div>
      )}

      {/* THE PUBLIC ADDRESS */}
      <section className="card mb-4" data-section="developer-kit-address">
        <div className="card-pad">
          <h2 className="text-lg mb-2">Public address</h2>
          <p className="text-muted text-sm mb-2">The https address other systems call (the plant PC's tunnel). Links and the guide below are made with it.</p>
          <div className="flex gap-2 wrap items-end">
            <div className="field" style={{ flex: "1 1 360px" }}>
              <label htmlFor="kit-address">Address</label>
              <input id="kit-address" className="input" placeholder="https://…" value={address} onChange={(e) => setAddress(e.target.value)} />
            </div>
            <button className="btn btn-primary btn-sm" data-action="kit-save-address" disabled={busy || address.trim() === base} onClick={() => act(() => developerKitApi.setAddress(address.trim()), "Address saved.")}>
              Save
            </button>
          </div>
        </div>
      </section>

      {/* THE KEYS */}
      <section className="card mb-4" data-section="developer-kit-keys">
        <div className="card-pad">
          <h2 className="text-lg mb-2">Keys</h2>

          {made && (
            <div className="card mb-3" data-state="kit-key-made" style={{ borderColor: "var(--color-warning)" }}>
              <div className="card-pad text-sm">
                <p className="mb-2">
                  <strong>Key for {made.made.name}.</strong> Copy it now: DCRS keeps only a fingerprint and cannot show it again. Send it to the other system by itself, not in
                  the guide.
                </p>
                <div className="flex gap-2 wrap items-center">
                  <code data-field="kit-new-key" style={{ wordBreak: "break-all", userSelect: "all" }}>
                    {made.key}
                  </code>
                  <button className="btn btn-secondary btn-sm" data-action="kit-copy-key" onClick={() => copyNote(made.key, "Key")}>
                    <FiCopy /> Copy key
                  </button>
                  <button className="btn btn-secondary btn-sm" data-action="kit-hide-key" onClick={() => setMade(null)}>
                    I have copied it
                  </button>
                </div>
              </div>
            </div>
          )}

          {list && list.keys.length === 0 && <p className="text-muted text-sm mb-3">No keys yet.</p>}
          {list && list.keys.length > 0 && (
            <div className="table-wrap mb-3">
              <table className="table" data-table="kit-keys">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Modules</th>
                    <th>Made</th>
                    <th>State</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {list.keys.map((k) => (
                    <tr key={k.id} data-key={k.name}>
                      <td>{k.name}</td>
                      <td>{k.modules.map(kitModuleName).join(", ")}</td>
                      <td className="text-sm">
                        {k.createdAt.slice(0, 10)} <span className="text-muted">by {k.createdBy}</span>
                      </td>
                      <td>
                        <span className={`badge ${k.active ? "badge-Verified" : "badge-Rejected"}`}>{k.active ? "On" : "Off"}</span>
                      </td>
                      <td className="text-right" style={{ whiteSpace: "nowrap" }}>
                        <button className="btn btn-secondary btn-sm" data-action="kit-toggle" disabled={busy} onClick={() => act(() => developerKitApi.setActive(k.id, !k.active), k.active ? `${k.name} switched off.` : `${k.name} switched on.`)}>
                          {k.active ? "Switch off" : "Switch on"}
                        </button>{" "}
                        {confirming === k.id ? (
                          <span data-state="kit-confirm-delete">
                            Delete for good?{" "}
                            <button className="btn btn-danger btn-sm" data-action="kit-delete-yes" disabled={busy} onClick={() => act(async () => { setConfirming(null); return developerKitApi.remove(k.id); }, `${k.name} deleted.`)}>
                              Yes, delete
                            </button>{" "}
                            <button className="btn btn-secondary btn-sm" onClick={() => setConfirming(null)}>
                              No
                            </button>
                          </span>
                        ) : (
                          <button className="btn btn-secondary btn-sm" data-action="kit-delete" title="Delete this key" onClick={() => setConfirming(k.id)}>
                            <FiTrash2 />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <h3 className="text-base mb-2">Make a key</h3>
          <div className="field mb-2" style={{ maxWidth: 420 }}>
            <label htmlFor="kit-name">For which system</label>
            <input id="kit-name" className="input" maxLength={60} placeholder="e.g. Scores portal (Replit)" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="flex gap-3 wrap mb-2" data-field="kit-modules">
            {KIT_PAGE_MODULES.map((m) => (
              <label key={m} className="text-sm flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={ticked.has(m)}
                  onChange={(e) =>
                    setTicked((was) => {
                      const next = new Set(was);
                      if (e.target.checked) next.add(m);
                      else next.delete(m);
                      return next;
                    })
                  }
                />
                {kitModuleName(m)}
              </label>
            ))}
          </div>
          <button className="btn btn-primary btn-sm" data-action="kit-make" disabled={busy || !name.trim() || ticked.size === 0} onClick={makeKey}>
            <FiKey /> Make key
          </button>
        </div>
      </section>

      {/* THE DCRS API, SEND + ASK (§501) */}
      <DcrsApiSection list={list} onList={setList} copyNote={copyNote} />

      {/* THE ADDRESSES */}
      <section className="card mb-4" data-section="developer-kit-endpoints">
        <div className="card-pad">
          <div className="flex items-center justify-between wrap gap-2 mb-2">
            <h2 className="text-lg">Addresses</h2>
            <div className="flex gap-2 wrap">
              <button className="btn btn-secondary btn-sm" data-action="kit-download-openapi" onClick={() => downloadBlob("dcrs-api.openapi.json", new Blob([JSON.stringify(openApiDocument(base), null, 2)], { type: "application/json" }))}>
                <FiDownload /> OpenAPI file
              </button>
              <button className="btn btn-secondary btn-sm" data-action="kit-download-guide" onClick={() => downloadBlob("DCRS-API-guide.md", new Blob([developerGuide(base)], { type: "text/markdown;charset=utf-8" }))}>
                <FiDownload /> Developer guide
              </button>
            </div>
          </div>
          {!base && <p className="text-muted text-sm mb-2">Save the public address above to make full links.</p>}
          <div className="flex gap-1 wrap mb-3" role="tablist" data-field="kit-tabs">
            {KIT_PAGE_MODULES.map((m) => (
              <button key={m} role="tab" aria-selected={tab === m} className={`btn btn-sm ${tab === m ? "btn-primary" : "btn-secondary"}`} onClick={() => setTab(m)}>
                {kitModuleName(m)}
              </button>
            ))}
          </div>
          {endpoints.map((e: KitEndpoint) => (
            <div key={e.path} className="mb-3" data-endpoint={e.path} style={{ borderTop: "1px solid var(--color-border)", paddingTop: 8 }}>
              <div className="flex items-center justify-between wrap gap-2">
                <code>
                  {e.method} {e.path}
                </code>
                <span className="flex gap-2">
                  <button className="btn btn-secondary btn-sm" data-action="kit-copy-link" onClick={() => copyNote(exampleLink(base, e), "Link")}>
                    <FiCopy /> Copy link
                  </button>
                  <button className="btn btn-secondary btn-sm" data-action="kit-copy-curl" onClick={() => copyNote(curlFor(base, e), "curl line")}>
                    <FiCopy /> Copy curl
                  </button>
                </span>
              </div>
              <p className="text-sm mt-1">{e.summary}</p>
              {e.params.length > 0 && (
                <ul className="text-sm text-muted mt-1">
                  {e.params.map((p) => (
                    <li key={p.name}>
                      <code>{p.name}</code> — {p.note}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* TRY IT */}
      <section className="card mb-4" data-section="developer-kit-try">
        <div className="card-pad">
          <h2 className="text-lg mb-2">Try it</h2>
          <p className="text-muted text-sm mb-2">Paste a key and pick an address. DCRS calls the API program on this PC for you; the key is not kept.</p>
          <div className="flex gap-2 wrap items-end mb-2">
            <div className="field" style={{ flex: "1 1 300px" }}>
              <label htmlFor="kit-try-key">Key</label>
              <input id="kit-try-key" className="input" type="password" autoComplete="off" value={tryKey} onChange={(e) => setTryKey(e.target.value)} />
            </div>
            <div className="field" style={{ flex: "1 1 360px" }}>
              <label htmlFor="kit-try-path">Address</label>
              <input id="kit-try-path" className="input" list="kit-try-paths" value={tryPath} onChange={(e) => setTryPath(e.target.value)} />
              <datalist id="kit-try-paths">
                {tryPaths.map((p) => (
                  <option key={p.path} value={p.path}>
                    {p.label}
                  </option>
                ))}
              </datalist>
            </div>
            <button className="btn btn-primary btn-sm" data-action="kit-try" disabled={busy || !tryKey.trim() || !tryPath.trim()} onClick={runTry}>
              <FiPlay /> Send
            </button>
          </div>
          {tryResult && (
            <div data-state="kit-try-result">
              <p className="text-sm mb-1">
                Answer: <strong>{tryResult.status || "no answer"}</strong>
              </p>
              <pre className="text-sm" style={{ maxHeight: 420, overflow: "auto", background: "var(--color-surface-2, #f6f6f6)", padding: 8, borderRadius: 6 }}>
                {tryResult.text}
              </pre>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
