import Links from "@/views/Links";
import { PublicData } from "@/lib/content";
import { loadAll } from "@/lib/server";
import { routeParams } from "@/lib/routing";
import { pageMetadata } from "@/lib/seo";
import { localize, translate } from "@/i18n/core";

export async function generateMetadata({ params }) {
  const { locale } = await params;
  const links = (await loadAll(["/links"]))["/links"].data?.links;
  return pageMetadata(locale, "/links", {
    title: translate(locale, "title.links"),
    description: localize(links?.bio, locale) || translate(locale, "footer.tagline"),
  });
}

/** /:locale/links — the link-in-bio page, without the site header and footer. */
export default async function LinksPage({ params }) {
  await routeParams(params);
  return (
    <PublicData value={await loadAll(["/links"])}>
      <main id="main-content" tabIndex={-1}>
        <Links />
      </main>
    </PublicData>
  );
}
