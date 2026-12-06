import { useCallback, useEffect, useState } from "react";
import { Link, NavLink, Navigate, Route, Routes, useNavigate } from "react-router-dom";
import { ArrowUpRight, LockKeyhole, LogOut } from "lucide-react";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { api } from "../lib/api";
import { can, ErrorText } from "./shared";
import { Dashboard, AccountSettings, HeroSettings } from "./Settings";
import { ProjectList, ProjectEditor } from "./Projects";
import { PostList, PostEditor } from "./Blog";
import { Categories, ServiceList, ServiceEditor } from "./Catalog";
import { Team, Accounts } from "./People";
import { Inquiries, Comments } from "./Inbox";
import { Invite } from "./Invite";
import { Preview } from "./Preview";
import { LegalSettings, LinksSettings, SocialSettings } from "./SiteSettings";
import "./admin.css";

/** Sections, shown only to accounts that can use them. */
export function sections(user) {
  const owner = user?.role === "owner";
  return [
    { to: "", label: "Dashboard", show: true },
    { to: "inquiries", label: "My requests", show: true },
    { to: "projects", label: "Projects", show: true },
    { to: "categories", label: "Categories", show: can(user, "categories.manage") },
    { to: "blog", label: "Blog", show: can(user, "blog.write") || can(user, "blog.publish") || can(user, "blog.edit_all") },
    { to: "services", label: "Services", show: true },
    { to: "comments", label: "Comments", show: can(user, "comments.moderate") },
    { to: "team", label: "Team", show: owner },
    { to: "accounts", label: "Accounts", show: owner },
    { to: "hero", label: "Homepage hero", show: owner },
    { to: "socials", label: "Social links", show: owner },
    { to: "links", label: "Links page", show: owner },
    { to: "legal", label: "Legal pages", show: owner },
    { to: "account", label: "Account", show: true },
  ].filter((s) => s.show);
}

export default function AdminApp() {
  const [session, setSession] = useState(null);
  const [error, setError] = useState("");
  const refresh = useCallback(
    () =>
      api("/session")
        .then((s) => {
          setSession(s);
          setError("");
        })
        .catch((e) => {
          setError(e.message);
          setSession({ authenticated: false, configured: true, unavailable: true });
        }),
    [],
  );
  useEffect(() => {
    document.title = "Studio admin — ooOo Games";
    document.documentElement.lang = "en";
    refresh();
  }, [refresh]);

  return (
    <Routes>
      <Route path="invite" element={<Invite onSignedIn={refresh} />} />
      <Route
        path="*"
        element={
          !session ? (
            <div className="shell empty-state" role="status">
              Checking your session…
            </div>
          ) : !session.authenticated ? (
            <Login session={session} error={error} onSignedIn={refresh} />
          ) : (
            <SignedIn user={session.user} onSignedOut={refresh} />
          )
        }
      />
    </Routes>
  );
}

function SignedIn({ user, onSignedOut }) {
  return (
    <Routes>
      <Route path="preview/:kind/:id" element={<Preview />} />
      <Route path="*" element={<Shell user={user} onSignedOut={onSignedOut} />} />
    </Routes>
  );
}

function Shell({ user, onSignedOut }) {
  const navigate = useNavigate();
  const [error, setError] = useState("");
  async function logout() {
    try {
      await api("/logout", { method: "POST" });
      await onSignedOut();
      navigate("/admin");
    } catch (e) {
      setError(e.message);
    }
  }
  const owner = user.role === "owner";
  return (
    <div className="shell admin-shell admin-layout">
      <header className="admin-header">
        <div>
          <span className="section-label">oooo / STUDIO ADMIN</span>
          <p className="admin-whoami">
            Signed in as <strong>{user.displayName}</strong> ({user.login}) · {owner ? "Main administrator" : "Team member"}
          </p>
        </div>
        <div className="row-actions">
          <Button asChild variant="ghost">
            <a href="/" target="_blank" rel="noreferrer">
              View site <ArrowUpRight size={16} />
            </a>
          </Button>
          <Button variant="outline" onClick={logout}>
            <LogOut /> Sign out
          </Button>
        </div>
      </header>
      <ErrorText>{error}</ErrorText>
      <div className="admin-body">
        <nav className="admin-nav" aria-label="Admin sections">
          {sections(user).map((s) => (
            <NavLink key={s.to} to={s.to ? `/admin/${s.to}` : "/admin"} end={!s.to}>
              {s.label}
            </NavLink>
          ))}
        </nav>
        <main className="admin-main">
          <Routes>
            <Route index element={<Dashboard user={user} />} />
            <Route path="inquiries" element={<Inquiries user={user} />} />
            <Route path="projects" element={<ProjectList user={user} />} />
            <Route path="projects/new" element={<ProjectEditor user={user} />} />
            <Route path="projects/:id" element={<ProjectEditor user={user} />} />
            <Route path="categories" element={<Categories user={user} />} />
            <Route path="blog" element={<PostList user={user} />} />
            <Route path="blog/new" element={<PostEditor user={user} />} />
            <Route path="blog/:id" element={<PostEditor user={user} />} />
            <Route path="services" element={<ServiceList user={user} />} />
            <Route path="services/new" element={<ServiceEditor user={user} />} />
            <Route path="services/:id" element={<ServiceEditor user={user} />} />
            <Route path="comments" element={<Comments user={user} />} />
            <Route path="team" element={<Team user={user} />} />
            <Route path="accounts" element={<Accounts user={user} />} />
            <Route path="hero" element={<HeroSettings user={user} />} />
            {owner && <Route path="socials" element={<SocialSettings />} />}
            {owner && <Route path="links" element={<LinksSettings />} />}
            {owner && <Route path="legal" element={<LegalSettings />} />}
            <Route path="account" element={<AccountSettings user={user} onSignedOut={onSignedOut} />} />
            <Route path="*" element={<Navigate to="/admin" replace />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}

function Login({ session, error: initialError, onSignedIn }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);
  async function submit(e) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      await api("/login", {
        method: "POST",
        body: JSON.stringify({ login: form.get("login"), password: form.get("password") }),
      });
      await onSignedIn();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="admin-login shell">
      <div className="login-card">
        <LockKeyhole className="login-icon" size={30} />
        <span className="section-label">FOR THE STUDIO</span>
        <h1>Behind the scenes.</h1>
        <p>Sign in with your own studio account to manage the portfolio, stories and requests.</p>
        {session.unavailable ? (
          <div className="admin-setup">
            <h2>Studio server unavailable</h2>
            <p>Start the studio server (docker compose up -d in the infrastructure folder), then refresh this page.</p>
            <Button variant="outline" onClick={() => window.location.reload()}>
              Check again
            </Button>
          </div>
        ) : !session.configured ? (
          <div className="admin-setup">
            <h2>Create the main administrator</h2>
            <p>No account exists yet. On the server, in the infrastructure folder, run:</p>
            <pre className="admin-code">docker compose run --rm backend --owner-invite=you@example.com</pre>
            <p>For local development, in the backend folder:</p>
            <pre className="admin-code">mvn spring-boot:run -Dspring-boot.run.arguments=--owner-invite=you@example.com</pre>
            <p>Open the single-use link it prints to choose your password. No default password exists.</p>
          </div>
        ) : (
          <form onSubmit={submit}>
            <label>
              Email or sign-in name
              <Input name="login" autoComplete="username" required maxLength={254} />
            </label>
            <label>
              Password
              <Input name="password" type="password" autoComplete="current-password" required />
            </label>
            <Button type="submit" disabled={busy}>
              {busy ? "Signing in…" : "Sign in"}
            </Button>
            <p className="form-note">Forgot your password? Ask the studio administrator for a reset link.</p>
          </form>
        )}
        <ErrorText>{error}</ErrorText>
        <Link to="/" className="text-link">
          Back to the website <ArrowUpRight size={16} />
        </Link>
      </div>
    </section>
  );
}
