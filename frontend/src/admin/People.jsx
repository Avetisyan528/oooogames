import { useState } from "react";
import { Copy, Link2, LogOut, Plus, X } from "lucide-react";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { api, safeImage } from "../lib/api";
import {
  Checkbox,
  cleanText,
  ConfirmButton,
  en,
  ErrorText,
  formatDate,
  LocalizedField,
  Loading,
  MediaInput,
  MissingBadges,
  move,
  Notice,
  OrderButtons,
  PageTitle,
  PERMISSION_LABELS,
  slugify,
  useLoad,
} from "./shared";

// Team profiles

export function Team({ user }) {
  const { data, error: loadError, setData, reload } = useLoad("/admin/team");
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(null);
  if (user.role !== "owner") return <Notice>Only the main administrator manages team profiles.</Notice>;

  async function reorder(index, delta) {
    const members = move(data.members, index, delta);
    setData({ members });
    setError("");
    try {
      await api("/admin/team-order", { method: "PUT", body: JSON.stringify({ ids: members.map((m) => m.id) }) });
    } catch (e) {
      setError(e.message);
      reload();
    }
  }

  return (
    <section>
      <PageTitle label="PEOPLE" title="Team">
        <Button onClick={() => setEditing({})}>
          <Plus size={16} /> New profile
        </Button>
      </PageTitle>
      <p className="muted-text admin-intro">
        Profiles are what visitors see and what projects credit. A profile does not need a sign-in, and a sign-in does not need a public profile.
        Former members keep their credits.
      </p>
      <ErrorText>{error}</ErrorText>
      {editing && (
        <MemberForm
          member={editing}
          onCancel={() => setEditing(null)}
          onSaved={(m) => {
            setData((s) => {
              const exists = s.members.some((x) => x.id === m.id);
              return { members: exists ? s.members.map((x) => (x.id === m.id ? m : x)) : [...s.members, m] };
            });
            setEditing(null);
          }}
        />
      )}
      {!data ? (
        <Loading error={loadError} />
      ) : !data.members.length ? (
        <p className="empty-state">
          No team profiles yet. Add one with “New profile”; then credit it on projects and posts, and give it a sign-in under Accounts if
          that person should edit the site.
        </p>
      ) : (
        <ol className="admin-rows">
          {data.members.map((m, i) => {
            const portrait = safeImage(m.portrait);
            return (
              <li key={m.id} className={"admin-row" + (m.status === "former" ? " is-muted" : "")}>
                {portrait ? <img className="admin-thumb round" src={portrait} alt="" /> : <span className="admin-thumb round" aria-hidden="true" />}
                <div className="admin-row-main">
                  <strong>{m.displayName}</strong>
                  <span className="muted-text">
                    {en(m.role) || "No role"} · /{m.slug}
                    {m.accountLogin ? ` · signs in as ${m.accountLogin}${m.accountActive ? "" : " (deactivated)"}` : " · no sign-in"}
                  </span>
                </div>
                <div className="admin-row-meta">
                  <MissingBadges values={[m.role, m.bio]} />
                  {m.status === "former" && <Badge variant="outline">Former</Badge>}
                  {!m.publicProfile && <Badge variant="outline">No public page</Badge>}
                  <OrderButtons index={i} length={data.members.length} name={m.displayName} onMove={reorder} />
                  <Button size="sm" variant="ghost" onClick={() => setEditing(m)}>
                    Edit
                  </Button>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

function MemberForm({ member, onCancel, onSaved }) {
  const isNew = !member.id;
  const [form, setForm] = useState({
    displayName: member.displayName || "",
    slug: member.slug || "",
    role: member.role || {},
    bio: member.bio || {},
    portrait: member.portrait || "",
    links: member.links || [],
    status: member.status || "active",
    publicProfile: member.publicProfile ?? true,
    sortOrder: member.sortOrder || 0,
  });
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
  const setLink = (i, key, value) => set("links")(form.links.map((l, j) => (j === i ? { ...l, [key]: value } : l)));

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const body = {
        ...form,
        role: cleanText(form.role),
        bio: cleanText(form.bio),
        links: form.links.filter((l) => l.url.trim()),
        sortOrder: Number(form.sortOrder) || 0,
      };
      const d = await api(isNew ? "/admin/team" : `/admin/team/${member.id}`, { method: isNew ? "POST" : "PUT", body: JSON.stringify(body) });
      onSaved(d.member);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <form className="editor-form editor-group" onSubmit={save}>
      <h2>{isNew ? "New team profile" : `Edit ${member.displayName}`}</h2>
      <div className="form-row">
        <label>
          Display name
          <Input
            value={form.displayName}
            required
            maxLength={100}
            onChange={(e) => {
              const displayName = e.target.value;
              setForm((f) => ({ ...f, displayName, slug: slugTouched ? f.slug : slugify(displayName) }));
            }}
          />
          <span className="form-note">Shown as written in every language.</span>
        </label>
        <label>
          Profile URL
          <Input
            value={form.slug}
            required
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
            maxLength={100}
            onChange={(e) => {
              setSlugTouched(true);
              set("slug")(e.target.value.toLowerCase());
            }}
          />
          <span className="form-note">/en/team/{form.slug || "…"}</span>
        </label>
      </div>
      <LocalizedField label="Role" maxLength={120} value={form.role} onChange={set("role")} />
      <LocalizedField label="Bio" multiline rows={5} maxLength={4000} value={form.bio} onChange={set("bio")} />
      <MediaInput label="Portrait" value={form.portrait} onChange={(url) => set("portrait")(url)} />
      <fieldset className="editor-group">
        <legend>Links</legend>
        {form.links.map((l, i) => (
          <div className="link-row" key={i}>
            <Input aria-label={`Link ${i + 1} label`} placeholder="Label (e.g. ArtStation)" maxLength={40} value={l.label} onChange={(e) => setLink(i, "label", e.target.value)} />
            <Input aria-label={`Link ${i + 1} URL`} type="url" placeholder="https://" value={l.url} onChange={(e) => setLink(i, "url", e.target.value)} />
            <Button type="button" variant="ghost" size="icon" aria-label={`Remove link ${i + 1}`} onClick={() => set("links")(form.links.filter((_, j) => j !== i))}>
              <X size={16} />
            </Button>
          </div>
        ))}
        {form.links.length < 8 && (
          <Button type="button" variant="outline" size="sm" onClick={() => set("links")([...form.links, { label: "", url: "" }])}>
            <Plus size={16} /> Add link
          </Button>
        )}
      </fieldset>
      <div className="form-row">
        <label>
          Status
          <select className="admin-select" value={form.status} onChange={(e) => set("status")(e.target.value)}>
            <option value="active">Current member</option>
            <option value="former">Former member (credits stay)</option>
          </select>
        </label>
        <Checkbox label="Public profile page" hint="when off, credits show the name without a link" checked={form.publicProfile} onChange={set("publicProfile")} />
      </div>
      <div className="row-actions">
        <Button type="submit" disabled={busy}>
          {busy ? "Saving…" : "Save profile"}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
      <ErrorText>{error}</ErrorText>
    </form>
  );
}

// Accounts

export function Accounts({ user }) {
  const { data, error: loadError, setData, reload } = useLoad("/admin/accounts");
  const team = useLoad("/admin/team");
  const [editing, setEditing] = useState(null);
  const [issued, setIssued] = useState(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  if (user.role !== "owner") return <Notice>Only the main administrator manages accounts.</Notice>;

  const replace = (account) =>
    setData((s) => {
      const exists = s.accounts.some((a) => a.id === account.id);
      return { ...s, accounts: exists ? s.accounts.map((a) => (a.id === account.id ? account : a)) : [...s.accounts, account] };
    });

  async function issueLink(a) {
    setError("");
    try {
      const d = await api(`/admin/accounts/${a.id}/links`, { method: "POST" });
      setIssued({ accountId: a.id, login: a.login, ...d, url: `${window.location.origin}/admin/invite#${d.token}` });
      reload();
    } catch (e) {
      setError(e.message);
    }
  }
  async function revoke(a) {
    setError("");
    try {
      await api(`/admin/account-links/${a.pendingLink.id}`, { method: "DELETE" });
      if (issued?.accountId === a.id) setIssued(null);
      reload();
    } catch (e) {
      setError(e.message);
    }
  }
  async function signOutEverywhere(a) {
    setError("");
    try {
      await api(`/admin/accounts/${a.id}/sessions`, { method: "DELETE" });
      setStatus(`${a.memberName || a.login} has been signed out of every browser.`);
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <section>
      <PageTitle label="PEOPLE" title="Accounts and access">
        <Button onClick={() => setEditing({})}>
          <Plus size={16} /> New account
        </Button>
      </PageTitle>
      <p className="muted-text admin-intro">
        An account is a personal sign-in with its own permissions. Public credit on a project is not editing access: give editing access per
        project in the project editor, or the “Edit every project” permission here. Nobody shares a password: each person sets their own
        through a single-use link.
      </p>
      <ErrorText>{error}</ErrorText>
      {status && <Notice>{status}</Notice>}
      {issued && <IssuedLink link={issued} onClose={() => setIssued(null)} />}
      {editing && data && (
        <AccountForm
          account={editing}
          permissions={data.permissions}
          members={team.data?.members || []}
          onCancel={() => setEditing(null)}
          onSaved={(a) => {
            replace(a);
            setEditing(null);
            team.reload();
          }}
        />
      )}
      {!data ? (
        <Loading error={loadError} />
      ) : (
        <ul className="admin-cards">
          {data.accounts.map((a) => (
            <li key={a.id} className={"admin-card" + (a.active ? "" : " is-muted")}>
              <header className="admin-card-head">
                <div>
                  <h2>{a.memberName || a.login}</h2>
                  <span className="muted-text">{a.login}</span>
                </div>
                <div className="admin-card-meta">
                  <Badge variant={a.role === "owner" ? "default" : "outline"}>{a.role === "owner" ? "Main administrator" : "Member"}</Badge>
                  {!a.active && <Badge variant="outline">Deactivated</Badge>}
                  {!a.passwordSet && <Badge variant="outline">Invitation not accepted</Badge>}
                </div>
              </header>
              <dl className="admin-facts">
                <dt>Permissions</dt>
                <dd>
                  {a.role === "owner"
                    ? "Everything"
                    : a.permissions.length
                      ? a.permissions.map((p) => PERMISSION_LABELS[p] || p).join(", ")
                      : "None (can handle their own requests and change their password)"}
                </dd>
                <dt>Team profile</dt>
                <dd>{a.memberName || "Not linked"}</dd>
                <dt>Password</dt>
                <dd>{a.passwordSet ? `Set${a.passwordChangedAt ? ` ${formatDate(a.passwordChangedAt)}` : ""}` : "Not set yet"}</dd>
                {a.pendingLink && (
                  <>
                    <dt>Open link</dt>
                    <dd>
                      {a.pendingLink.purpose === "invite" ? "Invitation" : "Password reset"}, expires {formatDate(a.pendingLink.expiresAt)}
                    </dd>
                  </>
                )}
              </dl>
              <div className="row-actions">
                <Button size="sm" variant="ghost" onClick={() => setEditing(a)}>
                  Edit
                </Button>
                {a.active && (
                  <Button size="sm" variant="outline" onClick={() => issueLink(a)}>
                    <Link2 size={16} /> {a.passwordSet ? "Create reset link" : "Create invitation link"}
                  </Button>
                )}
                {a.pendingLink && (
                  <ConfirmButton
                    icon={false}
                    label="Revoke link"
                    title="Revoke this link?"
                    description="The link stops working immediately. You can create a new one at any time."
                    confirmLabel="Revoke"
                    onConfirm={() => revoke(a)}
                  />
                )}
                {a.passwordSet && a.id !== user.id && (
                  <ConfirmButton
                    icon={false}
                    label={
                      <>
                        <LogOut size={16} /> Sign out everywhere
                      </>
                    }
                    title={`Sign ${a.memberName || a.login} out everywhere?`}
                    description="Every browser where this account is signed in is signed out. Use it after a lost device or a shared computer."
                    confirmLabel="Sign out everywhere"
                    onConfirm={() => signOutEverywhere(a)}
                  />
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Shows a freshly issued link once; only its hash is stored on the server. */
function IssuedLink({ link, onClose }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(link.url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }
  return (
    <div className="issued-link editor-group" role="status">
      <h2>{link.purpose === "invite" ? "Invitation link" : "Password reset link"} for {link.login}</h2>
      <p>
        Send this link to the person privately. It works once, expires {formatDate(link.expiresAt)}, and is shown only now. Any earlier link for
        this account has stopped working.
      </p>
      <div className="media-input-row">
        <Input readOnly value={link.url} aria-label="Single-use link" onFocus={(e) => e.target.select()} />
        <Button type="button" onClick={copy}>
          <Copy size={16} /> {copied ? "Copied" : "Copy"}
        </Button>
        <Button type="button" variant="ghost" size="icon" aria-label="Hide link" onClick={onClose}>
          <X size={16} />
        </Button>
      </div>
    </div>
  );
}

function AccountForm({ account, permissions, members, onCancel, onSaved }) {
  const isNew = !account.id;
  const [form, setForm] = useState({
    login: account.login || "",
    role: account.role || "member",
    permissions: account.permissions || [],
    active: account.active ?? true,
    memberId: account.memberId || "",
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
  const togglePermission = (p, on) => set("permissions")(on ? [...form.permissions, p] : form.permissions.filter((x) => x !== p));
  // Profiles already linked to another account cannot be picked.
  const available = members.filter((m) => !m.accountId || m.accountId === account.id);

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const d = await api(isNew ? "/admin/accounts" : `/admin/accounts/${account.id}`, {
        method: isNew ? "POST" : "PUT",
        body: JSON.stringify(form),
      });
      onSaved(d.account);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  const owner = form.role === "owner";
  return (
    <form className="editor-form editor-group" onSubmit={save}>
      <h2>{isNew ? "New account" : `Edit ${account.memberName || account.login}`}</h2>
      <div className="form-row">
        <label>
          Email or sign-in name
          <Input
            value={form.login}
            required
            disabled={!isNew}
            maxLength={254}
            pattern="[A-Za-z0-9._@+\-]{3,254}"
            autoComplete="off"
            onChange={(e) => set("login")(e.target.value)}
          />
          {!isNew && <span className="form-note">Sign-in names cannot be changed.</span>}
        </label>
        <label>
          Team profile
          <select className="admin-select" value={form.memberId} onChange={(e) => set("memberId")(e.target.value)}>
            <option value="">Not linked</option>
            {available.map((m) => (
              <option key={m.id} value={m.id}>
                {m.displayName}
              </option>
            ))}
          </select>
          <span className="form-note">Links the sign-in to a public profile, for “My requests” and bylines.</span>
        </label>
      </div>
      <label>
        Role
        <select className="admin-select" value={form.role} onChange={(e) => set("role")(e.target.value)}>
          <option value="member">Team member (only the permissions below)</option>
          <option value="owner">Main administrator (everything, including accounts)</option>
        </select>
      </label>
      <fieldset className="editor-group" disabled={owner}>
        <legend>Permissions</legend>
        {owner && <p className="form-note">The main administrator has every permission.</p>}
        <div className="check-grid">
          {permissions.map((p) => (
            <Checkbox
              key={p}
              label={PERMISSION_LABELS[p] || p}
              checked={owner || form.permissions.includes(p)}
              onChange={(on) => togglePermission(p, on)}
            />
          ))}
        </div>
      </fieldset>
      {!isNew && (
        <Checkbox
          label="Active"
          hint="turning this off signs the person out and voids their links; their credits stay"
          checked={form.active}
          onChange={set("active")}
        />
      )}
      {isNew && <p className="form-note">After creating the account, create an invitation link and send it to the person.</p>}
      <div className="row-actions">
        <Button type="submit" disabled={busy}>
          {busy ? "Saving…" : isNew ? "Create account" : "Save account"}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
      <ErrorText>{error}</ErrorText>
    </form>
  );
}
