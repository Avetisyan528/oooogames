import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { I18nProvider, LOCALES, LANGUAGE_NAMES } from "../i18n";
import { ProjectView } from "../pages/Portfolio";
import { ArticleView } from "../pages/Blog";
import { Loading, useLoad } from "./shared";

/**
 * Renders a draft exactly as the public page would, in any language, for signed-in editors only:
 * /admin/preview/project/:id and /admin/preview/post/:id.
 */
export function Preview() {
  const { kind, id } = useParams();
  const [locale, setLocale] = useState("en");
  const project = kind === "project";
  const path = project ? `/admin/projects/${encodeURIComponent(id)}` : kind === "post" ? `/admin/posts/${encodeURIComponent(id)}` : null;
  const { data, error } = useLoad(path);
  const back = project ? `/admin/projects/${id}` : `/admin/blog/${id}`;
  return (
    <div className="admin-preview">
      <div className="preview-banner" role="note">
        <strong>Preview — not public.</strong>
        <span>Shown as visitors will see it once published.</span>
        <div className="lang-tabs" role="group" aria-label="Preview language">
          {LOCALES.map((l) => (
            <button key={l} type="button" aria-pressed={locale === l} className={locale === l ? "is-active" : ""} onClick={() => setLocale(l)}>
              {LANGUAGE_NAMES[l]}
            </button>
          ))}
        </div>
        <Link to={back} className="text-link">
          <ArrowLeft size={16} /> Back to the editor
        </Link>
      </div>
      {!path ? (
        <Loading error="Unknown preview." />
      ) : !data ? (
        <Loading error={error} />
      ) : (
        <I18nProvider locale={locale}>
          <div lang={locale}>{project ? <ProjectView project={data.project} preview /> : <ArticleView post={data.post} preview />}</div>
        </I18nProvider>
      )}
    </div>
  );
}
