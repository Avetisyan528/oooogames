import Legal from "@/views/Legal";
import { PublicData } from "@/lib/content";
import { loadAll } from "@/lib/server";
import { routeParams } from "@/lib/routing";
import { pageMetadata } from "@/lib/seo";
import { translate } from "@/i18n/core";

export async function generateMetadata({ params }) {
  const { locale } = await params;
  return pageMetadata(locale, "/terms", { title: translate(locale, "title.terms") });
}

export default async function LegalPage({ params }) {
  await routeParams(params);
  return (
    <PublicData value={await loadAll(["/legal/terms"])}>
      <Legal type="terms" />
    </PublicData>
  );
}
