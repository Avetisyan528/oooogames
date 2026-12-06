import { useCallback, useEffect, useRef, useState } from "react";
import { Navigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  MessageSquare,
  Search,
} from "lucide-react";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Textarea } from "../components/ui/textarea";
import {
  CallToAction,
  Loading,
  LocalLink,
  OfflineNotice,
  PageHeader,
  PersonLink,
  Portrait,
  SectionHeading,
  imageUrl,
  usePageTitle,
} from "../components/site";
import { Text, useI18n } from "../i18n";
import { api, videoEmbed, videoFile } from "../lib/api";
import { usePublic } from "../lib/content";
import NotFound from "./NotFound";

const CATEGORIES = ["Blog", "News", "Events"];

export function PostCard({ post }) {
  const { t, formatDate } = useI18n();
  const image = imageUrl(post.image);
  return (
    <LocalLink className="post-card" to={`/blog/${post.slug}`}>
      <div className="post-image">
        {image ? (
          <img src={image} alt="" loading="lazy" />
        ) : (
          <div className="post-no-image">
            <MessageSquare size={44} />
          </div>
        )}
        <Badge className="image-badge">{t(`category.${post.category}`)}</Badge>
        {post.placeholder && (
          <span className="temporary-label">{t("blog.sample")}</span>
        )}
      </div>
      <div className="card-meta">
        <span>
          {post.date
            ? formatDate(post.date, { day: "numeric", month: "short", year: "numeric" })
            : t("blog.fromStudio")}
        </span>
      </div>
      <Text as="h3" value={post.title} />
      <Text as="p" value={post.excerpt} />
    </LocalLink>
  );
}

/** The latest published posts (Home and profile pages). */
export function LatestPosts({ posts, limit = 3 }) {
  const { t } = useI18n();
  return posts.length ? (
    <div className="post-grid">
      {posts.slice(0, limit).map((p) => (
        <PostCard key={p.id} post={p} />
      ))}
    </div>
  ) : (
    <div className="empty-state">
      <MessageSquare />
      <h3>{t("blog.empty")}</h3>
      <p>{t("blog.emptyBody")}</p>
    </div>
  );
}

/**
 * The newest posts in a horizontal track (homepage): cards snap into place, the arrows scroll by
 * one card, and swipe, trackpad and keyboard scrolling work natively. The arrows are disabled at
 * either end; with nothing to scroll they are hidden.
 */
export function PostCarousel({ posts, limit = 10 }) {
  const { t } = useI18n();
  const track = useRef(null);
  const [edges, setEdges] = useState({ start: true, end: true });
  const shown = posts.slice(0, limit);

  const update = useCallback(() => {
    const el = track.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    // scrollLeft is negative in right-to-left layouts; compare magnitudes.
    const x = Math.abs(el.scrollLeft);
    setEdges({ start: x <= 2, end: x >= max - 2 });
  }, []);

  useEffect(() => {
    const el = track.current;
    if (!el) return undefined;
    update();
    el.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      el.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [update, shown.length]);

  if (!shown.length) return <LatestPosts posts={[]} />;

  const scroll = (direction) => {
    const el = track.current;
    const card = el?.querySelector(".post-card");
    if (!el || !card) return;
    const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
    el.scrollBy({ left: direction * (card.getBoundingClientRect().width + gap), behavior: "smooth" });
  };

  return (
    <div className="post-carousel" role="region" aria-roledescription="carousel" aria-label={t("carousel.region")}>
      <ul className="post-carousel-track" ref={track} tabIndex={0}>
        {shown.map((p) => (
          <li key={p.id}>
            <PostCard post={p} />
          </li>
        ))}
      </ul>
      {!(edges.start && edges.end) && (
        <div className="post-carousel-controls">
          <button type="button" onClick={() => scroll(-1)} disabled={edges.start} aria-label={t("carousel.prev")}>
            <ArrowLeft size={18} />
          </button>
          <button type="button" onClick={() => scroll(1)} disabled={edges.end} aria-label={t("carousel.next")}>
            <ArrowRight size={18} />
          </button>
        </div>
      )}
    </div>
  );
}

/** /:locale/blog — published posts, newest first, with category tabs and search. */
export function Blog() {
  const { t, tn, loc } = useI18n();
  usePageTitle(t("nav.blog"));
  const { data, offline } = usePublic("/posts");
  const posts = data?.posts || [];
  const [category, setCategory] = useState("");
  const [search, setSearch] = useState("");
  const q = search.trim().toLowerCase();
  const shown = posts.filter(
    (p) =>
      (!category || p.category === category) &&
      (!q ||
        `${loc(p.title)} ${loc(p.excerpt)}`.toLowerCase().includes(q)),
  );
  return (
    <>
      <PageHeader
        eyebrow={t("blog.eyebrow")}
        title={t("blog.title")}
        accent={t("blog.accent")}
        intro={t("blog.intro")}
      />
      <OfflineNotice show={offline} />
      <section className="shell blog-section">
        <div className="blog-toolbar">
          <div className="filter-bar" role="group" aria-label={t("blog.categories")}>
            {["", ...CATEGORIES].map((c) => (
              <button
                key={c || "all"}
                type="button"
                aria-pressed={category === c}
                className={category === c ? "is-active" : ""}
                onClick={() => setCategory(c)}
              >
                {c ? t(`category.${c}`) : t("blog.all")}
              </button>
            ))}
          </div>
          <div className="search-field">
            <Search size={17} />
            <Input
              type="search"
              aria-label={t("blog.searchLabel")}
              placeholder={t("blog.search")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
        {!data ? (
          <Loading label={t("blog.checking")} />
        ) : (
          <>
            <div aria-live="polite" className="result-count">
              {tn("blog.count", shown.length)}
            </div>
            {shown.length ? (
              <div className="post-grid">
                {shown.map((p) => (
                  <PostCard key={p.id} post={p} />
                ))}
              </div>
            ) : (
              <div className="empty-state">
                <Search />
                <h3>{t("blog.none")}</h3>
                <p>{t("blog.noneBody")}</p>
                {search && (
                  <Button variant="outline" onClick={() => setSearch("")}>
                    {t("blog.clear")}
                  </Button>
                )}
              </div>
            )}
          </>
        )}
      </section>
      <CallToAction />
    </>
  );
}

/** /:locale/blog/:slug — a published post; old slugs redirect to the current permanent URL. */
export function BlogPost() {
  const { slug } = useParams();
  const { locale, t } = useI18n();
  const { data, status, error } = usePublic(`/posts/${slug}`);
  const all = usePublic("/posts");
  if (data?.redirect)
    return <Navigate to={`/${locale}/blog/${data.redirect}`} replace />;
  if (status === 404 || (error && !data)) return <NotFound />;
  if (!data?.post) return <Loading label={t("article.loading")} />;
  const more = (all.data?.posts || []).filter((p) => p.id !== data.post.id).slice(0, 3);
  return (
    <>
      <OfflineNotice show={all.offline} />
      <ArticleView post={data.post} />
      {more.length > 0 && (
        <section className="shell section">
          <SectionHeading label={t("article.moreLabel")} title={t("article.more")} />
          <LatestPosts posts={more} />
        </section>
      )}
    </>
  );
}

function Paragraphs({ value }) {
  const { pick } = useI18n();
  const { text, lang } = pick(value);
  return text
    .split(/\n\s*\n/)
    .filter(Boolean)
    .map((p, i) => (
      <p key={i} lang={lang} style={{ whiteSpace: "pre-line" }}>
        {p}
      </p>
    ));
}

/** The article body; the admin preview renders drafts with preview=true (no sharing or comments). */
export function ArticleView({ post, preview = false }) {
  const { t, loc, formatDate } = useI18n();
  const title = loc(post.title);
  usePageTitle(title);
  const [copied, setCopied] = useState(false);
  const embed = videoEmbed(post.videoUrl);
  const file = videoFile(post.videoUrl);
  const image = imageUrl(post.image);
  const authors = post.authors || [];
  return (
    <>
      {!preview && (
        <div className="shell breadcrumb">
          <LocalLink to="/blog">
            <ArrowLeft size={15} /> {t("article.back")}
          </LocalLink>
        </div>
      )}
      <article className="article-shell">
        <div className="badge-row">
          <Badge variant="default">{t(`category.${post.category}`)}</Badge>
          {post.placeholder && <Badge>{t("article.sampleNote")}</Badge>}
        </div>
        <Text as="h1" value={post.title} />
        <div className="article-meta">
          {authors.length ? (
            <span className="byline">
              {authors.map((a, i) => (
                <span key={a.id}>
                  {i > 0 && ", "}
                  <Portrait person={a} size={28} />
                  <PersonLink person={a} />
                </span>
              ))}
            </span>
          ) : (
            <span>{post.author || "ooOo Games"}</span>
          )}
          {post.date && <time dateTime={post.date}>{formatDate(post.date)}</time>}
        </div>
        {image && <img className="article-cover" src={image} alt="" />}
        <div className="prose">
          <Text as="p" className="article-lead" value={post.excerpt} />
          <Paragraphs value={post.body} />
        </div>
        {embed && (
          <iframe
            className="video-frame"
            title={`${title} — video`}
            src={embed}
            allow="encrypted-media; picture-in-picture; fullscreen"
            loading="lazy"
          />
        )}
        {!embed && file && (
          <video className="video-frame" src={file} controls preload="metadata" playsInline />
        )}
        {!preview && (
          <>
            <div className="article-share">
              <span>{t("article.share")}</span>
              <Button
                variant="outline"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(window.location.href);
                    setCopied(true);
                  } catch {
                    setCopied(false);
                  }
                }}
              >
                {copied ? <Check size={16} /> : <Copy size={16} />}{" "}
                {copied ? t("article.copied") : t("article.copy")}
              </Button>
              <a
                href={
                  "https://www.facebook.com/sharer/sharer.php?u=" +
                  encodeURIComponent(window.location.href)
                }
                target="_blank"
                rel="noreferrer"
                className="text-link"
              >
                Facebook <ExternalLink size={14} />
              </a>
            </div>
            <Comments slug={post.slug} />
          </>
        )}
      </article>
    </>
  );
}

function Comments({ slug }) {
  const { t, error: translateError } = useI18n();
  const [comments, setComments] = useState([]);
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setComments([]);
    setMessage("");
    api(`/posts/${slug}/comments`)
      .then((d) => setComments(d.comments))
      .catch(() => {});
  }, [slug]);
  async function submit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    const found = {};
    if (!data.name?.trim()) found.name = t("validation.name");
    if ((data.message || "").trim().length < 3) found.message = t("validation.comment");
    setErrors(found);
    setMessage("");
    if (Object.keys(found).length) {
      form.querySelector(`[name="${Object.keys(found)[0]}"]`)?.focus();
      return;
    }
    setBusy(true);
    try {
      await api(`/posts/${slug}/comments`, { method: "POST", body: JSON.stringify(data) });
      form.reset();
      setMessage(t("comments.thanks"));
    } catch (err) {
      setMessage(translateError(err.message));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="comments">
      <h2>{t("comments.title")}</h2>
      {comments.map((c) => (
        <article key={c.id}>
          <strong>{c.name}</strong>
          <p>{c.message}</p>
        </article>
      ))}
      {comments.length === 0 && <p className="muted-text">{t("comments.first")}</p>}
      <form onSubmit={submit} noValidate>
        <label>
          {t("comments.name")}
          <Input
            name="name"
            maxLength={80}
            autoComplete="name"
            aria-invalid={!!errors.name}
            aria-describedby={errors.name ? "comment-name-error" : undefined}
          />
          {errors.name && (
            <span className="field-error" id="comment-name-error">
              {errors.name}
            </span>
          )}
        </label>
        <label>
          {t("comments.message")}
          <Textarea
            name="message"
            maxLength={2000}
            aria-invalid={!!errors.message}
            aria-describedby={errors.message ? "comment-message-error" : undefined}
          />
          {errors.message && (
            <span className="field-error" id="comment-message-error">
              {errors.message}
            </span>
          )}
        </label>
        <Button type="submit" disabled={busy}>
          {busy ? t("comments.submitting") : t("comments.submit")}
          <ArrowRight />
        </Button>
        <p className="form-status" role="status">
          {message}
        </p>
      </form>
    </section>
  );
}
