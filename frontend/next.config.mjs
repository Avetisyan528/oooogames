/** @type {import('next').NextConfig} */

// In development the Next server stands in for nginx: API calls, uploads and the sitemap go to the
// local Spring Boot app. In Compose, nginx sends those paths to the backend and never to Next.
const backend = (process.env.API_INTERNAL_URL || "http://127.0.0.1:3001/api").replace(/\/api\/?$/, "");

const nextConfig = {
  // A self-contained server (node server.js) for the Docker image.
  output: "standalone",
  poweredByHeader: false,
  reactStrictMode: true,
  // Language home pages are /en/, /hy/, /ru/ (as in the sitemap); serve them without a redirect.
  skipTrailingSlashRedirect: true,
  async rewrites() {
    if (process.env.NODE_ENV === "production") return [];
    return [
      { source: "/api/:path*", destination: `${backend}/api/:path*` },
      { source: "/uploads/:path*", destination: `${backend}/uploads/:path*` },
      { source: "/sitemap.xml", destination: `${backend}/api/sitemap.xml` },
    ];
  },
};

export default nextConfig;
