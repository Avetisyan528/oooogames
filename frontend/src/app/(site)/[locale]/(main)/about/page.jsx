import { About } from "@/views/About";
import { PublicData } from "@/lib/content";
import { loadAll } from "@/lib/server";
import { routeParams } from "@/lib/routing";
import { pageMetadata } from "@/lib/seo";
import { translate } from "@/i18n/core";

export async function generateMetadata({ params }) {
  const { locale } = await params;
  return pageMetadata(locale, "/about", {
    title: translate(locale, "nav.about"),
    description: translate(locale, "about.intro"),
  });
}

/** /:locale/about — the studio story, values and team (#team). */
export default async function AboutPage({ params }) {
  await routeParams(params);
  return (
    <PublicData value={await loadAll(["/team"])}>
      <About />
    </PublicData>
  );
}
