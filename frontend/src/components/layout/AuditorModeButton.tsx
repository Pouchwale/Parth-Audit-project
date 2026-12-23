import React, { useState } from "react";
import { FiEye, FiEyeOff } from "react-icons/fi";
import { ApiError, auditorModeApi } from "../../api/client";
import { auditorMode } from "../../engine/features";

// AUDITOR MODE (the owner, 23-Dec-2026, REQUIREMENTS §456: "add a auditor mode button in which from super admin also ask the
// Mitra ... will be vanish until I press the button again"). The super admin's one press in the top bar: on, Mitra - the
// floating Mitra, the Ask Mitra page and menu link, its buttons, sounds, voice and reactions - is gone for everybody, the
// super admin too, and the server refuses Mitra's routes (backend/assistantSwitch.ts). Pressed again, Mitra is back.
// The page reloads after a press so every part of the screen follows at once; everybody else follows at their next
// page load, and the server refuses Mitra for them straight away.

export function AuditorModeButton() {
  const on = auditorMode();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const press = async () => {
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
    <button
      type="button"
      className={`btn btn-sm ${on ? "btn-primary" : "btn-secondary"}`}
      data-action="auditor-mode"
      data-state={on ? "on" : "off"}
      aria-pressed={on}
      disabled={busy}
      onClick={() => void press()}
      title={error ?? (on ? "Auditor mode is ON: Mitra is hidden for everybody. Press to bring Mitra back." : "Auditor mode: hide Mitra for everybody, you too, until you press again.")}
      aria-label={on ? "Auditor mode on - press to bring Mitra back" : "Auditor mode off - press to hide Mitra"}
    >
      {on ? <FiEyeOff size={13} /> : <FiEye size={13} />} <span className="topbar-label">{on ? "Auditor mode: ON" : "Auditor mode"}</span>
    </button>
  );
}
