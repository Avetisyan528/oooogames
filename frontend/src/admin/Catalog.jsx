import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Plus } from "lucide-react";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { api } from "../lib/api";
import {
  can,
  Checkbox,
  cleanText,
  en,
  ErrorText,
  LocalizedField,
  Loading,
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

// Categories

export function Categories() {
  const { data, error: loadError, setData } = useLoad("/admin/categories");
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(null);

  async function reorder(index, delta) {
    const list = move(data.categories, index, delta);
    setData({ categories: list });
    setError("");
    try {
      setData(await api("/admin/category-order", { method: "PUT", body: JSON.stringify({ ids: list.map((c) => c.id) }) }));
    } catch (e) {
      setError(e.message);
    }
  }

  async function archive(c, archived) {
    setError("");
    try {
      setData(await api(`/admin/categories/${c.id}`, { method: "PUT", body: JSON.stringify({ name: c.name, slug: c.slug, archived }) }));
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <section>
      <PageTitle label="PORTFOLIO" title="Categories">
        <Button onClick={() => setEditing({ name: {}, slug: "", archived: false })}>
          <Plus size={16} /> New category
        </Button>
      </PageTitle>
      <p className="muted-text admin-intro">
        Categories filter the public portfolio. Renaming a category never changes project addresses. Archiving hides it from visitors but keeps
        it on the projects that use it, so it can be restored.
      </p>
      <ErrorText>{error}</ErrorText>
      {editing && (
        <CategoryForm
          category={editing}
          onCancel={() => setEditing(null)}
          onSaved={(d) => {
            setData(d);
            setEditing(null);
          }}
        />
      )}
      {!data ? (
        <Loading error={loadError} />
      ) : !data.categories.length ? (
        <p className="empty-state">No categories yet.</p>
      ) : (
        <ol className="admin-rows">
          {data.categories.map((c, i) => (
            <li key={c.id} className={"admin-row" + (c.archived ? " is-muted" : "")}>
              <div className="admin-row-main">
                <strong>{en(c.name)}</strong>
                <span className="muted-text">
                  {c.slug} · {c.publishedCount} published of {c.projectCount} project{c.projectCount === 1 ? "" : "s"}
                </span>
              </div>
              <div className="admin-row-meta">
                <MissingBadges values={[c.name]} />
                {c.archived && <Badge variant="outline">Archived</Badge>}
                <OrderButtons index={i} length={data.categories.length} name={en(c.name)} onMove={reorder} />
                <Button size="sm" variant="ghost" onClick={() => setEditing(c)}>
                  Edit
                </Button>
                <Button size="sm" variant="ghost" onClick={() => archive(c, !c.archived)}>
                  {c.archived ? "Restore" : "Archive"}
                </Button>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function CategoryForm({ category, onCancel, onSaved }) {
  const isNew = !category.id;
  const [form, setForm] = useState({ name: category.name || {}, slug: category.slug || "", archived: !!category.archived });
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const d = await api(isNew ? "/admin/categories" : `/admin/categories/${category.id}`, {
        method: isNew ? "POST" : "PUT",
        body: JSON.stringify({ ...form, name: cleanText(form.name) }),
      });
      onSaved(d);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }
  return (
    <form className="editor-form editor-group" onSubmit={save}>
      <h2>{isNew ? "New category" : `Edit “${en(category.name)}”`}</h2>
      <LocalizedField
        label="Name"
        required
        maxLength={80}
        value={form.name}
        onChange={(name) => setForm((f) => ({ ...f, name, slug: slugTouched ? f.slug : slugify(name.en) }))}
      />
      <label>
        Filter key
        <Input
          value={form.slug}
          required
          pattern="[a-z0-9]+(-[a-z0-9]+)*"
          maxLength={100}
          onChange={(e) => {
            setSlugTouched(true);
            setForm((f) => ({ ...f, slug: e.target.value.toLowerCase() }));
          }}
        />
        <span className="form-note">Used by the portfolio filter. Project addresses never include it, so changing it never breaks a project link.</span>
      </label>
      <div className="row-actions">
        <Button type="submit" disabled={busy}>
          {busy ? "Saving…" : "Save category"}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
      <ErrorText>{error}</ErrorText>
    </form>
  );
}

// Services

export function ServiceList({ user }) {
  const { data, error } = useLoad("/admin/services");
  const manage = can(user, "services.manage");
  return (
    <section>
      <PageTitle label="SERVICES" title="Services">
        {manage && (
          <Button asChild>
            <Link to="/admin/services/new">
              <Plus size={16} /> New service
            </Link>
          </Button>
        )}
      </PageTitle>
      <RoutingRule />
      {!data ? (
        <Loading error={error} />
      ) : !data.services.length ? (
        <p className="empty-state">No services yet.</p>
      ) : (
        <ul className="admin-rows">
          {data.services.map((s) => (
            <li key={s.id} className={"admin-row" + (s.active ? "" : " is-muted")}>
              <div className="admin-row-main">
                <strong>{manage ? <Link to={`/admin/services/${s.id}`}>{en(s.title)}</Link> : en(s.title)}</strong>
                <span className="muted-text">
                  /{s.slug} · Requests go to: {s.members.length ? s.members.map((m) => m.displayName).join(" → ") : "main administrator"}
                </span>
              </div>
              <div className="admin-row-meta">
                <MissingBadges values={[s.title, s.summary]} />
                {!s.active && <Badge variant="outline">Hidden</Badge>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function RoutingRule() {
  return (
    <p className="muted-text admin-intro">
      A request for a service goes to the first responsible person in the list who has an active sign-in. If none has, it goes to the main
      administrator. General contact messages always go to the main administrator.
    </p>
  );
}

const EMPTY_SERVICE = {
  slug: "",
  title: {},
  summary: {},
  description: {},
  deliverables: {},
  requestLabel: {},
  tags: "",
  sortOrder: 0,
  active: true,
  memberIds: [],
  projectIds: [],
};

const toServiceForm = (s) => ({
  ...EMPTY_SERVICE,
  ...s,
  memberIds: (s.members || []).map((m) => m.id),
  projectIds: (s.projects || []).map((p) => p.id),
});

export function ServiceEditor({ user }) {
  const { id } = useParams();
  const isNew = !id;
  const navigate = useNavigate();
  const services = useLoad(isNew ? null : "/admin/services");
  const projects = useLoad("/admin/projects");
  const team = useTeamOptions();
  const [form, setForm] = useState(isNew ? { ...EMPTY_SERVICE } : null);
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  const found = services.data?.services.find((s) => s.id === id);
  useEffect(() => {
    if (found) setForm(toServiceForm(found));
  }, [found]);

  if (!can(user, "services.manage")) return <Notice>Managing services needs the “Manage services” permission.</Notice>;
  if (!isNew && services.data && !found) return <ErrorText>Service not found.</ErrorText>;
  if (!form) return <Loading error={services.error} />;

  const set = (key) => (value) => {
    setStatus("");
    setForm((f) => {
      const next = { ...f, [key]: value };
      if (key === "title" && !slugTouched) next.slug = slugify(value?.en);
      return next;
    });
  };
  const projectOptions = (projects.data?.projects || []).map(({ project: p }) => ({
    id: p.id,
    name: en(p.title),
    hint: p.publication === "published" ? "" : p.publication,
  }));

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setStatus("");
    const body = {
      slug: form.slug,
      title: cleanText(form.title),
      summary: cleanText(form.summary),
      description: cleanText(form.description),
      deliverables: cleanText(form.deliverables),
      requestLabel: cleanText(form.requestLabel),
      tags: form.tags,
      sortOrder: Number(form.sortOrder) || 0,
      active: form.active,
      memberIds: form.memberIds,
      projectIds: form.projectIds,
    };
    try {
      const d = await api(isNew ? "/admin/services" : `/admin/services/${id}`, { method: isNew ? "POST" : "PUT", body: JSON.stringify(body) });
      if (isNew) {
        navigate(`/admin/services/${d.service.id}`, { replace: true });
        return;
      }
      setForm(toServiceForm(d.service));
      setStatus("Saved.");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <PageTitle label={isNew ? "NEW SERVICE" : "EDIT SERVICE"} title={en(form.title) || "Untitled service"}>
        <MissingBadges values={[form.title, form.summary, form.description]} />
      </PageTitle>
      <Link to="/admin/services" className="text-link">
        ← All services
      </Link>
      <form className="editor-form" onSubmit={save}>
        <LocalizedField label="Title" required maxLength={120} value={form.title} onChange={set("title")} />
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
            <span className="form-note">/en/services/{form.slug || "…"}</span>
          </label>
          <label>
            Tags
            <Input value={form.tags} maxLength={200} placeholder="Unity, 2D, mobile" onChange={(e) => set("tags")(e.target.value)} />
          </label>
        </div>
        <LocalizedField label="Summary" multiline rows={2} maxLength={400} value={form.summary} onChange={set("summary")} />
        <LocalizedField label="Description" multiline rows={8} maxLength={10000} value={form.description} onChange={set("description")} />
        <LocalizedField label="Deliverables" multiline rows={4} maxLength={3000} value={form.deliverables} onChange={set("deliverables")} hint="One per line." />
        <LocalizedField label="Request button label" maxLength={60} value={form.requestLabel} onChange={set("requestLabel")} hint="For example: “Request a prototype”." />

        <fieldset className="editor-group">
          <legend>Responsible people</legend>
          <RoutingRule />
          {team.error && <ErrorText>{team.error}</ErrorText>}
          <OrderedPicker label="Responsible team members (in order)" options={team.options} value={form.memberIds} onChange={set("memberIds")} />
        </fieldset>
        <fieldset className="editor-group">
          <legend>Example projects</legend>
          <p className="form-note">Only published projects are shown to visitors.</p>
          {projects.error && <ErrorText>{projects.error}</ErrorText>}
          <OrderedPicker label="Projects shown on this service" options={projectOptions} value={form.projectIds} onChange={set("projectIds")} />
        </fieldset>
        <div className="form-row">
          <Checkbox label="Shown on the site" checked={form.active} onChange={set("active")} />
          <label>
            Sort order
            <Input type="number" value={form.sortOrder} onChange={(e) => set("sortOrder")(e.target.value)} />
          </label>
        </div>
        <div className="row-actions editor-actions">
          <Button type="submit" disabled={busy}>
            {busy ? "Saving…" : isNew ? "Create service" : "Save changes"}
          </Button>
        </div>
        <ErrorText>{error}</ErrorText>
        {status && <Notice>{status}</Notice>}
      </form>
    </section>
  );
}
