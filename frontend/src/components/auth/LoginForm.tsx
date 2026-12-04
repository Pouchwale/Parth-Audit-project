import React, { useEffect, useState } from "react";
import { signInWordsLanguage, useAuth } from "../../store/AuthContext";
import { ApiError } from "../../api/client";
import { DEVICE_LIMIT_CODE, deviceLimitWordsOf } from "../../engine/deviceWords";
import { accountWord } from "../../engine/accountWords";
import { PasswordInput } from "../common/PasswordInput";

// `onSwitchToSignup` is absent where accounts are made by the administrator
// alone (REQUIREMENTS §66): then nothing here offers to create one.
//
// THE PLANT'S HOURS (REQUIREMENTS §84): after the browser signed somebody out by
// itself, why; and a sign-in refused outside the hours says so in the server's own
// plain words, with the next opening. No standing box of the hours above the form
// any more (REQUIREMENTS §123; the owner, 24-Oct-2026, of that box: "remove this
// message"): the hours are said only where they bite — the refusal, the warning
// before the close and the notice after it — and the server holds staff to them
// exactly as before.
//
// ONE DEVICE TOO MANY (REQUIREMENTS §106): an account already signed in on as many devices as it may be is
// refused with the devices named and since when, and what to do, in the screens' language.
//
// THE SHORT NAME (REQUIREMENTS §110): the box takes an address or the short name of one of the plant's own accounts
// ("kapila.barad" or "kapila barad" for kapila.barad@gpp.local), so it is a text box, not an email box (the browser
// would refuse a short name before the server saw it). An account the super admin removed is told so.
//
// `onStanding` tells the sign-in screen's cartoon how the attempt stands (REQUIREMENTS §122; the owner,
// 24-Oct-2026: "...that cartoon will closing eye and opening it has some emotions"): asking the server,
// refused, or nothing the matter — AuthScreen turns it into the face's mood.
const GP3_NOTICE_KEY = "dcrs.gp3SignInNotice";

export function LoginForm({ onSwitchToSignup, onStanding }: { onSwitchToSignup?: () => void; onStanding?: (s: "trying" | "failed" | "fine") => void }) {
  const { login, notice } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<{ text: string; code?: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // The notice stays until the person does something about it: a new attempt replaces it.
  const [shownNotice, setShownNotice] = useState(notice);
  useEffect(() => setShownNotice(notice), [notice]);
  useEffect(() => onStanding?.(submitting ? "trying" : error ? "failed" : "fine"), [submitting, error, onStanding]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setShownNotice(null);
    setSubmitting(true);
    try {
      await login(email.trim(), password);
    } catch (err) {
      const words =
        err instanceof ApiError && err.code === DEVICE_LIMIT_CODE
          ? deviceLimitWordsOf(signInWordsLanguage(), err.data)
          : err instanceof ApiError && err.code === "account-removed"
            ? accountWord(signInWordsLanguage(), "err.accountRemoved")
            : null;
      setError(err instanceof ApiError ? { text: words ?? err.message, code: err.code } : { text: "Could not log in. Please try again." });
    } finally {
      setSubmitting(false);
    }
  }

  // THE GP3 NOTICE (REQUIREMENTS §427; the owner, 4-Dec-2026): before anyone signs in, once per browser, a notice
  // that the username and password are the GP3 portal's; the form is behind it until OK is pressed.
  const [gp3NoticeOpen, setGp3NoticeOpen] = useState(() => {
    try {
      return localStorage.getItem(GP3_NOTICE_KEY) !== "seen";
    } catch {
      return true;
    }
  });
  function closeGp3Notice() {
    try {
      localStorage.setItem(GP3_NOTICE_KEY, "seen");
    } catch {
      /* private mode: it shows again next time */
    }
    setGp3NoticeOpen(false);
  }

  return (
    <form onSubmit={handleSubmit}>
      {gp3NoticeOpen && (
        <div className="modal-overlay" data-section="gp3-signin-notice" style={{ zIndex: 1000 }}>
          <div className="modal-box" role="alertdialog" aria-modal="true" aria-labelledby="gp3-notice-title" style={{ maxWidth: 420, padding: 24, textAlign: "center" }}>
            <h3 id="gp3-notice-title" style={{ marginTop: 0 }}>Notice</h3>
            <p style={{ fontSize: 16, lineHeight: 1.5 }}>
              Your username and password are the same as your <b>GP3 Home</b>. Please log in with them.
            </p>
            <button type="button" className="btn btn-primary" style={{ minWidth: 120 }} autoFocus onClick={closeGp3Notice}>
              OK
            </button>
          </div>
        </div>
      )}
      {shownNotice && (
        <div className="auth-error" data-section="signed-out-notice" style={{ background: "var(--color-warning-bg)", color: "var(--color-text)" }}>
          {shownNotice}
        </div>
      )}
      {error && (
        <div className="auth-error" data-code={error.code ?? undefined}>
          {error.text}
        </div>
      )}
      <div className="field mb-3">
        <label htmlFor="login-email">{accountWord(signInWordsLanguage(), "login.label")}</label>
        <input
          id="login-email"
          type="text"
          inputMode="email"
          className="input"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>
      <div className="field mb-4">
        <label htmlFor="login-password">Password</label>
        <PasswordInput id="login-password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      </div>
      <button type="submit" className="btn btn-primary" style={{ width: "100%" }} disabled={submitting}>
        {submitting ? "Logging in…" : "Log In"}
      </button>
      <div className="auth-footer">
        {onSwitchToSignup ? (
          <>
            Don&apos;t have an account?{" "}
            <a
              href="#"
              onClick={(e) => {
                e.preventDefault();
                onSwitchToSignup();
              }}
            >
              Sign up
            </a>
          </>
        ) : (
          <span data-section="accounts-by-administrator">Accounts are created by the administrator. Ask them for yours.</span>
        )}
      </div>
    </form>
  );
}
