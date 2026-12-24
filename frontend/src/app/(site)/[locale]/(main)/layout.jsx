import { Footer, LegacyHashRedirect, Navigation, SkipLink } from "@/components/shell";

/** The public pages with the site header and footer (the links page has neither). */
export default function SiteLayout({ children }) {
  return (
    <>
      <LegacyHashRedirect />
      <SkipLink />
      <Navigation />
      <main id="main-content" tabIndex={-1}>
        {children}
      </main>
      <Footer />
    </>
  );
}
