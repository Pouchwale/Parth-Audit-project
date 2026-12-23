import React, { useEffect, useState } from "react";
import { FiEyeOff } from "react-icons/fi";
import { ApiError, auditorModeApi, type AuditorModeAnswer } from "../../api/client";
import { formatDisplayDateTime } from "../../utils/date";

// AUDITOR MODE (the owner, 23-Dec-2026, REQUIREMENTS §456/§457): the super admin's small on/off switch on Users & Access.
// On, Mitra - the floating Mitra, the Ask Mitra page and menu link, its buttons, sounds, voice and reactions - is gone for
// everybody, the super admin too, and the server refuses Mitra's routes (backend/assistantSwitch.ts). Off again, Mitra is
// as the staff switch below has it. The page reloads after a flip so every part of the screen follows at once; everybody
// else follows at their next page load, and the server refuses Mitra for them straight away.

export function AuditorModeToggle() {
  const [state, setState] = useState<AuditorModeAnswer | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    auditorModeApi
      .get()
      .then((a) => alive && setState(a))
      .catch((e) => alive && setError(e instanceof ApiError ? e.message : "Auditor mode could not be read."));
    return () => {
      alive = false;
    };
  }, []);

  const on = state?.on === true;
  const flip = async () => {
    setBusy(true);
    setError(null);
    try {
      await auditorModeApi.set(!on);
      window.location.reload();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Auditor mode could not be changed.");
      setBusy(false);
    }
  };

  return (
    <div className="card mb-4" data-section="auditor-mode" data-state={state ? (on ? "on" : "off") : "loading"}>
      <div className="card-pad flex items-center gap-3" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
        <div style={{ minWidth: 0, flex: "1 1 320px" }}>
          <div className="text-base font-semibold">
            <FiEyeOff size={14} style={{ verticalAlign: -2 }} /> Auditor mode{" "}
            {state && (
              <span className={`badge ${on ? "badge-Rejected" : "badge-Verified"}`} data-state="auditor-mode-badge" style={{ marginLeft: 6 }}>
                {on ? "On - Mitra hidden for everybody" : "Off"}
              </span>
            )}
          </div>
          <p className="text-sm text-muted" style={{ margin: "4px 0 0" }}>
            On, Mitra disappears for everybody, you too, until you switch it off again.
            {state?.at ? ` Last switched ${state.on ? "on" : "off"} by ${state.by || "the super admin"} on ${formatDisplayDateTime(state.at)}.` : ""}
          </p>
          {error && (
            <p className="auth-error mt-2" data-state="auditor-mode-error">
              {error}
            </p>
          )}
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label={on ? "Auditor mode is on - switch off to bring Mitra back" : "Auditor mode is off - switch on to hide Mitra"}
          title={on ? "Switch off to bring Mitra back" : "Switch on to hide Mitra for everybody"}
          data-action="auditor-mode"
          className={`voice-switch ${on ? "is-on" : ""}`}
          style={{ padding: 3, border: "none", background: "transparent", opacity: busy || !state ? 0.5 : 1, cursor: busy || !state ? "not-allowed" : "pointer" }}
          disabled={busy || !state}
          onClick={() => void flip()}
        >
          <span className="voice-switch-track">
            <span className="voice-switch-thumb" />
          </span>
        </button>
      </div>
    </div>
  );
}
