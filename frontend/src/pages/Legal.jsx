import { Badge } from "../components/ui/badge";
import { LocalLink, PageHeader, usePageTitle } from "../components/site";
import { useI18n } from "../i18n";

/** Placeholder privacy policy and terms; the final legal text must be supplied before launch. */
export default function Legal({ type }) {
  const { t } = useI18n();
  const privacy = type === "privacy";
  const title = t(privacy ? "title.privacy" : "title.terms");
  usePageTitle(title);
  return (
    <>
      <PageHeader eyebrow={t("legal.eyebrow")} title={title} />
      <div className="article-shell legal-placeholder">
        <Badge>{t("legal.draft")}</Badge>
        <div className="prose">
          <h2>{t(privacy ? "legal.privacyTitle" : "legal.termsTitle")}</h2>
          <p>{t(privacy ? "legal.privacyBody" : "legal.termsBody")}</p>
          <h3>{t("legal.howTitle")}</h3>
          <p>{t("legal.how1")}</p>
          <p>{t("legal.how2")}</p>
          <p>
            <LocalLink to="/contact">{t("legal.contact")}</LocalLink>
          </p>
        </div>
      </div>
    </>
  );
}
