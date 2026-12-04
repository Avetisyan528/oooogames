import { useParams } from "react-router-dom";
import { ArrowLeft, ArrowUpRight, Box, Check, Code2, Layers3, Lightbulb } from "lucide-react";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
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
  usePageTitle,
} from "../components/site";
import { Text, useI18n } from "../i18n";
import { lines, tagList, usePublic } from "../lib/content";
import NotFound from "./NotFound";

const ICONS = [Code2, Layers3, Lightbulb, Box];

/** A compact list of services (Home and the Services page). */
export function ServiceList({ services, compact = false }) {
  return (
    <div className={compact ? "service-list service-list-compact" : "service-list"}>
      {services.map((s, i) => {
        const Icon = ICONS[i % ICONS.length];
        return (
          <LocalLink to={`/services/${s.slug}`} key={s.id} className="service-row">
            <div className="service-icon">
              <Icon size={29} strokeWidth={1.5} />
            </div>
            <div>
              <span className="section-label">{String(i + 1).padStart(2, "0")}</span>
              <Text as="h3" value={s.title} />
              <Text as="p" value={compact ? s.summary : s.description} />
              {!compact && tagList(s.tags).length > 0 && (
                <div className="badge-row">
                  {tagList(s.tags).map((tag) => (
                    <Badge key={tag}>{tag}</Badge>
                  ))}
                </div>
              )}
            </div>
            <ArrowUpRight className="service-arrow" size={30} />
          </LocalLink>
        );
      })}
    </div>
  );
}

/** /:locale/services */
export function Services() {
  const { t } = useI18n();
  usePageTitle(t("nav.services"));
  const { data, offline } = usePublic("/services");
  return (
    <>
      <PageHeader
        eyebrow={t("services.eyebrow")}
        title={t("services.title")}
        accent={t("services.accent")}
        intro={t("services.intro")}
      />
      <OfflineNotice show={offline} />
      <section className="shell">
        {!data ? (
          <Loading />
        ) : data.services.length ? (
          <ServiceList services={data.services} />
        ) : (
          <p className="section-description">{t("services.empty")}</p>
        )}
      </section>
      <CallToAction />
    </>
  );
}

/** /:locale/services/:slug — what the service covers, who handles it, relevant work, and a CTA. */
export function ServicePage() {
  const { slug } = useParams();
  const { t, loc, pick } = useI18n();
  const { data, status, error, offline } = usePublic(`/services/${slug}`);
  const s = data?.service;
  usePageTitle(s ? loc(s.title) : null);
  if (status === 404 || (error && !data)) return <NotFound />;
  if (!s) return <Loading />;
  const deliverables = pick(s.deliverables);
  const description = pick(s.description);
  const cta = loc(s.requestLabel) || t("service.cta");
  return (
    <>
      <OfflineNotice show={offline} />
      <div className="shell breadcrumb">
        <LocalLink to="/services">
          <ArrowLeft size={15} /> {t("service.back")}
        </LocalLink>
      </div>
      <PageHeader eyebrow={loc(s.title)} title={loc(s.summary) || loc(s.title)} accent={t("service.together")} />
      <div className="shell detail-body">
        <div className="prose">
          {description.text ? (
            description.text
              .split(/\n{2,}/)
              .filter(Boolean)
              .map((p, i) => (
                <p key={i} lang={description.lang}>
                  {p}
                </p>
              ))
          ) : (
            <>
              <p>{t("service.fallback1")}</p>
              <p>{t("service.fallback2")}</p>
            </>
          )}
          {s.members?.length > 0 && (
            <div className="service-contacts">
              <span className="section-label">{t("service.contact")}</span>
              {s.members.map((m) => (
                <div key={m.id} className="service-contact">
                  <Portrait person={m} size={44} />
                  <span>
                    <PersonLink person={m} />
                    <Text as="small" value={m.role} />
                  </span>
                </div>
              ))}
            </div>
          )}
          <Button asChild size="lg">
            <LocalLink to={`/contact?service=${s.slug}`}>
              {cta} <ArrowUpRight />
            </LocalLink>
          </Button>
        </div>
        {lines(deliverables.text).length > 0 && (
          <aside className="feature-list" lang={deliverables.lang}>
            <span className="section-label">{t("service.how")}</span>
            {lines(deliverables.text).map((f) => (
              <div key={f}>
                <Check size={17} />
                <span>{f}</span>
              </div>
            ))}
          </aside>
        )}
      </div>
      {s.projects?.length > 0 && (
        <section className="shell section">
          <SectionHeading
            number="01"
            label={t("service.work")}
            title={t("service.workTitle")}
            to="/portfolio"
            link={t("home.work.all")}
          />
          <div className="game-grid">
            {s.projects.map((p) => (
              <ProjectCard key={p.id} project={p} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
