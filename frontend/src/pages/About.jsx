import { useEffect } from "react";
import { useLocation, useParams } from "react-router-dom";
import { ArrowLeft, ArrowUpRight, MapPin, UserRound } from "lucide-react";
import { Badge } from "../components/ui/badge";
import {
  CallToAction,
  Loading,
  LocalLink,
  PageHeader,
  SectionHeading,
  imageUrl,
  usePageTitle,
} from "../components/site";
import { asset } from "../data/site";
import { Text, useI18n } from "../i18n";
import { usePublic } from "../lib/content";
import { LatestPosts } from "./Blog";
import NotFound from "./NotFound";

/** The team grid, used on About (#team) and the Home page. */
export function TeamGrid({ members, limit }) {
  const { t, loc } = useI18n();
  const list = limit ? members.slice(0, limit) : members;
  if (!list.length) return <p className="section-description">{t("about.teamEmpty")}</p>;
  return (
    <div className="team-grid">
      {list.map((m) => {
        const portrait = imageUrl(m.portrait);
        return (
          <article className="team-card" key={m.id}>
            <LocalLink to={`/team/${m.slug}`} className="team-card-link">
              <div className="team-photo">
                {portrait ? (
                  <img src={portrait} alt={m.displayName} loading="lazy" />
                ) : (
                  <UserRound size={60} strokeWidth={1} aria-hidden="true" />
                )}
              </div>
              <h3>{m.displayName}</h3>
            </LocalLink>
            <Text as="span" className="team-role" value={m.role} />
            {loc(m.bio) && <Text as="p" value={m.bio} />}
          </article>
        );
      })}
    </div>
  );
}

/** /:locale/about — the studio story, values and team (#team). */
export function About() {
  const { t } = useI18n();
  usePageTitle(t("nav.about"));
  const { hash } = useLocation();
  const { data } = usePublic("/team");
  useEffect(() => {
    if (hash !== "#team") return;
    // Wait for the layout to settle (the team grid loads asynchronously).
    const id = window.setTimeout(
      () => document.getElementById("team")?.scrollIntoView({ block: "start" }),
      data ? 0 : 50,
    );
    return () => window.clearTimeout(id);
  }, [hash, data]);
  return (
    <>
      <PageHeader
        eyebrow={t("about.eyebrow")}
        title={t("about.title")}
        accent={t("about.accent")}
        intro={t("about.intro")}
      />
      <section className="shell about-story">
        <div className="about-photo">
          <img src={asset("/images/timesplit-3.jpg")} alt={t("about.photo")} />
        </div>
        <div className="prose">
          <span className="section-label">{t("about.story")}</span>
          <h2>{t("about.storyTitle")}</h2>
          <p>{t("about.storyBody1")}</p>
          <p>{t("about.storyBody2")}</p>
          <div className="location-note">
            <MapPin size={17} /> {t("about.location")}
          </div>
        </div>
      </section>
      <section className="shell section">
        <SectionHeading number="01" label={t("about.values")} title={t("about.valuesTitle")} />
        <div className="values-grid">
          {[1, 2, 3].map((n) => (
            <article key={n}>
              <span>0{n}</span>
              <h3>{t(`about.value${n}`)}</h3>
              <p>{t(`about.value${n}Body`)}</p>
            </article>
          ))}
        </div>
      </section>
      <section className="shell section team-section" id="team" tabIndex={-1}>
        <SectionHeading number="02" label={t("about.team")} title={t("about.teamTitle")} />
        <p className="section-description">{t("about.teamIntro")}</p>
        {data ? <TeamGrid members={data.members} /> : <Loading />}
      </section>
      <CallToAction />
    </>
  );
}

/** /:locale/team/:slug — a member's profile with their credited work and posts. */
export function MemberPage() {
  const { slug } = useParams();
  const { t, loc } = useI18n();
  const { data, status, error } = usePublic(`/team/${slug}`);
  usePageTitle(data?.member?.displayName);
  if (status === 404 || (error && !data)) return <NotFound />;
  if (!data) return <Loading />;
  const { member, credits, posts } = data;
  const portrait = imageUrl(member.portrait);
  return (
    <>
      <div className="shell breadcrumb">
        <LocalLink to="/about#team">
          <ArrowLeft size={15} /> {t("member.back")}
        </LocalLink>
      </div>
      <section className="shell member-profile">
        <div className="team-photo member-photo">
          {portrait ? (
            <img src={portrait} alt={member.displayName} />
          ) : (
            <UserRound size={80} strokeWidth={1} aria-hidden="true" />
          )}
        </div>
        <div className="prose">
          {member.former && <Badge>{t("member.former")}</Badge>}
          <h1>{member.displayName}</h1>
          <Text as="p" className="team-role" value={member.role} />
          {loc(member.bio)
            ? <Text as="p" value={member.bio} />
            : null}
          {member.links?.length > 0 && (
            <div className="member-links" aria-label={t("member.links")}>
              {member.links.map((l) => (
                <a key={l.url} href={l.url} target="_blank" rel="noreferrer">
                  {l.label} <ArrowUpRight size={14} />
                </a>
              ))}
            </div>
          )}
        </div>
      </section>
      <section className="shell section">
        <SectionHeading label={t("member.work")} title={member.displayName} />
        {credits.length ? (
          <div className="game-grid">
            {credits.map((c) => {
              const cover = imageUrl(c.coverImage);
              return (
                <LocalLink key={c.projectId} to={`/portfolio/${c.slug}`} className="game-card">
                  <div className="card-image">
                    {cover ? <img src={cover} alt="" loading="lazy" /> : <div className="card-image-empty" />}
                    <span className="card-arrow">
                      <ArrowUpRight />
                    </span>
                  </div>
                  <div className="card-meta">
                    <span>{t(c.credit === "author" ? "member.author" : "member.coauthor")}</span>
                  </div>
                  <Text as="h3" value={c.title} />
                  <Text as="p" value={c.summary} />
                </LocalLink>
              );
            })}
          </div>
        ) : (
          <p className="section-description">{t("member.noWork")}</p>
        )}
      </section>
      {posts?.length > 0 && (
        <section className="shell section">
          <SectionHeading label={t("member.posts")} title={t("home.blog.title")} />
          <LatestPosts posts={posts} limit={6} />
        </section>
      )}
    </>
  );
}
