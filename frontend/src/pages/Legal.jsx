import { Fragment } from "react";
import { Badge } from "../components/ui/badge";
import { Loading, LocalLink, PageHeader, usePageTitle } from "../components/site";
import { FALLBACK, useI18n } from "../i18n";
import { usePublic } from "../lib/content";

const BLOCK_TAGS = new Set(["h1", "h2", "h3", "h4", "h5", "h6", "p"]);

/**
 * A legal page saved in the admin: [{type: h1..h6|p, spans: [{text, b, i, u}]}]. Everything is
 * rendered as React text nodes, never as HTML. Line breaks inside a block are kept. The page title
 * is already the page's h1, so a block marked h1 is shown at h1 size but marked up as h2.
 */
export function LegalBlocks({ blocks, lang }) {
  return (
    <div className="prose legal-prose" lang={lang}>
      {(blocks || []).map((block, i) => {
        const type = BLOCK_TAGS.has(block.type) ? block.type : "p";
        const Tag = type === "h1" ? "h2" : type;
        return (
          <Tag key={i} className={type === "h1" ? "legal-h1" : undefined}>
            {(block.spans || []).map((span, j) => {
              let node = String(span.text || "")
                .split("\n")
                .map((line, k) => (
                  <Fragment key={k}>
                    {k > 0 && <br />}
                    {line}
                  </Fragment>
                ));
              if (span.u) node = <u>{node}</u>;
              if (span.i) node = <em>{node}</em>;
              if (span.b) node = <strong>{node}</strong>;
              return <Fragment key={j}>{node}</Fragment>;
            })}
          </Tag>
        );
      })}
    </div>
  );
}

/** The visitor's language, then English, then whichever language has text. */
function pickVersion(document, locale) {
  if (!document) return null;
  const lang = [locale, FALLBACK, ...Object.keys(document)].find((l) => document[l]?.blocks?.length);
  return lang ? { lang, ...document[lang] } : null;
}

/** /:locale/privacy and /:locale/terms: the text saved in the admin, or a placeholder until then. */
export default function Legal({ type }) {
  const { t, locale, formatDate } = useI18n();
  const privacy = type === "privacy";
  const title = t(privacy ? "title.privacy" : "title.terms");
  usePageTitle(title);
  const { data, error } = usePublic(`/legal/${type}`);
  const version = pickVersion(data?.document, locale);

  return (
    <>
      <PageHeader eyebrow={t("legal.eyebrow")} title={title} />
      {!data && !error ? (
        <Loading />
      ) : version ? (
        <div className="article-shell legal-page">
          {version.updatedAt && (
            <p className="legal-updated">
              {t("legal.updated", {
                date: formatDate(version.updatedAt, { day: "numeric", month: "long", year: "numeric" }),
              })}
            </p>
          )}
          <LegalBlocks blocks={version.blocks} lang={version.lang !== locale ? version.lang : undefined} />
        </div>
      ) : (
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
      )}
    </>
  );
}
