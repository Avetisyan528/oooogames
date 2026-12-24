import { Contact } from "@/views/Contact";
import { PublicData } from "@/lib/content";
import { loadAll } from "@/lib/server";
import { routeParams } from "@/lib/routing";
import { pageMetadata } from "@/lib/seo";
import { translate } from "@/i18n/core";

export async function generateMetadata({ params }) {
  const { locale } = await params;
  return pageMetadata(locale, "/contact", {
    title: translate(locale, "nav.contact"),
    description: translate(locale, "contact.intro"),
  });
}

/** /:locale/contact — ?project=slug attaches that project, so it is loaded with the page. */
export default async function ContactPage({ params, searchParams }) {
  await routeParams(params);
  const project = (await searchParams)?.project;
  const paths = ["/services"];
  if (typeof project === "string" && /^[a-z0-9-]+$/.test(project)) paths.push(`/portfolio/${project}`);
  return (
    <PublicData value={await loadAll(paths)}>
      <Contact />
    </PublicData>
  );
}
