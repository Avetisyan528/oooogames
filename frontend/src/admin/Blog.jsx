import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Eye, Plus } from "lucide-react";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { api, safeImage } from "../lib/api";
import {
  can,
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
  Notice,
  OrderedPicker,
  PageTitle,
  slugify,
  useLoad,
  useTeamOptions,
} from "./shared";

const CATEGORIES = ["Blog", "News", "Events"];
const today = () => new Date().toISOString().slice(0, 10);
const scheduled = (post) => post.published && post.date && post.date > today();

function postState(post) {
  if (!post.published) return { label: "Draft", variant: "outline" };
  if (scheduled(post)) return { label: `Scheduled ${formatDate(post.date)}`, variant: "outline" };
  return { label: "Published", variant: "default" };
}

export function PostList() {
  const { data, error } = useLoad("/admin/posts");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const q = query.trim().toLowerCase();
  const rows = (data?.posts || []).filter(
    ({ post: p }) =>
      (filter === "all" || (filter === "draft" ? !p.published : p.published)) &&
      (!q || [p.slug, ...Object.values(p.title || {})].join(" ").toLowerCase().includes(q)),
  );
  return (
    <section>
      <PageTitle label="STORIES" title="Blog, news and events">
        {data?.canCreate && (
          <Button asChild>
            <Link to="/admin/blog/new">
              <Plus size={16} /> New story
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
          Show
          <select className="admin-select" value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="all">All</option>
            <option value="draft">Drafts</option>
            <option value="published">Published and scheduled</option>
          </select>
        </label>
      </div>
      {!data ? (
        <Loading error={error} />
      ) : !rows.length ? (
        <p className="empty-state">No stories match.</p>
      ) : (
        <ul className="admin-rows">
          {rows.map(({ post: p, canEdit }) => {
            const image = safeImage(p.image);
            const state = postState(p);
            return (
              <li key={p.id} className="admin-row">
                {image ? <img className="admin-thumb" src={image} alt="" /> : <span className="admin-thumb" aria-hidden="true" />}
                <div className="admin-row-main">
                  <strong>{canEdit ? <Link to={`/admin/blog/${p.id}`}>{en(p.title)}</Link> : en(p.title)}</strong>
                  <span className="muted-text">
                    {p.category} · /{p.slug}
                    {p.date && ` · ${formatDate(p.date)}`}
                    {p.authors?.length > 0 && ` · ${p.authors.map((a) => a.displayName).join(", ")}`}
                  </span>
                </div>
                <div className="admin-row-meta">
                  <MissingBadges values={[p.title, p.excerpt]} />
                  {p.placeholder && <Badge variant="outline">Sample</Badge>}
                  <Badge variant={state.variant}>{state.label}</Badge>
                  <Button asChild variant="ghost" size="icon">
                    <Link to={`/admin/preview/post/${p.id}`} target="_blank" aria-label={`Preview ${en(p.title)}`}>
                      <Eye size={16} />
                    </Link>
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

const EMPTY = {
  title: {},
  slug: "",
  category: "Blog",
  excerpt: {},
  body: {},
  image: "",
  videoUrl: "",
  author: "",
  authorIds: [],
  date: "",
  published: false,
  placeholder: false,
};

const toForm = (p) => ({ ...EMPTY, ...p, authorIds: (p.authors || []).map((a) => a.id) });

export function PostEditor({ user }) {
  const { id } = useParams();
  const isNew = !id;
  const navigate = useNavigate();
  const [form, setForm] = useState(isNew ? { ...EMPTY, authorIds: user.memberId ? [user.memberId] : [] } : null);
  const [saved, setSaved] = useState(null);
  const [canEdit, setCanEdit] = useState(isNew);
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [status, setStatus] = useState("");
  const team = useTeamOptions();
  const canPublish = can(user, "blog.publish");

  useEffect(() => {
    if (isNew) return;
    api(`/admin/posts/${encodeURIComponent(id)}`)
      .then((d) => {
        setForm(toForm(d.post));
        setSaved(d.post);
        setCanEdit(d.canEdit);
      })
      .catch((e) => setLoadError(e.message));
  }, [id, isNew]);

  if (!form) return <Loading error={loadError} />;

  const set = (key) => (value) => {
    setStatus("");
    setForm((f) => {
      const next = { ...f, [key]: value };
      if (key === "title" && !slugTouched) next.slug = slugify(value?.en);
      return next;
    });
  };
  // Live stories can only be changed by publishers.
  const locked = !canEdit || (saved?.published && !canPublish);
  const canDelete =
    !isNew && ((!saved?.published && canEdit) || (can(user, "blog.edit_all") && canPublish));

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setStatus("");
    const body = {
      title: cleanText(form.title),
      slug: form.slug,
      category: form.category,
      excerpt: cleanText(form.excerpt),
      body: cleanText(form.body),
      image: form.image,
      videoUrl: form.videoUrl,
      author: form.author,
      authorIds: form.authorIds,
      date: form.date,
      published: form.published,
      placeholder: form.placeholder,
    };
    try {
      const d = await api(isNew ? "/admin/posts" : `/admin/posts/${id}`, {
        method: isNew ? "POST" : "PUT",
        body: JSON.stringify(body),
      });
      if (isNew) {
        navigate(`/admin/blog/${d.post.id}`, { replace: true });
        return;
      }
      setForm(toForm(d.post));
      setSaved(d.post);
      setStatus(d.post.published ? (scheduled(d.post) ? `Saved. It goes live on ${formatDate(d.post.date)}.` : "Saved and live.") : "Draft saved.");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setError("");
    try {
      await api(`/admin/posts/${id}`, { method: "DELETE" });
      navigate("/admin/blog", { replace: true });
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section>
      <PageTitle label={isNew ? "NEW STORY" : "EDIT STORY"} title={en(form.title) || "Untitled story"}>
        {saved && <Badge variant={postState(saved).variant}>{postState(saved).label}</Badge>}
        <MissingBadges values={[form.title, form.excerpt, form.body]} />
        {!isNew && (
          <Button asChild variant="outline">
            <Link to={`/admin/preview/post/${id}`} target="_blank">
              <Eye size={16} /> Preview
            </Link>
          </Button>
        )}
      </PageTitle>
      <Link to="/admin/blog" className="text-link">
        ← All stories
      </Link>
      {!canEdit && <Notice>You can read this story but not edit it.</Notice>}
      {canEdit && locked && <Notice>This story is live. Changing it needs publish permission.</Notice>}

      <form className="editor-form" onSubmit={save}>
        <fieldset disabled={locked || busy} className="editor-fieldset">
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
              <span className="form-note">/en/blog/{form.slug || "…"}</span>
            </label>
            <label>
              Category
              <select className="admin-select" value={form.category} onChange={(e) => set("category")(e.target.value)}>
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
          </div>
          <LocalizedField label="Excerpt" multiline rows={2} maxLength={600} value={form.excerpt} onChange={set("excerpt")} />
          <LocalizedField label="Body" multiline rows={14} maxLength={50000} value={form.body} onChange={set("body")} hint="Separate paragraphs with an empty line." />
          <div className="form-row">
            <MediaInput label="Cover image" value={form.image} onChange={(url) => set("image")(url)} />
            <label>
              Video (YouTube, Vimeo or video file)
              <Input type="url" value={form.videoUrl} placeholder="https://" onChange={(e) => set("videoUrl")(e.target.value)} />
            </label>
          </div>
          <fieldset className="editor-group">
            <legend>Byline</legend>
            {team.error && <ErrorText>{team.error}</ErrorText>}
            <OrderedPicker label="Team authors" options={team.options} value={form.authorIds} onChange={set("authorIds")} />
            <label>
              Other author (free text, used when no team member is credited)
              <Input value={form.author} maxLength={100} onChange={(e) => set("author")(e.target.value)} />
            </label>
          </fieldset>
          <fieldset className="editor-group">
            <legend>Publication</legend>
            <div className="form-row">
              <label>
                Date
                <Input type="date" value={form.date} onChange={(e) => set("date")(e.target.value)} />
                <span className="form-note">
                  {form.date && form.date > today()
                    ? `In the future: a published story appears on ${formatDate(form.date)}.`
                    : "Shown on the story. A future date schedules it."}
                </span>
              </label>
              <div className="editor-stack">
                <Checkbox
                  label="Published"
                  checked={form.published}
                  disabled={!canPublish}
                  hint={canPublish ? "" : "needs publish permission; save as a draft for review"}
                  onChange={set("published")}
                />
                <Checkbox label="Sample content" hint="marked as a placeholder on the site" checked={form.placeholder} onChange={set("placeholder")} />
              </div>
            </div>
          </fieldset>
        </fieldset>
        {!locked && (
          <div className="row-actions editor-actions">
            <Button type="submit" disabled={busy}>
              {busy ? "Saving…" : isNew ? "Create" : "Save changes"}
            </Button>
          </div>
        )}
        <ErrorText>{error}</ErrorText>
        {status && <Notice>{status}</Notice>}
      </form>
      {canDelete && (
        <div className="editor-group danger-zone">
          <h2>Delete</h2>
          <p className="muted-text">Deleting removes the story and its comments permanently.</p>
          <ConfirmButton
            icon={false}
            variant="outline"
            label="Delete story"
            title="Delete this story?"
            description="The story and its comments are removed permanently. This cannot be undone."
            confirmLabel="Delete"
            onConfirm={remove}
          />
        </div>
      )}
    </section>
  );
}
