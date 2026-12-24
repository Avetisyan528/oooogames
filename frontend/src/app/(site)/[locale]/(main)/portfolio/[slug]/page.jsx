import { permanentRedirect } from "next/navigation";
import { ProjectPage } from "@/views/Portfolio";
import { PublicData } from "@/lib/content";
import { loadPublic } from "@/lib/server";
import { metadataParams, missing, routeParams } from "@/lib/routing";
import { notFoundMetadata, pageMetadata } from "@/lib/seo";
import { localize } from "@/i18n/core";

export async function generateMetadata({ params }) {
  const { locale, slug } = await metadataParams(params);
  const project = slug && (await loadPublic(`/portfolio/${slug}`)).data?.project;
  if (!project) return notFoundMetadata(locale);
  return pageMetadata(locale, `/portfolio/${project.slug}`, {
    title: localize(project.title, locale),
    description: localize(project.summary, locale) || localize(project.description, locale),
    image: project.coverImage || project.media?.find((m) => m.kind === "image")?.url,
  });
}

/** /:locale/portfolio/:slug — renamed slugs are permanent redirects to the current address. */
export default async function ProjectRoute({ params }) {
  const { locale, slug } = await routeParams(params);
  const path = `/portfolio/${slug}`;
  const [result, all] = await Promise.all([loadPublic(path), loadPublic("/portfolio")]);
  if (result.data?.redirect) permanentRedirect(`/${locale}/portfolio/${result.data.redirect}`);
  if (!result.data?.project) missing(result);
  return (
    <PublicData value={{ [path]: result, "/portfolio": all }}>
      <ProjectPage slug={slug} />
    </PublicData>
  );
}
