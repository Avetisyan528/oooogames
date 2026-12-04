import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Eye, Plus, Star, X } from "lucide-react";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { api, safeImage, videoEmbed, videoFile } from "../lib/api";
import {
  can,
  Checkbox,
  cleanText,
  ConfirmButton,
  DEV_STATUS_LABELS,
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
  OrderedPicker,
  PageTitle,
  slugify,
  useLoad,
  useTeamOptions,
} from "./shared";

const PUBLICATION_LABELS = { draft: "Draft", published: "Published", archived: "Archived" };

export function ProjectList({ user }) {
  const { data, error } = useLoad("/admin/projects");
  const [status, setStatus] = useState("all");
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const rows = (data?.projects || []).filter(
    ({ project: p }) =>
      (status === "all" || p.publication === status) &&
      (!q || [p.slug, ...Object.values(p.title || {})].join(" ").toLowerCase().includes(q)),
  );
  return (
    <section>
      <PageTitle label="PORTFOLIO" title="Projects">
        {data?.canCreate && (
          <Button asChild>
            <Link to="/admin/projects/new">
              <Plus size={16} /> New project
            </Link>
          </Button>
        )}
      </PageTitle>
      <div className="list-filters">
        <label>
          Search
          <Input type="search" value={query} placeholder="Title or URL" onChange={(e) => setQuery(e.target.value)} />
        </label>
        <label>
          Status
          <select className="admin-select" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="all">All</option>
            {Object.entries(PUBLICATION_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!data ? (
        <Loading error={error} />
      ) : !rows.length ? (
        <p className="empty-state">No projects match.</p>
      ) : (
        <ul className="admin-rows">
          {rows.map(({ project: p, canEdit }) => {
            const cover = safeImage(p.coverImage);
            return (
              <li key={p.id} className="admin-row">
                {cover ? <img className="admin-thumb" src={cover} alt="" /> : <span className="admin-thumb" aria-hidden="true" />}
                <div className="admin-row-main">
                  <strong>
                    {canEdit ? <Link to={`/admin/projects/${p.id}`}>{en(p.title)}</Link> : en(p.title)}
                    {p.featured && <Star size={14} className="featured-star" aria-label="Featured" />}
                  </strong>
                  <span className="muted-text">
                    /{p.slug} · {DEV_STATUS_LABELS[p.devStatus] || p.devStatus} · updated {formatDate(p.updatedAt)}
                  </span>
                </div>
                <div className="admin-row-meta">
                  <MissingBadges values={[p.title, p.summary]} />
                  <Badge variant={p.publication === "published" ? "default" : "outline"}>{PUBLICATION_LABELS[p.publication]}</Badge>
                  <Button asChild variant="ghost" size="icon">
                    <Link to={`/admin/preview/project/${p.id}`} aria-label={`Preview ${en(p.title)}`} target="_blank">
                      <Eye size={16} />
                    </Link>
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {data && !can(user, "projects.edit_all") && (
        <p className="form-note">You can open projects you were given editing access to. Being credited on a project does not give editing access.</p>
      )}
    </section>
  );
}

const EMPTY = {
  slug: "",
  title: {},
  summary: {},
  description: {},
  highlights: {},
  origin: {},
  originUrl: "",
  coverImage: "",
  temporaryArtwork: false,
  platforms: "",
  devStatus: "in_development",
  publication: "draft",
  featured: false,
  sortOrder: 0,
  storeUrl: "",
  demoUrl: "",
  trailerUrl: "",
  categoryIds: [],
  media: [],
  authors: [],
  coauthors: [],
};

let mediaKey = 0;

function toForm(p) {
  return {
    ...EMPTY,
    ...p,
    categoryIds: p.categoryIds || [],
    media: (p.media || []).map((m) => ({ ...m, key: m.id })),
    authors: (p.authors || []).map((a) => a.id),
    coauthors: (p.coauthors || []).map((a) => a.id),
  };
}

function guessKind(url) {
  return videoFile(url) || videoEmbed(url) ? "video" : "image";
}

export function ProjectEditor({ user }) {
  const { id } = useParams();
  const isNew = !id;
  const navigate = useNavigate();
  const [form, setForm] = useState(isNew ? { ...EMPTY } : null);
  const [meta, setMeta] = useState(
    isNew ? { canEdit: true, canPublish: can(user, "projects.publish"), canManageEditors: user.role === "owner", editors: [] } : null,
  );
  const [editors, setEditors] = useState([]);
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [status, setStatus] = useState("");
  const categories = useLoad("/admin/categories");
  const team = useTeamOptions();
  const accounts = useLoad(user.role === "owner" ? "/admin/accounts" : null);

  function apply(d) {
    setForm(toForm(d.project));
    setMeta({ canEdit: d.canEdit, canPublish: d.canPublish, canManageEditors: d.canManageEditors, publication: d.project.publication });
    setEditors((d.editors || []).map((e) => ({ accountId: e.accountId, canPublish: e.canPublish })));
    setDirty(false);
  }

  useEffect(() => {
    if (isNew) return;
    api(`/admin/projects/${encodeURIComponent(id)}`)
      .then(apply)
      .catch((e) => setLoadError(e.message));
  }, [id, isNew]);

  if (!form || !meta) return <Loading error={loadError} />;

  const set = (key) => (value) => {
    setStatus("");
    setDirty(true);
    setForm((f) => {
      const next = { ...f, [key]: value };
      if (key === "title" && !slugTouched) next.slug = slugify(value?.en);
      return next;
    });
  };
  const setMedia = (media) => set("media")(media);
  const readOnly = !meta.canEdit;

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setStatus("");
    const body = {
      ...form,
      title: cleanText(form.title),
      summary: cleanText(form.summary),
      description: cleanText(form.description),
      highlights: cleanText(form.highlights),
      origin: cleanText(form.origin),
      sortOrder: Number(form.sortOrder) || 0,
      media: form.media
        .filter((m) => m.url)
        .map((m) => ({ ...(m.id ? { id: m.id } : {}), kind: m.kind, url: m.url, caption: cleanText(m.caption) })),
    };
    delete body.categories;
    delete body.services;
    if (isNew) delete body.publication;
    if (meta.canManageEditors) body.editors = editors;
    try {
      const d = await api(isNew ? "/admin/projects" : `/admin/projects/${id}`, {
        method: isNew ? "POST" : "PUT",
        body: JSON.stringify(body),
      });
      if (isNew) {
        navigate(`/admin/projects/${d.project.id}`, { replace: true });
        return;
      }
      apply(d);
      setStatus("Saved.");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function publication(value) {
    setError("");
    setStatus("");
    try {
      const d = await api(`/admin/projects/${id}/publication`, { method: "PUT", body: JSON.stringify({ publication: value }) });
      apply(d);
      setStatus(value === "published" ? "Published. It is now visible on the portfolio." : value === "archived" ? "Archived." : "Unpublished. It is a draft again.");
    } catch (err) {
      setError(err.message);
    }
  }

  const categoryList = (categories.data?.categories || []).filter((c) => !c.archived || form.categoryIds.includes(c.id));
  const toggleCategory = (cid, on) => set("categoryIds")(on ? [...form.categoryIds, cid] : form.categoryIds.filter((x) => x !== cid));

  return (
    <section>
      <PageTitle label={isNew ? "NEW PROJECT" : "EDIT PROJECT"} title={en(form.title) || "Untitled project"}>
        {!isNew && <Badge variant={meta.publication === "published" ? "default" : "outline"}>{PUBLICATION_LABELS[meta.publication]}</Badge>}
        <MissingBadges values={[form.title, form.summary, form.description]} />
        {!isNew && (
          <Button asChild variant="outline">
            <Link to={`/admin/preview/project/${id}`} target="_blank">
              <Eye size={16} /> Preview
            </Link>
          </Button>
        )}
      </PageTitle>
      <Link to="/admin/projects" className="text-link">
        ← All projects
      </Link>
      {readOnly && <Notice>You can view this project but not edit it. Ask the main administrator for editing access.</Notice>}

      <form className="editor-form" onSubmit={save}>
        <fieldset disabled={readOnly || busy} className="editor-fieldset">
          <LocalizedField label="Title" required maxLength={180} value={form.title} onChange={set("title")} />
          <div className="form-row">
            <label>
              URL slug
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
              <span className="form-note">
                /en/portfolio/{form.slug || "…"}
                {!isNew && meta.publication === "published" && " — changing it keeps the old address working as a redirect."}
              </span>
            </label>
            <label>
              Development status
              <select className="admin-select" value={form.devStatus} onChange={(e) => set("devStatus")(e.target.value)}>
                {Object.entries(DEV_STATUS_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <LocalizedField label="Summary (cards and search results)" multiline rows={2} maxLength={600} value={form.summary} onChange={set("summary")} />
          <LocalizedField label="Description" multiline rows={10} maxLength={20000} value={form.description} onChange={set("description")} hint="Separate paragraphs with an empty line." />
          <LocalizedField label="Highlights" multiline rows={4} maxLength={3000} value={form.highlights} onChange={set("highlights")} hint="One per line." />

          <div className="form-row">
            <MediaInput label="Cover image" value={form.coverImage} onChange={(url) => set("coverImage")(url)} />
            <div className="editor-stack">
              <Checkbox
                label="Temporary artwork"
                hint="shows a “placeholder art” note to visitors"
                checked={form.temporaryArtwork}
                onChange={set("temporaryArtwork")}
              />
              <label>
                Platforms
                <Input value={form.platforms} maxLength={120} placeholder="PC, Android, iOS" onChange={(e) => set("platforms")(e.target.value)} />
              </label>
            </div>
          </div>

          <fieldset className="editor-group">
            <legend>Categories</legend>
            {categories.error && <ErrorText>{categories.error}</ErrorText>}
            <div className="check-grid">
              {categoryList.map((c) => (
                <Checkbox
                  key={c.id}
                  label={en(c.name) + (c.archived ? " (archived)" : "")}
                  checked={form.categoryIds.includes(c.id)}
                  onChange={(on) => toggleCategory(c.id, on)}
                />
              ))}
              {!categoryList.length && !categories.error && <span className="muted-text">No categories yet.</span>}
            </div>
          </fieldset>

          <fieldset className="editor-group">
            <legend>Gallery</legend>
            <ol className="gallery-editor">
              {form.media.map((m, i) => (
                <li key={m.key || m.id}>
                  <div className="gallery-editor-head">
                    <span>
                      {i + 1}. {m.kind === "video" ? "Video" : "Image"}
                    </span>
                    <OrderButtons index={i} length={form.media.length} name={`item ${i + 1}`} onMove={(idx, d) => setMedia(move(form.media, idx, d))} />
                    <Button type="button" variant="ghost" size="icon" aria-label={`Remove item ${i + 1}`} onClick={() => setMedia(form.media.filter((_, j) => j !== i))}>
                      <X size={16} />
                    </Button>
                  </div>
                  <MediaInput
                    label="Image or video"
                    video
                    value={m.url}
                    hint="Upload, or paste an HTTPS image, MP4/WebM, YouTube or Vimeo link."
                    onChange={(url, kind) => setMedia(form.media.map((x, j) => (j === i ? { ...x, url, kind: kind || guessKind(url) } : x)))}
                  />
                  <LocalizedField
                    label="Caption"
                    maxLength={300}
                    value={m.caption}
                    onChange={(caption) => setMedia(form.media.map((x, j) => (j === i ? { ...x, caption } : x)))}
                  />
                </li>
              ))}
            </ol>
            <Button type="button" variant="outline" onClick={() => setMedia([...form.media, { key: `new-${++mediaKey}`, kind: "image", url: "", caption: {} }])}>
              <Plus size={16} /> Add image or video
            </Button>
          </fieldset>

          <fieldset className="editor-group">
            <legend>Credits</legend>
            <p className="form-note">Credits are shown publicly. They do not give anyone editing access.</p>
            {team.error && <ErrorText>{team.error}</ErrorText>}
            <div className="form-row">
              <OrderedPicker
                label="Authors"
                options={team.options}
                value={form.authors}
                onChange={set("authors")}
                excluded={form.coauthors}
                excludedReason="already a co-author"
              />
              <OrderedPicker
                label="Co-authors"
                options={team.options}
                value={form.coauthors}
                onChange={set("coauthors")}
                excluded={form.authors}
                excludedReason="already an author"
              />
            </div>
          </fieldset>

          <fieldset className="editor-group">
            <legend>Links and origin</legend>
            <div className="form-row">
              <label>
                Store page
                <Input type="url" value={form.storeUrl} placeholder="https://" onChange={(e) => set("storeUrl")(e.target.value)} />
              </label>
              <label>
                Playable demo
                <Input type="url" value={form.demoUrl} placeholder="https://" onChange={(e) => set("demoUrl")(e.target.value)} />
              </label>
            </div>
            <div className="form-row">
              <label>
                Trailer (YouTube, Vimeo or video file)
                <Input type="url" value={form.trailerUrl} placeholder="https://" onChange={(e) => set("trailerUrl")(e.target.value)} />
              </label>
              <label>
                Origin link (game jam, client…)
                <Input type="url" value={form.originUrl} placeholder="https://" onChange={(e) => set("originUrl")(e.target.value)} />
              </label>
            </div>
            <LocalizedField label="Origin" maxLength={600} value={form.origin} onChange={set("origin")} hint="For example: “Made for Global Game Jam 2025”." />
          </fieldset>

          <fieldset className="editor-group">
            <legend>Placement</legend>
            <div className="form-row">
              <Checkbox
                label="Featured on the homepage"
                checked={form.featured}
                disabled={!meta.canPublish}
                hint={meta.canPublish ? "" : "needs publish permission"}
                onChange={set("featured")}
              />
              <label>
                Sort order
                <Input type="number" value={form.sortOrder} onChange={(e) => set("sortOrder")(e.target.value)} />
                <span className="form-note">Lower numbers come first.</span>
              </label>
            </div>
          </fieldset>

          {meta.canManageEditors && (
            <EditingAccess accounts={accounts} editors={editors} onChange={(next) => { setDirty(true); setEditors(next); }} />
          )}
        </fieldset>

        {!readOnly && (
          <div className="row-actions editor-actions">
            <Button type="submit" disabled={busy}>
              {busy ? "Saving…" : isNew ? "Create draft" : "Save changes"}
            </Button>
            {dirty && !isNew && <span className="muted-text">Unsaved changes</span>}
          </div>
        )}
        <ErrorText>{error}</ErrorText>
        {status && <Notice>{status}</Notice>}
      </form>

      {!isNew && (
        <div className="editor-group publication-panel">
          <h2>Publication</h2>
          {!meta.canPublish ? (
            <p className="muted-text">Publishing, unpublishing and archiving need publish permission for this project.</p>
          ) : (
            <>
              {dirty && <p className="form-note">Save your changes before changing publication.</p>}
              <div className="row-actions">
                {meta.publication !== "published" && (
                  <Button type="button" disabled={dirty} onClick={() => publication("published")}>
                    Publish
                  </Button>
                )}
                {meta.publication === "published" && (
                  <ConfirmButton
                    icon={false}
                    variant="outline"
                    label="Unpublish"
                    title="Unpublish this project?"
                    description="It disappears from the public portfolio and becomes a draft. Its address stops working until you publish it again."
                    confirmLabel="Unpublish"
                    disabled={dirty}
                    onConfirm={() => publication("draft")}
                  />
                )}
                {meta.publication !== "archived" && (
                  <ConfirmButton
                    icon={false}
                    variant="ghost"
                    label="Archive"
                    title="Archive this project?"
                    description="Archived projects are hidden from visitors but kept with their credits and gallery. You can restore it later."
                    confirmLabel="Archive"
                    disabled={dirty}
                    onConfirm={() => publication("archived")}
                  />
                )}
                {meta.publication === "archived" && (
                  <Button type="button" variant="outline" disabled={dirty} onClick={() => publication("draft")}>
                    Restore as draft
                  </Button>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}

/** Owner-only: which accounts may edit (and publish) this project. Separate from public credit. */
function EditingAccess({ accounts, editors, onChange }) {
  const list = useMemo(() => (accounts.data?.accounts || []).filter((a) => a.role !== "owner"), [accounts.data]);
  const byId = Object.fromEntries(editors.map((e) => [e.accountId, e]));
  const toggle = (accountId, on) => onChange(on ? [...editors, { accountId, canPublish: false }] : editors.filter((e) => e.accountId !== accountId));
  const publish = (accountId, on) => onChange(editors.map((e) => (e.accountId === accountId ? { ...e, canPublish: on } : e)));
  return (
    <fieldset className="editor-group">
      <legend>Editing access</legend>
      <p className="form-note">
        Who may change this project. This is separate from credits: crediting someone does not let them edit, and editors need not be credited.
        The main administrator and accounts with “Edit every project” always have access.
      </p>
      {!accounts.data ? (
        <Loading error={accounts.error} />
      ) : !list.length ? (
        <p className="muted-text">No team accounts yet.</p>
      ) : (
        <ul className="access-list">
          {list.map((a) => {
            const allAccess = a.permissions.includes("projects.edit_all");
            return (
              <li key={a.id}>
                <Checkbox
                  label={`${a.memberName || a.login}${a.active ? "" : " (deactivated)"}`}
                  hint={allAccess ? "edits every project already" : a.login}
                  checked={!!byId[a.id]}
                  onChange={(on) => toggle(a.id, on)}
                />
                <Checkbox
                  label="Can publish this project"
                  disabled={!byId[a.id]}
                  checked={!!byId[a.id]?.canPublish}
                  onChange={(on) => publish(a.id, on)}
                />
              </li>
            );
          })}
        </ul>
      )}
    </fieldset>
  );
}
