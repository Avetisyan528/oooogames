import Home from "@/views/Home";
import { PublicData } from "@/lib/content";
import { loadAll } from "@/lib/server";
import { routeParams } from "@/lib/routing";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }) {
  const { locale } = await params;
  return pageMetadata(locale, "/");
}

/** /:locale — hero, work, services, studio and team, stories, contact. */
export default async function HomePage({ params }) {
  await routeParams(params);
  const data = await loadAll(["/portfolio", "/services", "/team", "/posts"]);
  return (
    <PublicData value={data}>
      <Home />
    </PublicData>
  );
}
