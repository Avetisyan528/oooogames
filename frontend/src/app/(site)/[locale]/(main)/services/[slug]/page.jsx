import { ServicePage } from "@/views/Services";
import { PublicData } from "@/lib/content";
import { loadPublic } from "@/lib/server";
import { metadataParams, missing, routeParams } from "@/lib/routing";
import { notFoundMetadata, pageMetadata } from "@/lib/seo";
import { localize } from "@/i18n/core";

export async function generateMetadata({ params }) {
  const { locale, slug } = await metadataParams(params);
  const service = slug && (await loadPublic(`/services/${slug}`)).data?.service;
  if (!service) return notFoundMetadata(locale);
  return pageMetadata(locale, `/services/${service.slug}`, {
    title: localize(service.title, locale),
    description: localize(service.summary, locale) || localize(service.description, locale),
  });
}

export default async function ServiceRoute({ params }) {
  const { slug } = await routeParams(params);
  const path = `/services/${slug}`;
  const result = await loadPublic(path);
  if (!result.data?.service) missing(result);
  return (
    <PublicData value={{ [path]: result }}>
      <ServicePage slug={slug} />
    </PublicData>
  );
}
