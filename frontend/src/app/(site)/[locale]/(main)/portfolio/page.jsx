import { Portfolio } from "@/views/Portfolio";
import { PublicData } from "@/lib/content";
import { loadAll } from "@/lib/server";
import { routeParams } from "@/lib/routing";
import { pageMetadata } from "@/lib/seo";
import { translate } from "@/i18n/core";

export async function generateMetadata({ params }) {
  const { locale } = await params;
  return pageMetadata(locale, "/portfolio", {
    title: translate(locale, "nav.portfolio"),
    description: translate(locale, "portfolio.intro"),
  });
}

export default async function PortfolioPage({ params }) {
  await routeParams(params);
  return (
    <PublicData value={await loadAll(["/portfolio"])}>
      <Portfolio />
    </PublicData>
  );
}
