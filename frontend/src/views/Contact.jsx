"use client";
import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowUpRight, CheckCircle2, Mail, MapPin, X } from "lucide-react";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Textarea } from "../components/ui/textarea";
import { LocalLink, PageHeader, imageUrl } from "../components/site";
import { site } from "../data/site";
import { useI18n } from "../i18n";
import { api } from "../lib/api";
import { usePublic } from "../lib/content";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * /:locale/contact — the inquiry form. ?service=slug preselects a service; ?project=slug and
 * ?media=id attach the project (and gallery item) the visitor wants something similar to, so the
 * request reaches the person responsible with the reference intact.
 */
export function Contact() {
  const { t, loc, locale, error: translateError } = useI18n();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const projectSlug = params.get("project") || "";
  const mediaId = params.get("media") || "";
  const services = usePublic("/services").data?.services || [];
  const project = usePublic(/^[a-z0-9-]+$/.test(projectSlug) ? `/portfolio/${projectSlug}` : null)
    .data?.project;
  const media = project?.media?.find((m) => m.id === mediaId);
  const [service, setService] = useState(params.get("service") || "general");
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [reference, setReference] = useState(null);

  const detach = () => {
    const next = new URLSearchParams(params);
    next.delete("project");
    next.delete("media");
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  async function submit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    const found = {};
    if (!data.name?.trim()) found.name = t("validation.name");
    if (!EMAIL.test((data.email || "").trim())) found.email = t("validation.email");
    if ((data.message || "").trim().length < 10) found.message = t("validation.message");
    setErrors(found);
    setStatus("");
    if (Object.keys(found).length) {
      form.querySelector(`[name="${Object.keys(found)[0]}"]`)?.focus();
      return;
    }
    setBusy(true);
    try {
      const body = {
        ...data,
        locale,
        project: project ? project.slug : "",
        media: media ? media.id : "",
      };
      const result = await api("/contact", { method: "POST", body: JSON.stringify(body) });
      setReference(result.reference || "");
      form.reset();
    } catch (err) {
      setStatus(translateError(err.message));
    } finally {
      setBusy(false);
    }
  }

  const field = (name) => ({
    name,
    "aria-invalid": !!errors[name],
    "aria-describedby": errors[name] ? `${name}-error` : undefined,
  });
  const fieldError = (name) =>
    errors[name] && (
      <span className="field-error" id={`${name}-error`}>
        {errors[name]}
      </span>
    );
  const selected = services.find((s) => s.slug === service);

  return (
    <>
      <PageHeader
        eyebrow={t("contact.eyebrow")}
        title={t("contact.title")}
        accent={t("contact.accent")}
        intro={t("contact.intro")}
      />
      <section className="shell contact-layout">
        <aside>
          <h2>{t("contact.asideTitle")}</h2>
          <p>{t("contact.asideBody")}</p>
          <div className="contact-detail">
            <MapPin />
            <div>
              <span>{t("contact.findUs")}</span>
              <p>{t("contact.location")}</p>
            </div>
          </div>
          {site.email && (
            <div className="contact-detail">
              <Mail />
              <div>
                <span>{t("contact.writeUs")}</span>
                <a href={"mailto:" + site.email}>{site.email}</a>
              </div>
            </div>
          )}
          <span className="contact-signoff">{t("contact.signoff")}</span>
        </aside>
        <div className="contact-form-card">
          {reference !== null ? (
            <div className="success-state" role="status">
              <CheckCircle2 size={48} />
              <h2>{t("contact.successTitle")}</h2>
              <p>{t("contact.successBody")}</p>
              {reference && <p className="reference-code">{t("contact.reference", { ref: reference })}</p>}
              <Button variant="outline" onClick={() => setReference(null)}>
                {t("contact.another")}
              </Button>
            </div>
          ) : (
            <form onSubmit={submit} noValidate>
              {project && (
                <div className="inquiry-attachment">
                  {imageUrl(media?.url || project.coverImage) && (
                    <img src={imageUrl(media?.url || project.coverImage)} alt="" />
                  )}
                  <div>
                    <span>{t("form.about")}</span>
                    <strong>{loc(project.title)}</strong>
                    {media && loc(media.caption) && <small>{loc(media.caption)}</small>}
                  </div>
                  <button type="button" onClick={detach} aria-label={t("form.detach")}>
                    <X size={16} />
                  </button>
                </div>
              )}
              <div className="form-row">
                <label>
                  <span className="label-text">
                    {t("form.name")} <span aria-hidden="true">*</span>
                  </span>
                  <Input {...field("name")} autoComplete="name" maxLength={100} />
                  {fieldError("name")}
                </label>
                <label>
                  <span className="label-text">
                    {t("form.email")} <span aria-hidden="true">*</span>
                  </span>
                  <Input {...field("email")} type="email" autoComplete="email" maxLength={254} />
                  {fieldError("email")}
                </label>
              </div>
              <label>
                <span className="label-text">{t("form.topic")}</span>
                <select
                  name="service"
                  value={selected || service === "press" || !services.length ? service : "general"} onChange={(e) => setService(e.target.value)}>
                  <option value="general">{t("form.topicGeneral")}</option>
                  {services.map((s) => (
                    <option key={s.slug} value={s.slug}>
                      {loc(s.title)}
                    </option>
                  ))}
                  <option value="press">{t("form.topicPress")}</option>
                </select>
              </label>
              <label>
                <span className="label-text">
                  {t("form.message")} <span aria-hidden="true">*</span>
                </span>
                <Textarea
                  {...field("message")}
                  placeholder={project ? t("form.briefPlaceholder") : t("form.messagePlaceholder")}
                  rows={6}
                  maxLength={10000}
                />
                {fieldError("message")}
              </label>
              <label>
                <span className="label-text">{t("form.references")}</span>
                <Textarea name="references" rows={2} maxLength={2000} aria-describedby="references-hint" />
                <small id="references-hint" className="field-hint">
                  {t("form.referencesHint")}
                </small>
              </label>
              <div className="honeypot" aria-hidden="true">
                <label>
                  Website
                  <Input name="website" tabIndex={-1} autoComplete="off" />
                </label>
              </div>
              <p className="form-note">
                {t("form.privacy")} <LocalLink to="/privacy">{t("form.privacyLink")}</LocalLink>.
              </p>
              <Button type="submit" size="lg" disabled={busy}>
                {busy ? t("form.sending") : t("form.send")}
                <ArrowUpRight />
              </Button>
              {status && (
                <p className="form-status error-text" role="alert">
                  {status}
                </p>
              )}
            </form>
          )}
        </div>
      </section>
    </>
  );
}
