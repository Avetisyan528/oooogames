import { useState } from "react";
import { Check, Mail } from "lucide-react";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { api, safeImage, videoFile } from "../lib/api";
import { LANGUAGE_NAMES } from "../i18n";
import { ConfirmButton, en, ErrorText, formatDate, INQUIRY_STATUS_LABELS, LinkifiedText, Loading, PageTitle, useLoad } from "./shared";

const OPEN = ["new", "in_progress", "waiting"];
const FILTERS = { open: "Open", new: "New", done: "Done", archived: "Archived", all: "Everything" };

/**
 * "My requests": inquiries routed to this account (the main administrator also gets every general
 * one). Inquiry managers can switch to all requests and reassign them.
 */
export function Inquiries({ user }) {
  const [scope, setScope] = useState("mine");
  const [filter, setFilter] = useState("open");
  const [error, setError] = useState("");
  const { data, error: loadError, setData } = useLoad(`/admin/inquiries?scope=${scope}`);

  async function update(inquiry, change) {
    setError("");
    try {
      const d = await api(`/admin/inquiries/${inquiry.id}`, {
        method: "PUT",
        body: JSON.stringify({ status: inquiry.status, assigneeId: inquiry.assigneeId || "", ...change }),
      });
      setData((s) => ({ ...s, inquiries: s.inquiries.map((i) => (i.id === inquiry.id ? d.inquiry : i)) }));
    } catch (e) {
      setError(e.message);
    }
  }

  const list = (data?.inquiries || [])
    .filter((i) => (filter === "all" ? true : filter === "open" ? OPEN.includes(i.status) : i.status === filter))
    .slice()
    .reverse();
  const statuses = data?.statuses || Object.keys(INQUIRY_STATUS_LABELS);

  return (
    <section>
      <PageTitle label="INBOX" title={scope === "mine" ? "My requests" : "All requests"}>
        {data?.canManage && (
          <div className="segmented" role="group" aria-label="Which requests">
            <button type="button" aria-pressed={scope === "mine"} onClick={() => setScope("mine")}>
              Mine
            </button>
            <button type="button" aria-pressed={scope === "all"} onClick={() => setScope("all")}>
              Everyone’s
            </button>
          </div>
        )}
      </PageTitle>
      <p className="muted-text admin-intro">
        {user.role === "owner"
          ? "You receive requests for services without an active responsible person, plus general contact messages."
          : "Requests for services you are responsible for arrive here. Reply by email, then update the status."}
      </p>
      <label className="inline-filter">
        Show
        <select className="admin-select" value={filter} onChange={(e) => setFilter(e.target.value)}>
          {Object.entries(FILTERS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <ErrorText>{error}</ErrorText>
      {!data ? (
        <Loading error={loadError} />
      ) : !list.length ? (
        <p className="empty-state">Nothing here right now.</p>
      ) : (
        <ul className="inquiry-list admin-cards">
          {list.map((i) => (
            <li key={i.id} className="admin-card">
              <header className="admin-card-head">
                <div>
                  <h2>{i.name}</h2>
                  <a className="text-link" href={`mailto:${i.email}`}>
                    <Mail size={15} /> {i.email}
                  </a>
                </div>
                <div className="admin-card-meta">
                  <Badge variant={i.status === "new" ? "default" : "outline"}>{INQUIRY_STATUS_LABELS[i.status] || i.status}</Badge>
                  <time dateTime={i.createdAt}>{formatDate(i.createdAt)}</time>
                </div>
              </header>
              <dl className="admin-facts">
                <dt>Service</dt>
                <dd>{en(i.serviceTitle) || i.service || "General enquiry"}</dd>
                <dt>Visitor’s language</dt>
                <dd>{LANGUAGE_NAMES[i.locale] || i.locale || "—"}</dd>
                {data.canManage && (
                  <>
                    <dt>Assigned to</dt>
                    <dd>{i.assigneeName || "Main administrator (unassigned)"}</dd>
                  </>
                )}
              </dl>
              {i.origin?.projectId && <Origin origin={i.origin} />}
              <div className="inquiry-message">
                <LinkifiedText text={i.message} />
              </div>
              {i.references && (
                <div className="inquiry-references">
                  <strong>References</strong>
                  <p>
                    <LinkifiedText text={i.references} />
                  </p>
                </div>
              )}
              <div className="row-actions">
                <label>
                  Status
                  <select className="admin-select" value={i.status} onChange={(e) => update(i, { status: e.target.value })}>
                    {statuses.map((s) => (
                      <option key={s} value={s}>
                        {INQUIRY_STATUS_LABELS[s] || s}
                      </option>
                    ))}
                  </select>
                </label>
                {data.canManage && (
                  <label>
                    Assignee
                    <select className="admin-select" value={i.assigneeId || ""} onChange={(e) => update(i, { assigneeId: e.target.value })}>
                      <option value="">Unassigned (main administrator)</option>
                      {(data.assignees || []).map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** The project (and gallery item) the visitor was looking at when they wrote. */
function Origin({ origin }) {
  const cover = safeImage(origin.coverImage);
  const mediaImage = origin.mediaKind !== "video" ? safeImage(origin.mediaUrl) : "";
  const mediaVideo = origin.mediaKind === "video" ? videoFile(origin.mediaUrl) : "";
  return (
    <div className="inquiry-origin">
      <span className="section-label">SENT FROM</span>
      <div className="inquiry-origin-row">
        {cover && <img src={cover} alt="" />}
        <a className="text-link" href={`/en/portfolio/${origin.projectSlug}`} target="_blank" rel="noreferrer">
          {en(origin.projectTitle) || origin.projectSlug}
        </a>
        {mediaImage && <img src={mediaImage} alt="Gallery item the visitor selected" />}
        {mediaVideo && <video src={mediaVideo} muted preload="metadata" aria-label="Gallery video the visitor selected" />}
        {origin.mediaKind === "video" && !mediaVideo && origin.mediaUrl && (
          <a className="text-link" href={origin.mediaUrl} target="_blank" rel="noreferrer">
            Selected video
          </a>
        )}
      </div>
    </div>
  );
}

/** Comment moderation: approve or delete; newest first. */
export function Comments() {
  const { data, error: loadError, setData } = useLoad("/admin/comments");
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("pending");

  async function approve(c) {
    setError("");
    try {
      await api(`/admin/comments/${c.id}`, { method: "PUT" });
      setData((s) => ({ ...s, comments: s.comments.map((x) => (x.id === c.id ? { ...x, approved: true } : x)) }));
    } catch (e) {
      setError(e.message);
    }
  }
  async function remove(c) {
    setError("");
    try {
      await api(`/admin/comments/${c.id}`, { method: "DELETE" });
      setData((s) => ({ ...s, comments: s.comments.filter((x) => x.id !== c.id) }));
    } catch (e) {
      setError(e.message);
    }
  }

  const list = (data?.comments || []).filter((c) => (filter === "pending" ? !c.approved : true)).slice().reverse();
  return (
    <section>
      <PageTitle label="COMMUNITY" title="Comments">
        <div className="segmented" role="group" aria-label="Which comments">
          <button type="button" aria-pressed={filter === "pending"} onClick={() => setFilter("pending")}>
            Awaiting approval
          </button>
          <button type="button" aria-pressed={filter === "all"} onClick={() => setFilter("all")}>
            All
          </button>
        </div>
      </PageTitle>
      <ErrorText>{error}</ErrorText>
      {!data ? (
        <Loading error={loadError} />
      ) : !list.length ? (
        <p className="empty-state">No comments to review.</p>
      ) : (
        <ul className="admin-cards">
          {list.map((c) => (
            <li key={c.id} className="admin-card">
              <header className="admin-card-head">
                <div>
                  <h2>{c.name}</h2>
                  <span className="muted-text">on “{en(c.postTitle) || c.postTitle}”</span>
                </div>
                <div className="admin-card-meta">
                  <Badge variant={c.approved ? "outline" : "default"}>{c.approved ? "Approved" : "Pending"}</Badge>
                  <time dateTime={c.createdAt}>{formatDate(c.createdAt)}</time>
                </div>
              </header>
              <p className="comment-message">{c.message}</p>
              <div className="row-actions">
                {!c.approved && (
                  <Button size="sm" onClick={() => approve(c)}>
                    <Check size={16} /> Approve
                  </Button>
                )}
                <ConfirmButton
                  label={`Delete comment by ${c.name}`}
                  title="Delete this comment?"
                  description="It is removed permanently. This cannot be undone."
                  confirmLabel="Delete"
                  onConfirm={() => remove(c)}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
