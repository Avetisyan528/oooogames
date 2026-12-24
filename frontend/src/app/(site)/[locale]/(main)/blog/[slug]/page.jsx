import { permanentRedirect } from "next/navigation";
import { BlogPost } from "@/views/Blog";
import { PublicData } from "@/lib/content";
import { loadPublic } from "@/lib/server";
import { metadataParams, missing, routeParams } from "@/lib/routing";
import { notFoundMetadata, pageMetadata } from "@/lib/seo";
import { localize } from "@/i18n/core";

export async function generateMetadata({ params }) {
  const { locale, slug } = await metadataParams(params);
  const post = slug && (await loadPublic(`/posts/${slug}`)).data?.post;
  if (!post) return notFoundMetadata(locale);
  const meta = pageMetadata(locale, `/blog/${post.slug}`, {
    title: localize(post.title, locale),
    description: localize(post.excerpt, locale) || localize(post.body, locale),
    image: post.image,
    type: "article",
  });
  if (/^\d{4}-\d{2}-\d{2}$/.test(post.date || ""))
    meta.openGraph = { ...meta.openGraph, publishedTime: post.date };
  return meta;
}

/** /:locale/blog/:slug — old slugs are permanent redirects to the current address. */
export default async function PostRoute({ params }) {
  const { locale, slug } = await routeParams(params);
  const path = `/posts/${slug}`;
  const [result, all] = await Promise.all([loadPublic(path), loadPublic("/posts")]);
  if (result.data?.redirect) permanentRedirect(`/${locale}/blog/${result.data.redirect}`);
  if (!result.data?.post) missing(result);
  return (
    <PublicData value={{ [path]: result, "/posts": all }}>
      <BlogPost slug={slug} />
    </PublicData>
  );
}
