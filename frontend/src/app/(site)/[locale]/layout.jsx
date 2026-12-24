import { I18nProvider } from "@/i18n";
import { translate } from "@/i18n/core";
import { PublicData } from "@/lib/content";
import { loadAll } from "@/lib/server";
import { routeParams } from "@/lib/routing";
import { SITE_ORIGIN, pageMetadata } from "@/lib/seo";
import "@/index.css";
import "@/App.css";
import "@/views/pages.css";
import "@/brand.css";
import "@/redesign.css";

export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#000000",
};

/** Defaults for every page of a language; each page adds its own title, description and links. */
export async function generateMetadata({ params }) {
  const { locale } = await params;
  return {
    metadataBase: new URL(SITE_ORIGIN),
    ...pageMetadata(locale, "/"),
    applicationName: translate(locale, "title.site"),
    icons: {
      icon: [{ url: "/brand/oooo-eye-32.png", sizes: "32x32", type: "image/png" }],
      apple: "/brand/oooo-eye-180.png",
    },
    manifest: "/manifest.json",
  };
}

/**
 * /en/*, /hy/*, /ru/*: the document in that language. The site settings (homepage hero, footer
 * social links) are loaded here once for every page.
 */
export default async function LocaleRoot({ children, params }) {
  const { locale } = await routeParams(params);
  const data = await loadAll(["/site"]);
  return (
    <html lang={locale}>
      <head>
        <link rel="preload" href="/fonts/chakra-petch-bold.ttf" as="font" type="font/ttf" crossOrigin="" />
        <link rel="preload" href="/fonts/space-grotesk-regular.ttf" as="font" type="font/ttf" crossOrigin="" />
        <link rel="stylesheet" href="/fonts/fonts.css" />
      </head>
      <body>
        <I18nProvider locale={locale}>
          <PublicData value={data}>{children}</PublicData>
        </I18nProvider>
      </body>
    </html>
  );
}
