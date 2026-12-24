import { MemberPage } from "@/views/About";
import { PublicData } from "@/lib/content";
import { loadPublic } from "@/lib/server";
import { metadataParams, missing, routeParams } from "@/lib/routing";
import { notFoundMetadata, pageMetadata } from "@/lib/seo";
import { localize } from "@/i18n/core";

export async function generateMetadata({ params }) {
  const { locale, slug } = await metadataParams(params);
  const member = slug && (await loadPublic(`/team/${slug}`)).data?.member;
  if (!member) return notFoundMetadata(locale);
  return pageMetadata(locale, `/team/${member.slug || slug}`, {
    title: member.displayName,
    description: localize(member.bio, locale) || localize(member.role, locale),
    image: member.portrait,
    type: "profile",
  });
}

/** /:locale/team/:slug — a member's profile with their credited work and posts. */
export default async function MemberRoute({ params }) {
  const { slug } = await routeParams(params);
  const path = `/team/${slug}`;
  const result = await loadPublic(path);
  if (!result.data?.member) missing(result);
  return (
    <PublicData value={{ [path]: result }}>
      <MemberPage slug={slug} />
    </PublicData>
  );
}
