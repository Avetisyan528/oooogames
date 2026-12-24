import "@/index.css";
import "@/App.css";
import "@/views/pages.css";
import "@/brand.css";
import "@/redesign.css";
import "@/admin/admin.css";

export const metadata = {
  title: "Studio admin — ooOo Games",
  robots: { index: false, follow: false },
  icons: { icon: [{ url: "/brand/oooo-eye-32.png", sizes: "32x32", type: "image/png" }] },
};

export const viewport = { width: "device-width", initialScale: 1, themeColor: "#000000" };

/** /admin: the studio admin, in English. It is a browser-only app (see AdminRoot). */
export default function AdminLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="stylesheet" href="/fonts/fonts.css" />
      </head>
      <body>{children}</body>
    </html>
  );
}
