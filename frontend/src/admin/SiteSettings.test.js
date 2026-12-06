import { blocksToHtml, htmlToBlocks } from "./SiteSettings";

// The legal-page editor stores what a browser's contentEditable produces as typed blocks. These
// cover the shapes browsers emit: tags or inline styles for marks, divs for new lines, trailing <br>s.

const dom = (html) => {
  const root = document.createElement("div");
  root.innerHTML = html;
  return root;
};

test("saved blocks survive a round trip through the editor", () => {
  const blocks = [
    { type: "h1", spans: [{ text: "Privacy" }] },
    { type: "p", spans: [{ text: "We keep " }, { text: "very little", b: true, u: true }, { text: " data." }] },
    { type: "h6", spans: [{ text: "Small print", i: true }] },
    { type: "p", spans: [{ text: "Line one\nLine two" }] },
  ];
  expect(htmlToBlocks(dom(blocksToHtml(blocks)))).toEqual(blocks);
});

test("text is escaped on the way into the editor", () => {
  const html = blocksToHtml([{ type: "p", spans: [{ text: "<img src=x onerror=alert(1)> & co" }] }]);
  const root = dom(html);
  expect(root.querySelector("img")).toBeNull();
  expect(htmlToBlocks(root)).toEqual([{ type: "p", spans: [{ text: "<img src=x onerror=alert(1)> & co" }] }]);
});

test("browser markup is reduced to block types and bold, italic, underline", () => {
  const root = dom(
    'Loose text<div>A <span style="font-weight: bold;">bold</span> and <em>italic</em>&nbsp;bit<br></div>' +
      '<h3><strong>Head</strong>ing</h3><p><br></p><blockquote><p>Quoted</p></blockquote><p><a href="https://x">link</a> <script>x</script></p>',
  );
  expect(htmlToBlocks(root)).toEqual([
    { type: "p", spans: [{ text: "Loose text" }] },
    { type: "p", spans: [{ text: "A " }, { text: "bold", b: true }, { text: " and " }, { text: "italic", i: true }, { text: " bit" }] },
    { type: "h3", spans: [{ text: "Head", b: true }, { text: "ing" }] },
    { type: "p", spans: [{ text: "Quoted" }] },
    { type: "p", spans: [{ text: "link " }] },
  ]);
});

test("an empty editor saves no blocks", () => {
  expect(htmlToBlocks(dom(blocksToHtml([])))).toEqual([]);
  expect(htmlToBlocks(dom("<p><br></p><div> </div>"))).toEqual([]);
});
