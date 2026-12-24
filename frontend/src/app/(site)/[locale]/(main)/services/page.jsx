import { Services } from "@/views/Services";
import { PublicData } from "@/lib/content";
import { loadAll } from "@/lib/server";
import { routeParams } from "@/lib/routing";
import { pageMetadata } from "@/lib/seo";
import { translate } from "@/i18n/core";

export async function generateMetadata({ params }) {
  const { locale } = await params;
  return pageMetadata(locale, "/services", {
    title: translate(locale, "nav.services"),
    description: translate(locale, "services.intro"),
  });
}

export default async function ServicesPage({ params }) {
  await routeParams(params);
  return (
    <PublicData value={await loadAll(["/services"])}>
      <Services />
    </PublicData>
  );
}
