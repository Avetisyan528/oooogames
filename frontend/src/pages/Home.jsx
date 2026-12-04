import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUpRight, MapPin, Pause, Play } from "lucide-react";
import { Button } from "../components/ui/button";
import {
  LocalLink,
  OfflineNotice,
  ProjectCard,
  SectionHeading,
  imageUrl,
  usePageTitle,
} from "../components/site";
import { useI18n } from "../i18n";
import { videoFile } from "../lib/api";
import { usePublic } from "../lib/content";
import { LatestPosts } from "./Blog";
import { ServiceList } from "./Services";
import { TeamGrid } from "./About";

const DEFAULT_POSTER = "/images/timesplit-3.jpg";
const TARGETS = { contact: "/contact", portfolio: "/portfolio", services: "/services", about: "/about" };

function useReducedMotion() {
  const query = "(prefers-reduced-motion: reduce)";
  const [reduced, setReduced] = useState(
    () => typeof window !== "undefined" && !!window.matchMedia?.(query).matches,
  );
  useEffect(() => {
    const media = window.matchMedia?.(query);
    if (!media) return undefined;
    const update = () => setReduced(media.matches);
    media.addEventListener?.("change", update);
    return () => media.removeEventListener?.("change", update);
  }, []);
  return reduced;
}

/**
 * The full-bleed hero: the admin-managed reel plays muted and inline behind the headline, with a
 * visible pause control. Visitors who prefer reduced motion, and any visit where the video is
 * missing or fails to load, see the poster image instead.
 */
export function Hero({ hero }) {
  const { t, loc } = useI18n();
  const reduced = useReducedMotion();
  const video = useRef(null);
  const [failed, setFailed] = useState(false);
  const [paused, setPaused] = useState(false);
  const src = videoFile(hero?.videoUrl);
  const poster = imageUrl(hero?.posterUrl) || imageUrl(DEFAULT_POSTER);
  const showVideo = !!src && !reduced && !failed;
  const headline = loc(hero?.headline) || t("hero.headline");
  const subline = loc(hero?.subline) || t("hero.subline");
  const primary = loc(hero?.primaryLabel) || t("hero.primary");
  const secondary = loc(hero?.secondaryLabel) || t("hero.secondary");
  const target = TARGETS[hero?.secondaryTarget] || "/contact";

  useEffect(() => {
    const node = video.current;
    if (!node) return;
    if (paused) node.pause();
    else node.play()?.catch?.(() => setPaused(true));
  }, [paused, showVideo]);

  const explore = (e) => {
    const work = document.getElementById("work");
    if (!work) return;
    e.preventDefault();
    work.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
    work.focus({ preventScroll: true });
  };

  return (
    <section className="video-hero" aria-labelledby="hero-title">
      <div className="video-hero-media">
        {showVideo ? (
          <video
            ref={video}
            src={src}
            poster={poster}
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
            aria-hidden="true"
            onError={() => setFailed(true)}
            data-testid="hero-video"
          />
        ) : (
          <img src={poster} alt="" fetchPriority="high" data-testid="hero-poster" />
        )}
      </div>
      <div className="video-hero-shade" aria-hidden="true" />
      <div className="shell video-hero-content">
        <span className="hero-kicker">{t("hero.eyebrow")}</span>
        <h1 id="hero-title">{headline}</h1>
        {subline && <p>{subline}</p>}
        <div className="hero-actions">
          <Button asChild size="lg">
            <a href="#work" onClick={explore}>
              {primary} <ArrowDown />
            </a>
          </Button>
          <Button asChild size="lg" variant="outline" className="hero-secondary">
            <LocalLink to={target}>
              {secondary} <ArrowUpRight />
            </LocalLink>
          </Button>
        </div>
      </div>
      <div className="shell video-hero-bottom">
        <span className="motto-ticket">{t("hero.motto")}</span>
        <span className="hero-location">
          <MapPin size={14} /> {t("hero.location")}
        </span>
        {showVideo && (
          <button
            type="button"
            className="playback"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? t("hero.play") : t("hero.pause")}
            aria-pressed={paused}
          >
            {paused ? <Play size={16} /> : <Pause size={16} />}
          </button>
        )}
      </div>
    </section>
  );
}

/** /:locale — one continuous page: hero, work, services, studio and team, stories, contact. */
export default function Home() {
  const { t } = useI18n();
  usePageTitle(null);
  const site = usePublic("/site");
  const portfolio = usePublic("/portfolio");
  const services = usePublic("/services");
  const team = usePublic("/team");
  const posts = usePublic("/posts");
  const projects = portfolio.data?.projects || [];
  const featured = projects.filter((p) => p.featured);
  const work = (featured.length ? [...featured, ...projects.filter((p) => !p.featured)] : projects).slice(0, 4);

  return (
    <>
      <Hero hero={site.data?.hero} />
      <OfflineNotice show={portfolio.offline} />
      <div className="studio-strip">
        <div className="shell">
          <span>
            4 O. <strong>{t("footer.tagline").replace(/^4 O\.\s*/, "")}</strong>
          </span>
          <div>{t("home.strip")}</div>
        </div>
      </div>

      <section className="shell section home-work" id="work" tabIndex={-1} aria-labelledby="work-title">
        <SectionHeading
          number="01"
          id="work-title"
          label={t("home.work.label")}
          title={t("home.work.title")}
          to="/portfolio"
          link={t("home.work.all")}
        />
        <div className="game-grid">
          {work.map((p, i) => (
            <ProjectCard key={p.id} project={p} index={i} categories={portfolio.data?.categories} />
          ))}
        </div>
        <div className="section-footer">
          <Button asChild size="lg" variant="outline">
            <LocalLink to="/portfolio">
              {t("home.work.all")} <ArrowUpRight />
            </LocalLink>
          </Button>
        </div>
      </section>

      {services.data?.services?.length > 0 && (
        <section className="shell section home-services" aria-labelledby="services-title">
          <SectionHeading
            number="02"
            id="services-title"
            label={t("home.services.label")}
            title={t("home.services.title")}
            to="/services"
            link={t("home.services.all")}
          />
          <ServiceList services={services.data.services} compact />
        </section>
      )}

      <div className="inverted-panel">
        <section className="shell intro-section" aria-labelledby="studio-title">
          <div>
            <span className="section-label">03 / {t("home.studio.label")}</span>
            <p className="intro-statement" id="studio-title">
              {t("home.studio.title")}
            </p>
          </div>
          <div className="intro-copy">
            <p>{t("home.studio.body")}</p>
            <LocalLink className="text-link" to="/about">
              {t("home.studio.more")} <ArrowUpRight size={18} />
            </LocalLink>
          </div>
        </section>
        {team.data?.members?.length > 0 && (
          <section className="shell home-team">
            <TeamGrid members={team.data.members} limit={4} />
            <LocalLink className="text-link" to="/about#team">
              {t("home.studio.team")} <ArrowUpRight size={18} />
            </LocalLink>
          </section>
        )}
      </div>

      <section className="shell section" aria-labelledby="blog-title">
        <SectionHeading
          number="04"
          id="blog-title"
          label={t("home.blog.label")}
          title={t("home.blog.title")}
          to="/blog"
          link={t("home.blog.all")}
        />
        <LatestPosts posts={posts.data?.posts || []} />
      </section>

      <section className="shell cta-section home-contact" id="contact" aria-labelledby="contact-title">
        <div>
          <span className="section-label">05 / {t("home.contact.label")}</span>
          <h2 id="contact-title">{t("home.contact.title")}</h2>
          <p>{t("home.contact.body")}</p>
        </div>
        <Button asChild size="lg">
          <LocalLink to="/contact">
            {t("cta.button")} <ArrowUpRight />
          </LocalLink>
        </Button>
      </section>
    </>
  );
}
