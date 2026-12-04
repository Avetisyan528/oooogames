import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { api, safeImage, videoFile } from "../lib/api";
import { can, cleanText, en, ErrorText, LocalizedField, Loading, MediaInput, Notice, PageTitle, MissingBadges } from "./shared";

const OPEN = ["new", "in_progress", "waiting"];

/** Start page: what needs attention for this account. */
export function Dashboard({ user }) {
  const [counts, setCounts] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    const moderate = can(user, "comments.moderate");
    const blog = can(user, "blog.write") || can(user, "blog.edit_all") || can(user, "blog.publish");
    Promise.allSettled([
      api("/admin/inquiries?scope=mine"),
      api("/admin/projects"),
      blog ? api("/admin/posts") : Promise.resolve(null),
      moderate ? api("/admin/comments") : Promise.resolve(null),
    ]).then(([inq, projects, posts, comments]) => {
      if (!live) return;
      const failed = [inq, projects, posts, comments].find((r) => r.status === "rejected");
      if (failed) setError(failed.reason.message);
      const value = (r) => (r.status === "fulfilled" ? r.value : null);
      setCounts({
        requests: value(inq)?.inquiries.filter((i) => OPEN.includes(i.status)).length,
        newRequests: value(inq)?.inquiries.filter((i) => i.status === "new").length,
        projectDrafts: value(projects)?.projects.filter((r) => r.canEdit && r.project.publication === "draft").length,
        postDrafts: value(posts)?.posts.filter((r) => r.canEdit && !r.post.published).length,
        comments: value(comments)?.comments.filter((c) => !c.approved).length,
      });
    });
    return () => {
      live = false;
    };
  }, [user]);

  const tiles = counts && [
    { to: "/admin/inquiries", label: "Open requests", value: counts.requests, note: counts.newRequests ? `${counts.newRequests} new` : "" },
    { to: "/admin/projects", label: "Project drafts you can edit", value: counts.projectDrafts },
    counts.postDrafts != null && { to: "/admin/blog", label: "Story drafts", value: counts.postDrafts },
    counts.comments != null && { to: "/admin/comments", label: "Comments awaiting approval", value: counts.comments },
  ].filter(Boolean);

  return (
    <section>
      <PageTitle label="OVERVIEW" title={`Hello, ${user.displayName || user.login}.`} />
      <ErrorText>{error}</ErrorText>
      {!counts ? (
        <Loading />
      ) : (
        <ul className="dashboard-tiles">
          {tiles.map((t) => (
            <li key={t.to}>
              <Link to={t.to} className="dashboard-tile">
                <strong>{t.value ?? "—"}</strong>
                <span>{t.label}</span>
                {t.note && <small>{t.note}</small>}
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const TARGETS = { contact: "Contact", portfolio: "Portfolio", services: "Services", about: "About" };

/** Homepage hero video, poster, headline and buttons (main administrator). */
export function HeroSettings() {
  const [hero, setHero] = useState(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api("/admin/settings/hero")
      .then((d) =>
        setHero({
          videoUrl: "",
          posterUrl: "",
          headline: {},
          subline: {},
          primaryLabel: {},
          secondaryLabel: {},
          secondaryTarget: "contact",
          ...d.hero,
        }),
      )
      .catch((e) => setError(e.message));
  }, []);
  if (!hero) return <Loading error={error} />;
  const set = (key) => (value) => {
    setStatus("");
    setHero((h) => ({ ...h, [key]: value }));
  };

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const body = {
        ...hero,
        headline: cleanText(hero.headline),
        subline: cleanText(hero.subline),
        primaryLabel: cleanText(hero.primaryLabel),
        secondaryLabel: cleanText(hero.secondaryLabel),
      };
      const d = await api("/admin/settings/hero", { method: "PUT", body: JSON.stringify(body) });
      setHero((h) => ({ ...h, ...d.hero }));
      setStatus("Saved. The homepage now shows this hero.");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const poster = safeImage(hero.posterUrl);
  const video = videoFile(hero.videoUrl);
  return (
    <section>
      <PageTitle label="HOMEPAGE" title="Hero">
        <MissingBadges values={[hero.headline, hero.subline, hero.primaryLabel, hero.secondaryLabel]} />
      </PageTitle>
      <form className="editor-form" onSubmit={save}>
        <div className="form-row">
          <MediaInput
            label="Background video"
            video
            value={hero.videoUrl}
            onChange={set("videoUrl")}
            hint="MP4 or WebM up to 150 MB, muted and looping. Keep it short (10–20 s) and small for mobile visitors."
          />
          <MediaInput
            label="Poster image"
            value={hero.posterUrl}
            onChange={set("posterUrl")}
            hint="Shown while the video loads, on slow connections and to visitors who prefer reduced motion."
          />
        </div>
        <LocalizedField label="Headline" required maxLength={160} value={hero.headline} onChange={set("headline")} />
        <LocalizedField label="Subline" multiline rows={2} maxLength={300} value={hero.subline} onChange={set("subline")} />
        <div className="form-row">
          <LocalizedField label="Main button (opens the portfolio)" maxLength={40} value={hero.primaryLabel} onChange={set("primaryLabel")} />
          <LocalizedField label="Second button" maxLength={40} value={hero.secondaryLabel} onChange={set("secondaryLabel")} />
        </div>
        <label>
          Second button opens
          <select className="admin-select" value={hero.secondaryTarget} onChange={(e) => set("secondaryTarget")(e.target.value)}>
            {Object.entries(TARGETS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>

        <div className="hero-mini" aria-label="Hero preview (English)">
          {poster && <img src={poster} alt="" />}
          {video && <video src={video} poster={poster || undefined} muted loop autoPlay playsInline aria-hidden="true" />}
          <div className="hero-mini-text">
            <strong>{en(hero.headline) || "Headline"}</strong>
            {en(hero.subline) && <span>{en(hero.subline)}</span>}
            <div className="row-actions">
              <span className="hero-mini-button">{en(hero.primaryLabel) || "Explore our work"}</span>
              <span className="hero-mini-button is-outline">{en(hero.secondaryLabel) || TARGETS[hero.secondaryTarget]}</span>
            </div>
          </div>
        </div>

        <div className="row-actions">
          <Button type="submit" disabled={busy}>
            {busy ? "Saving…" : "Save hero"}
          </Button>
          <Button asChild variant="ghost">
            <a href="/en/" target="_blank" rel="noreferrer">
              Open the homepage
            </a>
          </Button>
        </div>
        <ErrorText>{error}</ErrorText>
        {status && <Notice>{status}</Notice>}
      </form>
    </section>
  );
}

/** The signed-in account: password change and sign-out. */
export function AccountSettings({ user, onSignedOut }) {
  const [form, setForm] = useState({ currentPassword: "", newPassword: "", confirm: "" });
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function save(e) {
    e.preventDefault();
    setError("");
    setStatus("");
    if (form.newPassword.length < 12) return setError("Use at least 12 characters.");
    if (form.newPassword !== form.confirm) return setError("The two new passwords don’t match.");
    setBusy(true);
    try {
      await api("/account/password", {
        method: "POST",
        body: JSON.stringify({ currentPassword: form.currentPassword, newPassword: form.newPassword }),
      });
      setForm({ currentPassword: "", newPassword: "", confirm: "" });
      setStatus("Password changed. Your other browsers have been signed out.");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    try {
      await api("/logout", { method: "POST" });
      await onSignedOut();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section>
      <PageTitle label="YOUR ACCOUNT" title={user.displayName || user.login}>
        <Button variant="outline" onClick={logout}>
          Sign out
        </Button>
      </PageTitle>
      <dl className="admin-facts">
        <dt>Sign-in name</dt>
        <dd>{user.login}</dd>
        <dt>Role</dt>
        <dd>{user.role === "owner" ? "Main administrator (all permissions)" : "Team member"}</dd>
      </dl>
      <form className="editor-form narrow" onSubmit={save}>
        <h2>Change password</h2>
        <input type="text" name="username" autoComplete="username" value={user.login} readOnly hidden />
        <label>
          Current password
          <Input type="password" autoComplete="current-password" required value={form.currentPassword} onChange={set("currentPassword")} />
        </label>
        <label>
          New password
          <Input type="password" autoComplete="new-password" minLength={12} required value={form.newPassword} onChange={set("newPassword")} />
        </label>
        <label>
          Repeat the new password
          <Input type="password" autoComplete="new-password" required value={form.confirm} onChange={set("confirm")} />
        </label>
        <p className="form-note">At least 12 characters. Changing it signs you out everywhere else.</p>
        <div className="row-actions">
          <Button type="submit" disabled={busy}>
            {busy ? "Saving…" : "Change password"}
          </Button>
        </div>
        <ErrorText>{error}</ErrorText>
        {status && <Notice>{status}</Notice>}
      </form>
    </section>
  );
}
