export const API_BASE = process.env.NEXT_PUBLIC_API_URL || "/api";

/** JSON request to the studio API. Errors carry the server's {"error"} message and the HTTP status. */
export async function api(path, options = {}) {
  let response;
  try {
    response = await fetch(API_BASE + path, {
      credentials: "include",
      ...options,
      headers: { "Content-Type": "application/json", ...options.headers },
    });
  } catch {
    throw new Error(
      "We couldn’t reach the studio server. Please try again later.",
    );
  }
  return readResponse(response);
}

async function readResponse(response) {
  const type = response.headers.get("content-type") || "";
  if (!type.includes("application/json"))
    throw new Error(
      "The studio server is unavailable. Please try again later.",
    );
  const body = await response.json();
  if (!response.ok) {
    const error = new Error(
      body.error || "Something went wrong. Please try again.",
    );
    error.status = response.status;
    throw error;
  }
  return body;
}

/**
 * Uploads a file as a raw body (images up to 10 MB, MP4/WebM up to 150 MB). The server detects
 * the type from the file's contents. Resolves to {url, kind: "image" | "video"}.
 */
export async function uploadFile(file) {
  let response;
  try {
    response = await fetch(API_BASE + "/admin/uploads/file", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/octet-stream" },
      body: file,
    });
  } catch {
    throw new Error("The upload was interrupted. Please try again.");
  }
  return readResponse(response);
}

/** Only site images, uploads and HTTPS URLs are rendered. */
export function safeImage(url) {
  return typeof url === "string" &&
    (url.startsWith("/images/") ||
      url.startsWith("/uploads/") ||
      /^https:\/\//i.test(url))
    ? url
    : "";
}

export function videoEmbed(url) {
  try {
    const u = new URL(url);
    if (["www.youtube.com", "youtube.com", "m.youtube.com"].includes(u.hostname)) {
      const id = u.searchParams.get("v") || u.pathname.match(/^\/shorts\/([^/]+)\/?$/)?.[1];
      if (/^[\w-]{11}$/.test(id || ""))
        return "https://www.youtube-nocookie.com/embed/" + id;
    }
    if (u.hostname === "youtu.be" && /^\/[\w-]{11}$/.test(u.pathname))
      return "https://www.youtube-nocookie.com/embed" + u.pathname;
    if (
      ["vimeo.com", "www.vimeo.com"].includes(u.hostname) &&
      /^\/\d+$/.test(u.pathname)
    )
      return "https://player.vimeo.com/video" + u.pathname;
  } catch {}
  return "";
}

/** A directly playable video file (upload or HTTPS .mp4/.webm), as opposed to a YouTube/Vimeo page. */
export function videoFile(url) {
  return typeof url === "string" &&
    (/^\/uploads\/[\w.-]+\.(mp4|webm)$/i.test(url) ||
      /^https:\/\/\S+\.(mp4|webm)(\?\S*)?$/i.test(url))
    ? url
    : "";
}
