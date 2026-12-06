import { ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";
import { LocalLink, Loading, usePageTitle } from "../components/site";
import { SocialLinks } from "../components/social";
import { asset } from "../data/site";
import { useI18n } from "../i18n";
import { usePublic } from "../lib/content";

/** A link-page address: site pages open in the app, everything else in a new tab. */
function LinkButton({ item, label }) {
  if (item.url.startsWith("/"))
    return (
      <Link className="links-button" to={item.url}>
        <span>{label}</span>
        <ArrowUpRight size={18} aria-hidden="true" />
      </Link>
    );
  const external = item.url.startsWith("https://");
  return (
    <a
      className="links-button"
      href={item.url}
      {...(external ? { target: "_blank", rel: "noreferrer noopener" } : {})}
    >
      <span>{label}</span>
      <ArrowUpRight size={18} aria-hidden="true" />
    </a>
  );
}

/** /:locale/links — the studio's link-in-bio page, edited under Admin → Links page. */
export default function Links() {
  const { t, loc } = useI18n();
  const { data, error } = usePublic("/links");
  const links = data?.links;
  const title = loc(links?.title) || t("title.site");
  usePageTitle(t("title.links"));
  const items = links?.items || [];

  return (
    <div className="links-page">
      <div className="links-card">
        <LocalLink to="/" className="links-logo" aria-label={t("brand.home")}>
          <img src={asset("/brand/oooo-eye-192.png")} alt="" />
        </LocalLink>
        <h1>{title}</h1>
        <p className="links-bio">{loc(links?.bio) || t("footer.tagline")}</p>
        {!data && !error ? (
          <Loading />
        ) : (
          <>
            {items.length ? (
              <ul className="links-list">
                {items.map((item) => (
                  <li key={item.id}>
                    <LinkButton item={item} label={loc(item.label)} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="links-empty">{t("links.empty")}</p>
            )}
            {links?.showSocials !== false && <SocialLinks socials={data?.socials} size={22} className="links-social" />}
          </>
        )}
        <LocalLink to="/" className="links-site">
          {t("links.site")}
        </LocalLink>
      </div>
    </div>
  );
}
