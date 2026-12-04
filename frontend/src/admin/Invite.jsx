import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { KeyRound } from "lucide-react";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { api } from "../lib/api";
import { ErrorText, formatDate } from "./shared";

const MIN_PASSWORD = 12;

/** Reads the token once from "#<token>"; it never reaches the server in a URL or a Referer. */
function readToken() {
  const raw = window.location.hash.replace(/^#/, "");
  return /^[0-9a-f]{64}$/.test(raw) ? raw : "";
}

/** "Set your password" page for invitation and reset links: /admin/invite#<token>. */
export function Invite({ onSignedIn }) {
  const navigate = useNavigate();
  const [token] = useState(readToken);
  const [link, setLink] = useState(null);
  const [error, setError] = useState(token ? "" : "This link is invalid, expired, or already used. Ask the studio administrator for a new one.");
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");

  useEffect(() => {
    // Remove the token from the address bar and history right away.
    if (window.location.hash) window.history.replaceState(null, "", window.location.pathname + window.location.search);
    if (!token) return;
    api("/invitations/inspect", { method: "POST", body: JSON.stringify({ token }) })
      .then(setLink)
      .catch((e) => setError(e.message));
  }, [token]);

  async function submit(e) {
    e.preventDefault();
    setError("");
    if (password.length < MIN_PASSWORD) return setError(`Use at least ${MIN_PASSWORD} characters.`);
    if (password !== confirm) return setError("The two passwords don’t match.");
    setBusy(true);
    try {
      await api("/invitations/accept", { method: "POST", body: JSON.stringify({ token, password }) });
      await onSignedIn();
      navigate("/admin", { replace: true });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  const reset = link?.purpose === "reset";
  return (
    <section className="admin-login shell">
      <div className="login-card">
        <KeyRound className="login-icon" size={30} />
        <span className="section-label">{reset ? "PASSWORD RESET" : "INVITATION"}</span>
        <h1>{reset ? "Choose a new password." : "Welcome to the studio."}</h1>
        {link ? (
          <>
            <p>
              {link.displayName ? <strong>{link.displayName}</strong> : "Your account"} signs in as <strong>{link.login}</strong>.
              This link works once and expires {formatDate(link.expiresAt)}.
            </p>
            <form onSubmit={submit}>
              <input type="text" name="username" autoComplete="username" value={link.login} readOnly hidden />
              <label>
                New password
                <Input
                  type="password"
                  autoComplete="new-password"
                  minLength={MIN_PASSWORD}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  aria-describedby="password-rules"
                />
              </label>
              <label>
                Repeat the password
                <Input
                  type="password"
                  autoComplete="new-password"
                  required
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                />
              </label>
              <p className="form-note" id="password-rules">
                At least {MIN_PASSWORD} characters. A short sentence you will remember works well; avoid your sign-in name.
              </p>
              <Button type="submit" disabled={busy}>
                {busy ? "Saving…" : reset ? "Save and sign in" : "Create password and sign in"}
              </Button>
            </form>
          </>
        ) : (
          !error && (
            <p role="status" className="muted-text">
              Checking your link…
            </p>
          )
        )}
        <ErrorText>{error}</ErrorText>
        <Link to="/admin" className="text-link">
          Go to the sign-in page
        </Link>
      </div>
    </section>
  );
}
