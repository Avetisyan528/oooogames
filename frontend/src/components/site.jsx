import { useEffect } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { asset } from "../data/site";
import { safeImage } from "../lib/api";
import { Text, useI18n } from "../i18n";

/** Image URL for content images: site images and uploads are served from the site root. */
export const imageUrl = (url) => {
  const safe = safeImage(url);
  return safe.startsWith("/") ? asset(safe) : safe;
};

/** A link inside the current language: <LocalLink to="/portfolio"> → /hy/portfolio. */
export function LocalLink({ to, ...props }) {
  const { path } = useI18n();
  return <Link to={path(to)} {...props} />;
}

/** Sets the document title for the current page, in the current language. */
export function usePageTitle(title) {
  const { t } = useI18n();
  useEffect(() => {
    document.title = title
      ? `${title} — ${t("title.site")}`
      : `${t("title.site")} — ${t("title.home")}`;
  }, [title, t]);
}

export function Brand() {
  const { t } = useI18n();
  return (
    <LocalLink to="/" className="brand" aria-label={t("brand.home")}>
      <img className="brand-logo" src={asset("/brand/oooo-eye-192.png")} alt="" />
      <span className="brand-wordmark">
        ooOo<span>GAMES</span>
      </span>
    </LocalLink>
  );
}

export function Eyebrow({ children }) {
  return (
    <div className="eyebrow">
      <span />
      {children}
    </div>
  );
}

export function SectionHeading({ number, label, title, to, link, id }) {
  return (
    <div className="section-heading">
      <div>
        <span className="section-label">
          {number ? `${number} / ` : ""}
          {label}
        </span>
        <h2 id={id}>{title}</h2>
      </div>
      {to && (
        <LocalLink className="text-link" to={to}>
          {link}
          <ArrowUpRight size={18} />
        </LocalLink>
      )}
    </div>
  );
}

export function PageHeader({ eyebrow, title, accent, intro, children }) {
  return (
    <header className="shell page-header">
      <Eyebrow>{eyebrow}</Eyebrow>
      <h1>
        {title}
        {accent && (
          <>
            <br />
            <span>{accent}</span>
          </>
        )}
      </h1>
      {intro && <p>{intro}</p>}
      {children}
    </header>
  );
}

/** A portfolio card (published card or offline fallback). */
export function ProjectCard({ project, index, categories = [] }) {
  const { t, loc } = useI18n();
  const title = loc(project.title);
  const names = (project.categories || [])
    .map((slug) => categories.find((c) => c.slug === slug))
    .filter(Boolean)
    .map((c) => loc(c.name));
  const cover = imageUrl(project.coverImage);
  return (
    <LocalLink to={`/portfolio/${project.slug}`} className="game-card">
      <div className="card-image">
        {cover ? (
          <img
            src={cover}
            alt={
              project.temporaryArtwork
                ? `${t("portfolio.temporary")}: ${title}`
                : title
            }
            loading="lazy"
          />
        ) : (
          <div className="card-image-empty" aria-hidden="true" />
        )}
        {project.platforms && (
          <Badge className="image-badge">{project.platforms}</Badge>
        )}
        {project.temporaryArtwork && (
          <span className="temporary-label">{t("portfolio.temporary")}</span>
        )}
        <span className="card-arrow">
          <ArrowUpRight />
        </span>
      </div>
      <div className="card-meta">
        <span>
          {names.length
            ? names.join(" · ")
            : t(`status.${project.devStatus}`)}
        </span>
        {index !== undefined && (
          <span>{String(index + 1).padStart(2, "0")}</span>
        )}
      </div>
      <Text as="h3" value={project.title} />
      <Text as="p" value={project.summary} />
    </LocalLink>
  );
}

export function CallToAction() {
  const { t } = useI18n();
  return (
    <section className="shell cta-section">
      <div>
        <span className="section-label">{t("cta.label")}</span>
        <h2>
          {t("cta.title")} <span>{t("cta.accent")}</span>
        </h2>
      </div>
      <Button asChild size="lg">
        <LocalLink to="/contact">
          {t("cta.button")} <ArrowUpRight />
        </LocalLink>
      </Button>
    </section>
  );
}

export function OfflineNotice({ show }) {
  const { t } = useI18n();
  return show ? (
    <p className="offline-notice shell" role="status">
      {t("offline")}
    </p>
  ) : null;
}

export function Loading({ label }) {
  const { t } = useI18n();
  return (
    <div className="shell page-loading" role="status" aria-live="polite">
      {label || t("loading")}
    </div>
  );
}

/** A round portrait, or initials when there is no photo. */
export function Portrait({ person, size = 56 }) {
  const src = imageUrl(person.portrait);
  const initials = (person.displayName || "?")
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return src ? (
    <img
      className="portrait"
      src={src}
      alt=""
      width={size}
      height={size}
      loading="lazy"
    />
  ) : (
    <span
      className="portrait portrait-initials"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}

/** Links a person to their profile when it is public; otherwise just the name. */
export function PersonLink({ person, children }) {
  return person.profile !== false && person.slug ? (
    <LocalLink to={`/team/${person.slug}`}>
      {children || person.displayName}
    </LocalLink>
  ) : (
    <span>{children || person.displayName}</span>
  );
}
