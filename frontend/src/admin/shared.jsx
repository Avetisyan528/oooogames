import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Trash2, Upload, X } from "lucide-react";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Textarea } from "../components/ui/textarea";
import { Badge } from "../components/ui/badge";
import {
  AlertDialog,
  AlertDialogTrigger,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogCancel,
  AlertDialogAction,
} from "../components/ui/alert-dialog";
import { api, uploadFile, safeImage, videoFile } from "../lib/api";
import { LOCALES, LANGUAGE_NAMES, localize, missingLocales } from "../i18n";

export const en = (value) => localize(value, "en");

export const PERMISSION_LABELS = {
  "projects.create": "Create projects",
  "projects.edit_all": "Edit every project",
  "projects.publish": "Publish, unpublish, archive and feature projects",
  "blog.write": "Write blog posts (own drafts)",
  "blog.edit_all": "Edit every blog post",
  "blog.publish": "Publish blog posts",
  "categories.manage": "Manage portfolio categories",
  "services.manage": "Manage services",
  "inquiries.manage": "Review and reassign all inquiries",
  "comments.moderate": "Moderate comments",
};

export const DEV_STATUS_LABELS = {
  concept: "Concept",
  prototype: "Prototype",
  in_development: "In development",
  early_access: "Early access",
  released: "Released",
  completed: "Completed",
};

export const INQUIRY_STATUS_LABELS = {
  new: "New",
  in_progress: "In progress",
  waiting: "Waiting for reply",
  done: "Done",
  archived: "Archived",
};

/** Latin-only URL slug from an English title; editors can always change it. */
export function slugify(text) {
  return (text || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);
}

export const can = (user, permission) =>
  user?.role === "owner" || (user?.permissions || []).includes(permission);

/** Loads an API resource; returns {data, error, loading, reload, setData}. */
export function useLoad(path) {
  const [state, setState] = useState({ data: null, error: "", loading: true });
  const reload = useCallback(() => {
    if (!path) return Promise.resolve();
    setState((s) => ({ ...s, loading: true }));
    return api(path)
      .then((data) => setState({ data, error: "", loading: false }))
      .catch((e) => setState((s) => ({ ...s, error: e.message, loading: false })));
  }, [path]);
  useEffect(() => {
    reload();
  }, [reload]);
  const setData = (update) =>
    setState((s) => ({ ...s, data: typeof update === "function" ? update(s.data) : update }));
  return { ...state, reload, setData };
}

export function ErrorText({ children }) {
  return children ? (
    <p className="error-text" role="alert">
      {children}
    </p>
  ) : null;
}

export function Notice({ children }) {
  return (
    <p className="form-status" role="status">
      {children}
    </p>
  );
}

export function Loading({ error }) {
  return error ? (
    <ErrorText>{error}</ErrorText>
  ) : (
    <div className="empty-state" role="status">
      Loading…
    </div>
  );
}

export function PageTitle({ label, title, children }) {
  return (
    <header className="admin-page-title">
      <div>
        <span className="section-label">{label}</span>
        <h1>{title}</h1>
      </div>
      {children && <div className="row-actions">{children}</div>}
    </header>
  );
}

/** "hy missing", "ru missing" badges for one or several localized values of a record. */
export function MissingBadges({ values }) {
  const missing = useMemo(() => {
    const set = new Set();
    for (const v of values) for (const l of missingLocales(v)) set.add(l);
    return LOCALES.filter((l) => set.has(l));
  }, [values]);
  if (!missing.length) return null;
  return missing.map((l) => (
    <Badge key={l} variant="outline" className="missing-badge" title={`${LANGUAGE_NAMES[l]} translation missing`}>
      {l} missing
    </Badge>
  ));
}

/**
 * Edits a localized value {en, hy, ru} with language tabs. Empty languages are marked; English is
 * required where `required` is set because it is the fallback shown when a translation is missing.
 */
export function LocalizedField({ label, value, onChange, required, multiline, rows = 4, maxLength, hint }) {
  const [lang, setLang] = useState("en");
  const id = useId();
  const v = value && typeof value === "object" ? value : { en: value || "" };
  const missing = missingLocales(v);
  const Field = multiline ? Textarea : Input;
  return (
    <div className="localized-field">
      <div className="localized-head">
        <span className="localized-label" id={id + "-label"}>
          {label}
          {required && <span className="required-mark"> * English required</span>}
        </span>
        <div role="tablist" aria-labelledby={id + "-label"} className="lang-tabs">
          {LOCALES.map((l) => (
            <button
              key={l}
              type="button"
              role="tab"
              id={`${id}-tab-${l}`}
              aria-selected={lang === l}
              aria-controls={`${id}-panel`}
              className={lang === l ? "is-active" : ""}
              onClick={() => setLang(l)}
            >
              {LANGUAGE_NAMES[l]}
              {missing.includes(l) && (
                <span className={"missing-dot" + (l === "en" && required ? " is-required" : "")} aria-label="missing" />
              )}
            </button>
          ))}
        </div>
      </div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-tab-${lang}`}>
        <Field
          lang={lang}
          aria-label={`${label} (${LANGUAGE_NAMES[lang]})`}
          value={v[lang] || ""}
          rows={multiline ? rows : undefined}
          maxLength={maxLength}
          required={required && lang === "en"}
          placeholder={lang === "en" ? "" : v.en ? `Falls back to English: ${v.en.slice(0, 80)}` : "Not translated yet"}
          onChange={(e) => onChange({ ...v, [lang]: e.target.value })}
        />
      </div>
      {hint && <span className="form-note">{hint}</span>}
    </div>
  );
}

const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];
const VIDEO_TYPES = ["video/mp4", "video/webm"];

/** Validates size/type in the browser, then uploads. Resolves to {url, kind}. */
export async function checkedUpload(file, { video = false } = {}) {
  const isVideo = VIDEO_TYPES.includes(file.type);
  if (!IMAGE_TYPES.includes(file.type) && !(video && isVideo))
    throw new Error(video ? "Choose a PNG, JPG or WebP image, or an MP4 or WebM video." : "Choose a PNG, JPG or WebP image.");
  if (isVideo && file.size > 150 * 1024 * 1024) throw new Error("Choose a video smaller than 150 MB.");
  if (!isVideo && file.size > 10 * 1024 * 1024) throw new Error("Choose an image smaller than 10 MB.");
  return uploadFile(file);
}

/** URL input plus file upload, with a preview. */
export function MediaInput({ label, value, onChange, video = false, hint }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const id = useId();
  async function pick(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const result = await checkedUpload(file, { video });
      onChange(result.url, result.kind);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  const image = safeImage(value);
  return (
    <div className="media-input">
      <label htmlFor={id}>{label}</label>
      <div className="media-input-row">
        <Input id={id} value={value || ""} placeholder="https://… or upload" onChange={(e) => onChange(e.target.value)} />
        <label className="upload-label compact">
          <Upload size={16} />
          {busy ? "Uploading…" : "Upload"}
          <input
            type="file"
            accept={video ? "image/png,image/jpeg,image/webp,video/mp4,video/webm" : "image/png,image/jpeg,image/webp"}
            onChange={pick}
            disabled={busy}
          />
        </label>
        {value && (
          <Button type="button" variant="ghost" size="icon" aria-label={`Clear ${label}`} onClick={() => onChange("")}>
            <X size={16} />
          </Button>
        )}
      </div>
      {hint && <span className="form-note">{hint}</span>}
      <ErrorText>{error}</ErrorText>
      {videoFile(value) ? (
        <video className="media-preview" src={value} muted controls preload="metadata" />
      ) : (
        image && <img className="media-preview" src={image} alt="" />
      )}
    </div>
  );
}

/** Moves list[index] by delta, returning a new array. */
export function move(list, index, delta) {
  const target = index + delta;
  if (target < 0 || target >= list.length) return list;
  const next = [...list];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

export function OrderButtons({ index, length, onMove, name }) {
  return (
    <>
      <Button type="button" variant="ghost" size="icon" disabled={index === 0} aria-label={`Move ${name} up`} onClick={() => onMove(index, -1)}>
        <ArrowUp size={16} />
      </Button>
      <Button type="button" variant="ghost" size="icon" disabled={index === length - 1} aria-label={`Move ${name} down`} onClick={() => onMove(index, 1)}>
        <ArrowDown size={16} />
      </Button>
    </>
  );
}

/**
 * Searchable, ordered multi-select of records (team members, projects, accounts).
 * `options`: [{id, name, hint}]; `value`: ordered ids; `excluded`: ids selectable elsewhere
 * (e.g. already credited in the other group) which are shown disabled.
 */
export function OrderedPicker({ label, options, value, onChange, excluded = [], excludedReason, placeholder = "Type to search…" }) {
  const [query, setQuery] = useState("");
  const id = useId();
  const byId = Object.fromEntries(options.map((o) => [o.id, o]));
  const q = query.trim().toLowerCase();
  const matches = q
    ? options.filter((o) => !value.includes(o.id) && (o.name + " " + (o.hint || "")).toLowerCase().includes(q)).slice(0, 8)
    : [];
  return (
    <div className="picker">
      <label htmlFor={id}>{label}</label>
      {value.length > 0 && (
        <ol className="picker-chips">
          {value.map((v, i) => (
            <li key={v}>
              <span>
                {i + 1}. {byId[v]?.name || "Unknown"}
                {byId[v]?.hint && <small> · {byId[v].hint}</small>}
              </span>
              <OrderButtons index={i} length={value.length} name={byId[v]?.name || "item"} onMove={(idx, d) => onChange(move(value, idx, d))} />
              <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${byId[v]?.name || "item"}`} onClick={() => onChange(value.filter((x) => x !== v))}>
                <X size={16} />
              </Button>
            </li>
          ))}
        </ol>
      )}
      <Input
        id={id}
        value={query}
        placeholder={placeholder}
        autoComplete="off"
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            const first = matches.find((m) => !excluded.includes(m.id));
            if (first) {
              onChange([...value, first.id]);
              setQuery("");
            }
          }
        }}
      />
      {matches.length > 0 && (
        <ul className="picker-results" aria-label={`${label} suggestions`}>
          {matches.map((m) => {
            const blocked = excluded.includes(m.id);
            return (
              <li key={m.id}>
                <button
                  type="button"
                  disabled={blocked}
                  onClick={() => {
                    onChange([...value, m.id]);
                    setQuery("");
                  }}
                >
                  {m.name}
                  {m.hint && <small> · {m.hint}</small>}
                  {blocked && <small> · {excludedReason}</small>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {q && !matches.length && <span className="form-note">No matches.</span>}
    </div>
  );
}

export function ConfirmButton({ label, title, description, onConfirm, disabled, variant = "ghost", icon = true, confirmLabel = "Confirm" }) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button type="button" variant={variant} disabled={disabled} aria-label={icon ? label : undefined}>
          {icon ? <Trash2 size={17} /> : label}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogTitle className="text-xl font-semibold">{title}</AlertDialogTitle>
        <AlertDialogDescription className="muted-text">{description}</AlertDialogDescription>
        <div className="flex justify-end gap-3">
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>{confirmLabel}</AlertDialogAction>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function Checkbox({ label, checked, onChange, disabled, hint }) {
  return (
    <label className="check-row">
      <input type="checkbox" checked={!!checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span>
        {label}
        {hint && <small className="muted-text"> — {hint}</small>}
      </span>
    </label>
  );
}

export function formatDate(iso) {
  if (!iso) return "";
  const d = new Date(iso.length === 10 ? iso + "T12:00:00" : iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: iso.length === 10 ? undefined : "short" });
}

/** Text with https:// links made clickable; everything else stays plain text. */
export function LinkifiedText({ text }) {
  const parts = (text || "").split(/(https:\/\/[^\s<>"']+)/g);
  return parts.map((p, i) =>
    /^https:\/\//.test(p) ? (
      <a key={i} href={p} target="_blank" rel="noreferrer" className="text-link">
        {p}
      </a>
    ) : (
      <span key={i}>{p}</span>
    ),
  );
}

/** Hooks shared by several editors: team members as picker options. */
export function useTeamOptions() {
  const team = useLoad("/admin/team");
  const options = (team.data?.members || []).map((m) => ({
    id: m.id,
    name: m.displayName,
    hint: [en(m.role), m.status === "former" ? "former member" : ""].filter(Boolean).join(" · "),
  }));
  return { options, error: team.error };
}

/** Strips a localized map to non-empty trimmed values (keeps payloads tidy). */
export function cleanText(value) {
  const out = {};
  if (value && typeof value === "object")
    for (const l of LOCALES) if (value[l]?.trim()) out[l] = value[l].trim();
  return out;
}
