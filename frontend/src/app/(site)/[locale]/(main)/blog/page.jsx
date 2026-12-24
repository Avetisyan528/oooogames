import { Blog } from "@/views/Blog";
import { PublicData } from "@/lib/content";
import { loadAll } from "@/lib/server";
import { routeParams } from "@/lib/routing";
import { pageMetadata } from "@/lib/seo";
import { translate } from "@/i18n/core";

export async function generateMetadata({ params }) {
  const { locale } = await params;
  return pageMetadata(locale, "/blog", {
    title: translate(locale, "nav.blog"),
    description: translate(locale, "blog.intro"),
  });
}

export default async function BlogPage({ params }) {
  await routeParams(params);
  return (
    <PublicData value={await loadAll(["/posts"])}>
      <Blog />
    </PublicData>
  );
}
