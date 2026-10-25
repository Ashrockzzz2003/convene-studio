const ALLOWED = new Set([
  "a",
  "b",
  "blockquote",
  "br",
  "code",
  "em",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "hr",
  "i",
  "li",
  "ol",
  "p",
  "pre",
  "span",
  "strong",
  "table",
  "tbody",
  "td",
  "th",
  "thead",
  "tr",
  "ul",
]);

const TAG = /<\/?([a-zA-Z][\w:-]*)\b([^>]*)>/g;

/** Safe HTML for A2UI text. The catalog inserts this with unsafeHTML. */
export async function renderA2uiMarkdown(value: string) {
  const source = stripDangerousBlocks(value);
  if (!new RegExp(TAG.source, TAG.flags).test(source)) return formatText(escapeHtml(source));
  let html = "";
  let last = 0;
  for (const match of source.matchAll(TAG)) {
    const index = match.index ?? 0;
    html += formatText(escapeHtml(source.slice(last, index)));
    html += sanitizeTag(match[1] ?? "", match[2] ?? "", match[0].startsWith("</"));
    last = index + match[0].length;
  }
  return html + formatText(escapeHtml(source.slice(last)));
}

function stripDangerousBlocks(value: string) {
  return value
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "");
}

function sanitizeTag(rawName: string, attrs: string, closing: boolean) {
  const name = rawName.toLowerCase();
  if (!ALLOWED.has(name)) return "";
  if (closing) return `</${name}>`;
  if (name === "br" || name === "hr") return `<${name}>`;
  if (name === "a") {
    const href = readAttr(attrs, "href");
    return href && isSafeHref(href) ? `<a href="${escapeAttr(href)}">` : "<a>";
  }
  return `<${name}>`;
}

function readAttr(attrs: string, name: string) {
  const match = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>]+))`, "i").exec(attrs);
  return match?.[1] ?? match?.[2] ?? match?.[3] ?? "";
}

function formatText(escaped: string) {
  return escaped
    .split(/(```[^\n`]*\n[\s\S]*?```|`[^`\n]+`)/g)
    .map((part, index) => {
      if (index % 2 === 0) return formatPlain(part);
      if (part.startsWith("```")) {
        const code = /^```[^\n`]*\n([\s\S]*?)```$/.exec(part)?.[1]?.replace(/\n$/, "") ?? "";
        return `<pre><code>${code}</code></pre>`;
      }
      return `<code>${part.slice(1, -1)}</code>`;
    })
    .join("");
}

function formatPlain(escaped: string) {
  return escaped
    .replace(/\[([^\]]+)\]\(((?:https?:\/\/|\/)[^)\s]+)\)/g, (match, label: string, href: string) =>
      isSafeHref(href) ? `<a href="${escapeAttr(href)}">${label}</a>` : match,
    )
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[\s])\*([^*\n]+)\*(?=[\s.,;:!?)]|$)/g, "$1<em>$2</em>")
    .replace(/\n/g, "<br>");
}

function escapeHtml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function escapeAttr(value: string) {
  return escapeHtml(value).replace(/"/g, "&quot;");
}

function isSafeHref(href: string) {
  if (href.startsWith("/") && !href.startsWith("//")) return true;
  try {
    const url = new URL(href);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}
