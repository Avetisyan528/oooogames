"use client";
import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowUpRight, ExternalLink, Play } from "lucide-react";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "../components/ui/dialog";
import {
  CallToAction,
  Loading,
  LocalLink,
  OfflineNotice,
  PageHeader,
  PersonLink,
  Portrait,
  ProjectCard,
  SectionHeading,
  imageUrl,
} from "../components/site";
import { Text, useI18n } from "../i18n";
import { lines, usePublic } from "../lib/content";
import { videoEmbed, videoFile } from "../lib/api";
import NotFound from "./NotFound";

/** /:locale/portfolio — every published project, filterable by category (?category=slug). */
export function Portfolio() {
  const { t, tn, loc } = useI18n();
  const { data, offline } = usePublic("/portfolio");
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const active = params.get("category") || "";
  const projects = data?.projects || [];
  const categories = data?.categories || [];
  const shown = active
    ? projects.filter((p) => (p.categories || []).includes(active))
    : projects;
  const select = (slug) => {
    const next = new URLSearchParams(params);
    if (slug) next.set("category", slug);
    else next.delete("category");
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };
  return (
    <>
      <PageHeader
        eyebrow={t("portfolio.eyebrow")}
        title={t("portfolio.title")}
        accent={t("portfolio.accent")}
        intro={t("portfolio.intro")}
      />
      <OfflineNotice show={offline} />
      <section className="shell section portfolio-section">
        {categories.length > 0 && (
          <div
            className="filter-bar"
            role="group"
            aria-label={t("portfolio.filter")}
          >
            <button
              type="button"
              aria-pressed={!active}
              className={!active ? "is-active" : ""}
              onClick={() => select("")}
            >
              {t("portfolio.all")}
            </button>
            {categories.map((c) => (
              <button
                key={c.slug}
                type="button"
                aria-pressed={active === c.slug}
                className={active === c.slug ? "is-active" : ""}
                onClick={() => select(c.slug)}
              >
                {loc(c.name)}{" "}
                <span className="filter-count">{c.publishedCount}</span>
              </button>
            ))}
          </div>
        )}
        {!data ? (
          <Loading />
        ) : (
          <>
            <p className="result-count" aria-live="polite">
              {tn("portfolio.count", shown.length)}
            </p>
            {shown.length ? (
              <div className="game-grid">
                {shown.map((p, i) => (
                  <ProjectCard
                    key={p.id}
                    project={p}
                    index={i}
                    categories={categories}
                  />
                ))}
              </div>
            ) : (
              <div className="empty-state">
                <h2>{t("portfolio.empty")}</h2>
                <p>{t("portfolio.emptyBody")}</p>
              </div>
            )}
          </>
        )}
      </section>
      <CallToAction />
    </>
  );
}

/** /:locale/portfolio/:slug — a published project; renamed slugs redirect to the current one. */
export function ProjectPage({ slug }) {
  const { t } = useI18n();
  const { data, status, error } = usePublic(`/portfolio/${slug}`);
  const all = usePublic("/portfolio");
  if (status === 404 || (error && !data)) return <NotFound />;
  if (!data?.project) return <Loading label={t("project.loading")} />;
  const more = (all.data?.projects || [])
    .filter((p) => p.slug !== data.project.slug)
    .slice(0, 3);
  return (
    <>
      <OfflineNotice show={all.offline} />
      <ProjectView
        project={data.project}
        more={more}
        categories={all.data?.categories}
      />
    </>
  );
}

function contactLink(project, media) {
  const q = new URLSearchParams();
  const service = project.services?.[0];
  if (service) q.set("service", service.slug);
  q.set("project", project.slug);
  if (media) q.set("media", media.id);
  return `/contact?${q}`;
}

function Paragraphs({ value }) {
  const { pick } = useI18n();
  const { text, lang } = pick(value);
  return text
    .split(/\n{2,}/)
    .filter(Boolean)
    .map((para, i) => (
      <p key={i} lang={lang}>
        {para}
      </p>
    ));
}

/**
 * The project page body. Also used by the admin preview (preview=true), which renders drafts with
 * the same markup but without links that only work for published projects.
 */
export function ProjectView({
  project,
  preview = false,
  more = [],
  categories = [],
}) {
  const { t, loc, pick } = useI18n();
  const title = loc(project.title);
  const [open, setOpen] = useState(-1);
  const images = (project.media || []).filter((m) => m.kind === "image");
  const highlights = pick(project.highlights);
  // The trailer, then the gallery's videos in their saved order: YouTube/Vimeo players or files.
  const videoUrls = [
    project.trailerUrl,
    ...(project.media || []).filter((m) => m.kind === "video").map((m) => m.url),
  ];
  const videos = [...new Set(videoUrls)]
    .map((url) => ({ url, embed: videoEmbed(url), file: videoFile(url) }))
    .filter((v) => v.embed || v.file);
  const cover = imageUrl(project.coverImage) || imageUrl(images[0]?.url);
  const service = project.services?.[0];
  const requestLabel = service && loc(service.requestLabel);
  useEffect(() => setOpen(-1), [project.id]);
  return (
    <article className="project-page">
      <header className="project-hero">
        {cover && (
          <img
            className="project-hero-image"
            src={cover}
            alt=""
            fetchPriority="high"
          />
        )}
        <div className="project-hero-shade" />
        <div className="shell project-hero-content">
          {!preview && (
            <LocalLink className="back-link" to="/portfolio">
              <ArrowLeft size={16} /> {t("project.back")}
            </LocalLink>
          )}
          <div className="badge-row">
            {project.devStatus && (
              <Badge>{t(`status.${project.devStatus}`)}</Badge>
            )}
            {(project.categories || [])
              .filter((c) => typeof c === "object")
              .map((c) => (
                <Badge key={c.id} variant="outline">
                  {loc(c.name)}
                </Badge>
              ))}
            {project.temporaryArtwork && (
              <Badge variant="outline">{t("portfolio.temporary")}</Badge>
            )}
          </div>
          <Text as="h1" value={project.title} />
          <Text as="p" className="project-summary" value={project.summary} />
          <div className="project-actions">
            {project.storeUrl && (
              <Button asChild size="lg">
                <a href={project.storeUrl} target="_blank" rel="noreferrer">
                  {t("project.store")} <ExternalLink />
                </a>
              </Button>
            )}
            {project.demoUrl && (
              <Button asChild size="lg" variant="outline">
                <a href={project.demoUrl} target="_blank" rel="noreferrer">
                  {t("project.demo")} <Play />
                </a>
              </Button>
            )}
            {!preview && (
              <Button asChild size="lg" variant="outline">
                <LocalLink to={contactLink(project)}>
                  {requestLabel || t("project.request")} <ArrowUpRight />
                </LocalLink>
              </Button>
            )}
          </div>
        </div>
      </header>

      <div className="shell project-body">
        <section className="project-description" aria-labelledby="project-about">
          <h2 className="section-label" id="project-about">
            {t("project.about")}
          </h2>
          <Paragraphs value={project.description} />
          {lines(highlights.text).length > 0 && (
            <>
              <h3>{t("project.highlights")}</h3>
              <ul className="feature-list" lang={highlights.lang}>
                {lines(highlights.text).map((h) => (
                  <li key={h}>{h}</li>
                ))}
              </ul>
            </>
          )}
          {loc(project.origin) && (
            <p className="project-origin">
              <strong>{t("project.origin")}: </strong>
              <Text value={project.origin} />{" "}
              {project.originUrl && (
                <a href={project.originUrl} target="_blank" rel="noreferrer">
                  {t("project.originLink")} <ExternalLink size={14} />
                </a>
              )}
            </p>
          )}
        </section>

        <aside className="project-facts" aria-label={t("project.credits")}>
          {project.devStatus && (
            <div>
              <span>{t("project.status")}</span>
              <strong>{t(`status.${project.devStatus}`)}</strong>
            </div>
          )}
          {project.platforms && (
            <div>
              <span>{t("project.platforms")}</span>
              <strong>{project.platforms}</strong>
            </div>
          )}
          <Credits title={t("project.authors")} people={project.authors} />
          <Credits title={t("project.coauthors")} people={project.coauthors} />
        </aside>
      </div>

      {videos.length > 0 && (
        <section className="shell section project-video">
          <h2 className="section-label">{t("project.trailer")}</h2>
          {videos.map((v) =>
            v.embed ? (
              <div key={v.url} className="video-frame">
                <iframe
                  src={v.embed}
                  title={t("project.video", { title })}
                  allow="encrypted-media; picture-in-picture; fullscreen"
                  loading="lazy"
                />
              </div>
            ) : (
              <video
                key={v.url}
                className="video-frame"
                src={v.file}
                controls
                preload="metadata"
                playsInline
                aria-label={t("project.video", { title })}
              />
            ),
          )}
        </section>
      )}

      {images.length > 0 && (
        <section
          className="shell section project-gallery"
          aria-labelledby="gallery-title"
        >
          <h2 className="section-label" id="gallery-title">
            {t("project.gallery")}
          </h2>
          <div className="gallery-grid">
            {images.map((m, i) => (
              <figure key={m.id}>
                <button
                  type="button"
                  className="gallery-item"
                  onClick={() => setOpen(i)}
                  aria-label={t("project.open", { n: i + 1 })}
                >
                  <img
                    src={imageUrl(m.url)}
                    alt={
                      loc(m.caption) || t("project.image", { title, n: i + 1 })
                    }
                    loading="lazy"
                  />
                </button>
                {(loc(m.caption) || (!preview && service)) && (
                  <figcaption>
                    <Text value={m.caption} />
                    {!preview && service && (
                      <LocalLink
                        className="text-link"
                        to={contactLink(project, m)}
                      >
                        {t("project.requestItem")} <ArrowUpRight size={14} />
                      </LocalLink>
                    )}
                  </figcaption>
                )}
              </figure>
            ))}
          </div>
          <Dialog open={open >= 0} onOpenChange={(v) => !v && setOpen(-1)}>
            <DialogContent className="lightbox">
              <DialogTitle className="sr-only">
                {t("project.image", { title, n: open + 1 })}
              </DialogTitle>
              <DialogDescription className="sr-only">
                {loc(images[open]?.caption) || title}
              </DialogDescription>
              {open >= 0 && images[open] && (
                <img
                  src={imageUrl(images[open].url)}
                  alt={
                    loc(images[open].caption) ||
                    t("project.image", { title, n: open + 1 })
                  }
                />
              )}
            </DialogContent>
          </Dialog>
        </section>
      )}

      {!preview && more.length > 0 && (
        <section className="shell section">
          <SectionHeading
            label={t("project.more")}
            title={t("home.work.title")}
            to="/portfolio"
            link={t("home.work.all")}
          />
          <div className="game-grid">
            {more.map((p) => (
              <ProjectCard key={p.id} project={p} categories={categories} />
            ))}
          </div>
        </section>
      )}
    </article>
  );
}

function Credits({ title, people }) {
  if (!people?.length) return null;
  return (
    <div className="credit-group">
      <span>{title}</span>
      <ul>
        {people.map((p) => (
          <li key={p.id}>
            <Portrait person={p} size={36} />
            <span>
              <PersonLink person={p} />
              {p.role && <Text as="small" value={p.role} />}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
