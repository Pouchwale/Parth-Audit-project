import React, { useCallback, useEffect, useMemo, useState } from "react";
import { FiCopy, FiKey, FiRefreshCw, FiSend, FiTrash2 } from "react-icons/fi";
import { ApiError, dcrsApiKeysApi, type DcrsApiKey, type DcrsApiSendStatus, type DeveloperKitList } from "../api/client";
import { API_KEY_LASTS, API_SCOPES, scopeById } from "../data/apiScopes";

// THE DCRS API ON THE DEVELOPER KIT PAGE (REQUIREMENTS §501), the super admin's own.
//
// The owner, 2-Jan-2027: build the API "according to" the API master prompt (the OneDesk CRM way): scores only, read only,
// Send + Ask. One key works both ways: the other app ASKS (GET /api/v1/... with the key in X-API-Key), and when the key has
// the other app's receiving address DCRS SENDS to it every 10 minutes, only what changed, each message confirmed.
//
// Make a key (name, submodules, how long, address); it is shown once, with a copy button. The list shows each key's last 4
// letters, submodules, address, expiry, last use and state, and its sending status in plain words, with Send now, Change
// address, Remove, and Delete from the list (a removed or expired key only).

const wordOf = (err: unknown): string => (err instanceof ApiError || err instanceof Error ? err.message : "Something went wrong.");
const when = (iso: string | null | undefined): string => (iso ? new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—");
const STATE_BADGE: Record<DcrsApiKey["state"], string> = { active: "badge-Verified", expired: "badge-Pending", removed: "badge-Rejected" };
const STATE_WORD: Record<DcrsApiKey["state"], string> = { active: "Active", expired: "Expired", removed: "Removed" };
const STATUS_EVERY_MS = 30_000;

export function DcrsApiSection({ list, onList, copyNote }: { list: DeveloperKitList | null; onList: (list: DeveloperKitList) => void; copyNote: (text: string, what: string) => Promise<void> }) {
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<{ key: string; made: DcrsApiKey } | null>(null);
  const [name, setName] = useState("");
  const [ticked, setTicked] = useState<Set<string>>(() => new Set());
  const [lasts, setLasts] = useState<string>("90d");
  const [address, setAddress] = useState("");
  const [editing, setEditing] = useState<{ id: string; address: string } | null>(null);
  const [confirming, setConfirming] = useState<{ id: string; what: "remove" | "delete" } | null>(null);
  const [status, setStatus] = useState<Record<string, DcrsApiSendStatus> | null>(null);
  const [statusProblem, setStatusProblem] = useState<string | null>(null);
  const [sending, setSending] = useState<string | null>(null);

  const keys = list?.apiKeys ?? [];
  const modules = useMemo(() => [...new Set(API_SCOPES.map((s) => s.module))], []);

  const loadStatus = useCallback(async () => {
    try {
      const got = await dcrsApiKeysApi.status();
      setStatus(got.keys);
      setStatusProblem(got.listBroken ? "The saved keys cannot be read, so no key works and nothing is sent." : null);
    } catch (err) {
      setStatus(null);
      setStatusProblem(wordOf(err));
    }
  }, []);

  useEffect(() => {
    void loadStatus();
    const every = window.setInterval(() => void loadStatus(), STATUS_EVERY_MS);
    return () => window.clearInterval(every);
  }, [loadStatus]);

  const act = async (work: () => Promise<DeveloperKitList | void>): Promise<void> => {
    setBusy(true);
    setProblem(null);
    try {
      const got = await work();
      if (got) onList(got);
      await loadStatus();
    } catch (err) {
      setProblem(wordOf(err));
    } finally {
      setBusy(false);
    }
  };

  const makeKey = (): Promise<void> =>
    act(async () => {
      const out = await dcrsApiKeysApi.make({ name: name.trim(), scopes: [...ticked], lasts, address: address.trim() });
      setMade(out);
      setName("");
      setTicked(new Set());
      setAddress("");
      if (list) return { ...list, apiKeys: [...keys, out.made] };
    });

  const sendNow = async (id: string): Promise<void> => {
    setSending(id);
    setProblem(null);
    try {
      const got = await dcrsApiKeysApi.sendNow(id);
      setStatus((was) => ({ ...(was ?? {}), [id]: got }));
    } catch (err) {
      setProblem(wordOf(err));
    } finally {
      setSending(null);
    }
  };

  const sendingCell = (k: DcrsApiKey) => {
    if (!k.address) return <span className="text-muted">Asked only (no address)</span>;
    if (k.state !== "active") return <span className="text-muted">Not sent ({STATE_WORD[k.state].toLowerCase()})</span>;
    const st = status?.[k.id];
    if (!st) return <span className="text-muted">—</span>;
    return (
      <div data-field="api-send-status">
        {st.working === true && <span className="badge badge-Verified">Working</span>}
        {st.working === false && <span className="badge badge-Rejected">Not working</span>}
        {st.working === null && <span className="badge badge-Pending">Not tried yet</span>}
        {st.problem && <div className="text-sm mt-1" data-field="api-send-problem">{st.problem}</div>}
        <div className="text-muted text-sm mt-1">
          Last tried {when(st.lastTriedAt)} · last successful {when(st.lastOkAt)}
          <br />
          {st.confirmed} confirmed, {st.waiting} waiting
        </div>
      </div>
    );
  };

  return (
    <section className="card mb-4" data-section="dcrs-api">
      <div className="card-pad">
        <div className="flex items-center justify-between wrap gap-2 mb-2">
          <h2 className="text-lg">DCRS API (Send + Ask)</h2>
          <button className="btn btn-secondary btn-sm" data-action="api-refresh-status" disabled={busy} onClick={() => void loadStatus()}>
            <FiRefreshCw /> Refresh status
          </button>
        </div>
        <p className="text-muted text-sm mb-3" style={{ maxWidth: 900 }}>
          One key works two ways. The other app can <strong>ask</strong>: <code>GET /api/v1/me</code> and each submodule's address, with the key in the <code>X-API-Key</code> header. If
          you save the other app's receiving address, DCRS also <strong>sends</strong> to it every 10 minutes, only what has changed. Read only: nothing in DCRS can be changed
          through a key.
        </p>

        {problem && (
          <div className="card mb-3" role="alert" data-state="api-problem" style={{ borderColor: "var(--color-danger)" }}>
            <div className="card-pad text-sm">{problem}</div>
          </div>
        )}
        {(list?.listBroken || statusProblem) && (
          <div className="card mb-3" role="alert" data-state="api-status-problem" style={{ borderColor: "var(--color-warning)" }}>
            <div className="card-pad text-sm">{list?.listBroken ? "The saved keys cannot be read, so no key works and nothing is sent." : statusProblem}</div>
          </div>
        )}

        {made && (
          <div className="card mb-3" data-state="api-key-made" style={{ borderColor: "var(--color-warning)" }}>
            <div className="card-pad text-sm">
              <p className="mb-2">
                <strong>Key for {made.made.name}.</strong> Copy it now: it cannot be seen again. Hand it to the other app's developer in person or through a password manager,
                never by chat or email.
              </p>
              <div className="flex gap-2 wrap items-center">
                <code data-field="api-new-key" style={{ wordBreak: "break-all", userSelect: "all" }}>
                  {made.key}
                </code>
                <button className="btn btn-secondary btn-sm" data-action="api-copy-key" onClick={() => void copyNote(made.key, "Key")}>
                  <FiCopy /> Copy key
                </button>
                <button className="btn btn-secondary btn-sm" data-action="api-hide-key" onClick={() => setMade(null)}>
                  I have copied it
                </button>
              </div>
            </div>
          </div>
        )}

        {keys.length === 0 && <p className="text-muted text-sm mb-3">No DCRS API keys yet.</p>}
        {keys.length > 0 && (
          <div className="table-wrap mb-3">
            <table className="table" data-table="api-keys">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Key</th>
                  <th>Submodules</th>
                  <th>Sends to</th>
                  <th>Lasts until</th>
                  <th>Last used</th>
                  <th>State</th>
                  <th>Sending</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {keys.map((k) => (
                  <tr key={k.id} data-key={k.name}>
                    <td>
                      {k.name}
                      <div className="text-muted text-sm">by {k.createdBy}</div>
                    </td>
                    <td>
                      <code>…{k.last4}</code>
                    </td>
                    <td className="text-sm">{k.scopes.map((s) => { const sc = scopeById(s.id); return sc ? `${sc.module}: ${sc.label}` : s.id; }).join(", ")}</td>
                    <td className="text-sm" style={{ maxWidth: 260, wordBreak: "break-all" }}>
                      {editing?.id === k.id ? (
                        <div className="flex gap-1 wrap">
                          <input className="input" aria-label="Receiving address" placeholder="https://their-app.example.com/api/receive" value={editing.address} onChange={(e) => setEditing({ id: k.id, address: e.target.value })} />
                          <button className="btn btn-primary btn-sm" data-action="api-save-address" disabled={busy} onClick={() => act(async () => { const got = await dcrsApiKeysApi.setAddress(k.id, editing.address.trim()); setEditing(null); return got; })}>
                            Save
                          </button>
                          <button className="btn btn-secondary btn-sm" onClick={() => setEditing(null)}>
                            Cancel
                          </button>
                        </div>
                      ) : (
                        k.address ?? <span className="text-muted">None</span>
                      )}
                    </td>
                    <td className="text-sm">{k.expiresAt ? when(k.expiresAt) : "Until removed"}</td>
                    <td className="text-sm">{when(status?.[k.id]?.lastUsedAt)}</td>
                    <td>
                      <span className={`badge ${STATE_BADGE[k.state]}`}>{STATE_WORD[k.state]}</span>
                    </td>
                    <td className="text-sm" style={{ maxWidth: 280 }}>
                      {sendingCell(k)}
                    </td>
                    <td className="text-right" style={{ whiteSpace: "nowrap" }}>
                      {k.state === "active" && k.address && (
                        <button className="btn btn-primary btn-sm" data-action="api-send-now" disabled={busy || sending !== null} onClick={() => void sendNow(k.id)}>
                          <FiSend /> {sending === k.id ? "Sending…" : "Send now"}
                        </button>
                      )}{" "}
                      {k.state === "active" && editing?.id !== k.id && (
                        <button className="btn btn-secondary btn-sm" data-action="api-change-address" disabled={busy} onClick={() => setEditing({ id: k.id, address: k.address ?? "" })}>
                          Change address
                        </button>
                      )}{" "}
                      {confirming?.id === k.id ? (
                        <span data-state="api-confirm">
                          {confirming.what === "remove" ? "Stop this key now?" : "Delete from the list for good?"}{" "}
                          <button
                            className="btn btn-danger btn-sm"
                            data-action="api-confirm-yes"
                            disabled={busy}
                            onClick={() =>
                              act(async () => {
                                const what = confirming.what;
                                setConfirming(null);
                                return what === "remove" ? dcrsApiKeysApi.remove(k.id) : dcrsApiKeysApi.deleteFromList(k.id);
                              })
                            }
                          >
                            Yes
                          </button>{" "}
                          <button className="btn btn-secondary btn-sm" onClick={() => setConfirming(null)}>
                            No
                          </button>
                        </span>
                      ) : k.state === "active" ? (
                        <button className="btn btn-secondary btn-sm" data-action="api-remove" disabled={busy} onClick={() => setConfirming({ id: k.id, what: "remove" })}>
                          Remove
                        </button>
                      ) : (
                        <button className="btn btn-secondary btn-sm" data-action="api-delete" title="Delete from the list" disabled={busy} onClick={() => setConfirming({ id: k.id, what: "delete" })}>
                          <FiTrash2 /> Delete from list
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <h3 className="text-base mb-2">Make a DCRS API key</h3>
        <div className="field mb-2" style={{ maxWidth: 420 }}>
          <label htmlFor="api-name">For which app</label>
          <input id="api-name" className="input" maxLength={60} placeholder="e.g. OneDesk CRM" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="mb-2" data-field="api-scopes">
          {modules.map((m) => (
            <div key={m} className="mb-1">
              <div className="text-sm">
                <strong>{m}</strong> <span className="text-muted">(read only)</span>
              </div>
              <div className="flex gap-3 wrap">
                {API_SCOPES.filter((s) => s.module === m).map((s) => (
                  <label key={s.id} className="text-sm flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={ticked.has(s.id)}
                      onChange={(e) =>
                        setTicked((was) => {
                          const next = new Set(was);
                          if (e.target.checked) next.add(s.id);
                          else next.delete(s.id);
                          return next;
                        })
                      }
                    />
                    {s.label} <code className="text-muted">/api/v1{s.path}</code>
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="flex gap-2 wrap items-end mb-2">
          <div className="field">
            <label htmlFor="api-lasts">Lasts</label>
            <select id="api-lasts" className="input" value={lasts} onChange={(e) => setLasts(e.target.value)}>
              {API_KEY_LASTS.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field" style={{ flex: "1 1 360px" }}>
            <label htmlFor="api-address">The other app's receiving address (optional: for Send)</label>
            <input id="api-address" className="input" placeholder="https://their-app.example.com/api/receive" value={address} onChange={(e) => setAddress(e.target.value)} />
          </div>
        </div>
        <button className="btn btn-primary btn-sm" data-action="api-make" disabled={busy || name.trim().length < 2 || ticked.size === 0} onClick={() => void makeKey()}>
          <FiKey /> Make key
        </button>
      </div>
    </section>
  );
}
