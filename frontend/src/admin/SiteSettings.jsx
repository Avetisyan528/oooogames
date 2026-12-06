import { useCallback, useEffect, useRef, useState } from "react";
import { Bold, Italic, Plus, Trash2, Underline } from "lucide-react";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { NETWORKS, NETWORK_NAMES, SocialIcon } from "../components/social";
import { LANGUAGE_NAMES, LOCALES } from "../i18n";
import { api } from "../lib/api";
import { Checkbox, cleanText, ErrorText, Loading, LocalizedField, move, Notice, OrderButtons, PageTitle } from "./shared";

/** Shared save state for the settings forms below. */
function useSaver() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const run = async (action, done) => {
    setBusy(true);
    setError("");
    setStatus("");
    try {
      await action();
      setStatus(done);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, status, setError, setStatus, run };
}

// ---------------------------------------------------------------------------------------------
// Social links (footer)

/** The footer's social links: one address per network and whether it is shown (main administrator). */
export function SocialSettings() {
  const [socials, setSocials] = useState(null);
  const save = useSaver();
  useEffect(() => {
    api("/admin/settings/socials")
      .then((d) => setSocials(d.socials))
      .catch((e) => save.setError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!socials) return <Loading error={save.error} />;

  const update = (network, patch) => {
    save.setStatus("");
    setSocials((list) =>
      list.map((s) => {
        if (s.network !== network) return s;
        const next = { ...s, ...patch };
        if (!next.url.trim()) next.visible = false;
        return next;
      }),
    );
  };

  const submit = (e) => {
    e.preventDefault();
    save.run(async () => {
      const d = await api("/admin/settings/socials", {
        method: "PUT",
        body: JSON.stringify({ socials: socials.map((s) => ({ ...s, url: s.url.trim() })) }),
      });
      setSocials(d.socials);
    }, "Saved. The footer now shows the ticked networks.");
  };

  const byNetwork = Object.fromEntries(socials.map((s) => [s.network, s]));
  return (
    <section>
      <PageTitle label="SITE" title="Social links" />
      <p className="form-note">
        Paste the full https:// address of each profile and tick the ones to show. They appear as small icons in the footer, in this order, and on the
        links page.
      </p>
      <form className="editor-form" onSubmit={submit}>
        <ul className="social-settings">
          {NETWORKS.map((network) => {
            const s = byNetwork[network] || { network, url: "", visible: false };
            return (
              <li key={network}>
                <span className="social-settings-name">
                  <SocialIcon network={network} size={18} />
                  {NETWORK_NAMES[network]}
                </span>
                <Input
                  type="url"
                  inputMode="url"
                  placeholder="https://"
                  aria-label={`${NETWORK_NAMES[network]} address`}
                  value={s.url}
                  maxLength={2000}
                  onChange={(e) => update(network, { url: e.target.value })}
                />
                <Checkbox
                  label="Show"
                  checked={s.visible}
                  disabled={!s.url.trim()}
                  onChange={(visible) => update(network, { visible })}
                />
              </li>
            );
          })}
        </ul>
        <div className="row-actions">
          <Button type="submit" disabled={save.busy}>
            {save.busy ? "Saving…" : "Save social links"}
          </Button>
        </div>
        <ErrorText>{save.error}</ErrorText>
        {save.status && <Notice>{save.status}</Notice>}
      </form>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------
// Links page (/links)

let newLinkCounter = 0;
const newLink = () => ({ key: `new-${++newLinkCounter}`, id: "", label: {}, url: "", visible: true });
const withKeys = (links) => ({ ...links, items: links.items.map((i) => ({ ...i, key: i.id })) });

/** The /links page: heading, short bio, and an ordered list of buttons (main administrator). */
export function LinksSettings() {
  const [links, setLinks] = useState(null);
  const save = useSaver();
  useEffect(() => {
    api("/admin/settings/links")
      .then((d) => setLinks(withKeys(d.links)))
      .catch((e) => save.setError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!links) return <Loading error={save.error} />;

  const set = (patch) => {
    save.setStatus("");
    setLinks((l) => ({ ...l, ...patch }));
  };
  const setItem = (index, patch) => set({ items: links.items.map((item, i) => (i === index ? { ...item, ...patch } : item)) });

  const submit = (e) => {
    e.preventDefault();
    save.run(async () => {
      const body = {
        title: cleanText(links.title),
        bio: cleanText(links.bio),
        showSocials: links.showSocials,
        items: links.items.map(({ key, ...item }) => ({ ...item, label: cleanText(item.label), url: item.url.trim() })),
      };
      const d = await api("/admin/settings/links", { method: "PUT", body: JSON.stringify(body) });
      setLinks(withKeys(d.links));
    }, "Saved. The links page is up to date.");
  };

  return (
    <section>
      <PageTitle label="SITE" title="Links page">
        <Button asChild variant="ghost">
          <a href="/en/links" target="_blank" rel="noreferrer">
            Open /links
          </a>
        </Button>
      </PageTitle>
      <p className="form-note">
        One page for the link in your social bios: oooogames.com/links. Visitors are sent to their own language. Use https:// addresses, mailto: for
        email, or a page of this site starting with / (for example /en/portfolio).
      </p>
      <form className="editor-form" onSubmit={submit}>
        <LocalizedField label="Heading" maxLength={80} value={links.title} onChange={(title) => set({ title })} hint="Empty: “ooOo Games”." />
        <LocalizedField
          label="Short bio"
          multiline
          rows={2}
          maxLength={300}
          value={links.bio}
          onChange={(bio) => set({ bio })}
          hint="Empty: the footer tagline."
        />
        <Checkbox label="Show the social icons under the links" checked={links.showSocials} onChange={(showSocials) => set({ showSocials })} />

        <h2>Links</h2>
        {links.items.length === 0 && <p className="empty-state">No links yet. Add the first one below.</p>}
        <ol className="links-settings">
          {links.items.map((item, i) => (
            <li key={item.key}>
              <div className="links-settings-fields">
                <LocalizedField label={`Link ${i + 1} label`} required maxLength={80} value={item.label} onChange={(label) => setItem(i, { label })} />
                <label>
                  Address
                  <Input value={item.url} maxLength={2000} placeholder="https://…" required onChange={(e) => setItem(i, { url: e.target.value })} />
                </label>
                <Checkbox label="Visible" checked={item.visible} onChange={(visible) => setItem(i, { visible })} />
              </div>
              <div className="links-settings-actions">
                <OrderButtons
                  index={i}
                  length={links.items.length}
                  name={`link ${i + 1}`}
                  onMove={(index, delta) => set({ items: move(links.items, index, delta) })}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove link ${i + 1}`}
                  onClick={() => set({ items: links.items.filter((_, j) => j !== i) })}
                >
                  <Trash2 size={16} />
                </Button>
              </div>
            </li>
          ))}
        </ol>
        <div className="row-actions">
          <Button type="button" variant="outline" onClick={() => set({ items: [...links.items, newLink()] })}>
            <Plus size={16} /> Add link
          </Button>
          <Button type="submit" disabled={save.busy}>
            {save.busy ? "Saving…" : "Save links page"}
          </Button>
        </div>
        <ErrorText>{save.error}</ErrorText>
        {save.status && <Notice>{save.status}</Notice>}
      </form>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------
// Privacy policy and terms of use

const DOCUMENTS = { privacy: "Privacy policy", terms: "Terms of use" };
const BLOCK_TYPES = [
  ["p", "Paragraph"],
  ["h1", "Heading 1"],
  ["h2", "Heading 2"],
  ["h3", "Heading 3"],
  ["h4", "Heading 4"],
  ["h5", "Heading 5"],
  ["h6", "Heading 6"],
];
const BLOCK_TAGS = new Set(BLOCK_TYPES.map(([t]) => t));
const BLOCK_ELEMENTS = new Set(["P", "DIV", "H1", "H2", "H3", "H4", "H5", "H6", "LI", "UL", "OL", "BLOCKQUOTE", "PRE", "SECTION", "ARTICLE"]);

const IGNORED_ELEMENTS = new Set(["SCRIPT", "STYLE", "TEMPLATE", "NOSCRIPT"]);

const escapeHtml =(s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Saved blocks → the editor's starting HTML (all text escaped). */
export function blocksToHtml(blocks) {
  if (!blocks?.length) return "<p><br></p>";
  return blocks
    .map((block) => {
      const tag = BLOCK_TAGS.has(block.type) ? block.type : "p";
      const inner = (block.spans || [])
        .map((span) => {
          let html = escapeHtml(String(span.text || "")).replace(/\n/g, "<br>");
          if (span.u) html = `<u>${html}</u>`;
          if (span.i) html = `<i>${html}</i>`;
          if (span.b) html = `<b>${html}</b>`;
          return html;
        })
        .join("");
      return `<${tag}>${inner || "<br>"}</${tag}>`;
    })
    .join("");
}

/** Bold, italic and underline from tags or inline styles (browsers produce either). */
function marksOf(el, marks) {
  const next = { ...marks };
  const tag = el.tagName;
  if (tag === "B" || tag === "STRONG") next.b = true;
  if (tag === "I" || tag === "EM") next.i = true;
  if (tag === "U") next.u = true;
  const style = el.style;
  if (style) {
    if (style.fontWeight === "bold" || Number(style.fontWeight) >= 600) next.b = true;
    if (style.fontStyle === "italic") next.i = true;
    if ((style.textDecorationLine || style.textDecoration || "").includes("underline")) next.u = true;
  }
  return next;
}

/** The editor's DOM → [{type, spans: [{text, b, i, u}]}]; anything else the browser added is dropped. */
export function htmlToBlocks(root) {
  const blocks = [];
  let current = null;

  const push = (text, marks) => {
    if (!text) return;
    if (!current) {
      current = { type: "p", spans: [] };
      blocks.push(current);
    }
    const last = current.spans[current.spans.length - 1];
    const same = last && !!last.b === !!marks.b && !!last.i === !!marks.i && !!last.u === !!marks.u;
    if (same) last.text += text;
    else current.spans.push({ text, ...(marks.b && { b: true }), ...(marks.i && { i: true }), ...(marks.u && { u: true }) });
  };

  const inline = (node, marks) => {
    if (node.nodeType === Node.TEXT_NODE) return push(node.nodeValue.replace(/ /g, " "), marks);
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    if (node.tagName === "BR") return push("\n", marks);
    if (IGNORED_ELEMENTS.has(node.tagName)) return;
    if (BLOCK_ELEMENTS.has(node.tagName)) return block(node);
    const inner = marksOf(node, marks);
    node.childNodes.forEach((child) => inline(child, inner));
  };

  const block = (el) => {
    current = null;
    if ([...el.children].some((c) => BLOCK_ELEMENTS.has(c.tagName))) {
      el.childNodes.forEach((child) => inline(child, {}));
      current = null;
      return;
    }
    const tag = el.tagName.toLowerCase();
    current = { type: BLOCK_TAGS.has(tag) ? tag : "p", spans: [] };
    blocks.push(current);
    el.childNodes.forEach((child) => inline(child, marksOf(el, {})));
    current = null;
  };

  root.childNodes.forEach((child) => inline(child, {}));

  return blocks
    .map((b) => {
      // A browser's trailing <br> keeps empty lines editable; it is not content.
      const spans = b.spans.map((s) => ({ ...s }));
      while (spans.length) {
        const last = spans[spans.length - 1];
        last.text = last.text.replace(/\n+$/, "");
        if (last.text) break;
        spans.pop();
      }
      return { ...b, spans };
    })
    .filter((b) => b.spans.some((s) => s.text.trim()));
}

/**
 * A small rich-text box: block type (paragraph or heading 1–6) plus bold, italic and underline.
 * Pasted text arrives as plain text, so formatting copied from other documents never sneaks in.
 */
function RichTextEditor({ initialBlocks, onChange, label, lang }) {
  const editor = useRef(null);
  const [state, setState] = useState({ type: "p", b: false, i: false, u: false });

  useEffect(() => {
    if (editor.current) editor.current.innerHTML = blocksToHtml(initialBlocks);
    // Only on mount: the parent remounts this editor (key) for each document and language.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const refresh = useCallback(() => {
    const root = editor.current;
    const sel = window.getSelection();
    if (!root || !sel?.anchorNode || !root.contains(sel.anchorNode)) return;
    let node = sel.anchorNode.nodeType === Node.ELEMENT_NODE ? sel.anchorNode : sel.anchorNode.parentElement;
    while (node && node !== root && !BLOCK_TAGS.has(node.tagName.toLowerCase())) node = node.parentElement;
    setState({
      type: node && node !== root ? node.tagName.toLowerCase() : "p",
      b: document.queryCommandState("bold"),
      i: document.queryCommandState("italic"),
      u: document.queryCommandState("underline"),
    });
  }, []);

  useEffect(() => {
    document.addEventListener("selectionchange", refresh);
    return () => document.removeEventListener("selectionchange", refresh);
  }, [refresh]);

  const changed = () => onChange(htmlToBlocks(editor.current));

  const command = (name, value) => {
    editor.current.focus();
    document.execCommand("styleWithCSS", false, false);
    document.execCommand(name, false, value);
    changed();
    refresh();
  };

  return (
    <div className="rich-editor">
      <div className="rich-toolbar" role="toolbar" aria-label={`${label} formatting`}>
        <select className="admin-select" aria-label="Block type" value={state.type} onChange={(e) => command("formatBlock", `<${e.target.value}>`)}>
          {BLOCK_TYPES.map(([value, name]) => (
            <option key={value} value={value}>
              {name}
            </option>
          ))}
        </select>
        {[
          ["bold", "b", Bold, "Bold (Ctrl+B)"],
          ["italic", "i", Italic, "Italic (Ctrl+I)"],
          ["underline", "u", Underline, "Underline (Ctrl+U)"],
        ].map(([name, key, Icon, title]) => (
          <Button
            key={name}
            type="button"
            variant={state[key] ? "default" : "ghost"}
            size="icon"
            aria-label={title}
            title={title}
            aria-pressed={state[key]}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => command(name)}
          >
            <Icon size={16} />
          </Button>
        ))}
      </div>
      <div
        ref={editor}
        className="rich-editor-area prose"
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-label={label}
        lang={lang}
        spellCheck
        onFocus={() => document.execCommand("defaultParagraphSeparator", false, "p")}
        onInput={changed}
        onKeyUp={refresh}
        onMouseUp={refresh}
        onPaste={(e) => {
          e.preventDefault();
          document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
        }}
      />
    </div>
  );
}

/**
 * The privacy policy and terms of use in three languages (main administrator). Changes are kept
 * per page and language until saved; each language is saved separately on the server.
 */
export function LegalSettings() {
  const [docs, setDocs] = useState(null);
  const [drafts, setDrafts] = useState({});
  const [doc, setDoc] = useState("privacy");
  const [lang, setLang] = useState("en");
  const save = useSaver();

  useEffect(() => {
    Promise.all(Object.keys(DOCUMENTS).map((type) => api(`/admin/settings/legal/${type}`).then((d) => [type, d.document])))
      .then((entries) => setDocs(Object.fromEntries(entries)))
      .catch((e) => save.setError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const dirty = Object.entries(drafts).flatMap(([type, langs]) => Object.keys(langs).map((l) => [type, l]));

  useEffect(() => {
    if (!dirty.length) return undefined;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty.length]);

  if (!docs) return <Loading error={save.error} />;

  const saved = (type, l) => docs[type]?.[l];
  const blocksFor = (type, l) => drafts[type]?.[l] ?? saved(type, l)?.blocks ?? [];
  const isDirty = (type, l) => drafts[type]?.[l] !== undefined;

  const onChange = (blocks) => {
    save.setStatus("");
    setDrafts((d) => ({ ...d, [doc]: { ...d[doc], [lang]: blocks } }));
  };

  const submit = () =>
    save.run(async () => {
      for (const [type, l] of dirty) {
        const d = await api(`/admin/settings/legal/${type}/${l}`, { method: "PUT", body: JSON.stringify({ blocks: drafts[type][l] }) });
        setDocs((all) => ({ ...all, [type]: d.document }));
        setDrafts((all) => {
          const rest = { ...all[type] };
          delete rest[l];
          return { ...all, [type]: rest };
        });
      }
    }, "Saved. The pages are updated.");

  const current = saved(doc, lang);
  return (
    <section>
      <PageTitle label="SITE" title="Legal pages">
        <Button asChild variant="ghost">
          <a href={`/${lang}/${doc}`} target="_blank" rel="noreferrer">
            Open the page
          </a>
        </Button>
      </PageTitle>
      <p className="form-note">
        Write each language separately. A language left empty shows the English text; with no English either, visitors see the draft placeholder.
        Pasted text keeps its paragraphs but not its formatting.
      </p>

      <div className="lang-tabs legal-doc-tabs" role="tablist" aria-label="Page">
        {Object.entries(DOCUMENTS).map(([type, name]) => (
          <button key={type} type="button" role="tab" aria-selected={doc === type} className={doc === type ? "is-active" : ""} onClick={() => setDoc(type)}>
            {name}
            {LOCALES.some((l) => isDirty(type, l)) && <span className="unsaved-dot" aria-label="unsaved changes" />}
          </button>
        ))}
      </div>
      <div className="lang-tabs legal-lang-tabs" role="tablist" aria-label="Language">
        {LOCALES.map((l) => (
          <button key={l} type="button" role="tab" aria-selected={lang === l} className={lang === l ? "is-active" : ""} onClick={() => setLang(l)}>
            {LANGUAGE_NAMES[l]}
            {isDirty(doc, l) ? (
              <span className="unsaved-dot" aria-label="unsaved changes" />
            ) : (
              !saved(doc, l) && <span className="missing-dot" aria-label="missing" />
            )}
          </button>
        ))}
      </div>

      <RichTextEditor
        key={`${doc}-${lang}`}
        initialBlocks={blocksFor(doc, lang)}
        onChange={onChange}
        label={`${DOCUMENTS[doc]} (${LANGUAGE_NAMES[lang]})`}
        lang={lang}
      />
      <p className="form-note">
        {current?.updatedAt
          ? `Last saved ${new Date(current.updatedAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}.`
          : "Not saved yet."}
      </p>

      <div className="row-actions">
        <Button type="button" disabled={save.busy || !dirty.length} onClick={submit}>
          {save.busy ? "Saving…" : dirty.length ? `Save changes (${dirty.length})` : "No unsaved changes"}
        </Button>
      </div>
      <ErrorText>{save.error}</ErrorText>
      {save.status && <Notice>{save.status}</Notice>}
    </section>
  );
}
