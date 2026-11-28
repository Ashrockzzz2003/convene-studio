export type PageContext = {
  url: string;
  pathname: string;
  title: string;
  heading?: string;
  active_controls?: string[];
  search_query?: string;
  visible_text?: string;
};

const MAX_VISIBLE_CHARS = 2400;
const MAX_CONTROL_ITEMS = 8;

/** Captures the current route and a concise, sanitized snapshot of what is visible inside <main>. */
export function capturePageContext(
  location: { pathname: string; href: string },
  doc: Document | undefined = typeof document !== "undefined" ? document : undefined,
  win: { innerHeight: number } | undefined = typeof window !== "undefined" ? window : undefined,
): PageContext {
  const pathname = location.pathname || "/";
  const url = normalizeUrl(location.href || pathname);
  const title = cleanDocumentTitle(doc?.title ?? "");
  const main = doc?.getElementById("main");

  if (!main) {
    return { url, pathname, title };
  }

  const heading = cleanText(main.querySelector("h1")?.textContent || "").slice(0, 140) || undefined;
  const active_controls = readActiveControls(main);
  const search_query = readSearchQuery(main);
  const visible_text = extractVisibleText(main, win?.innerHeight ?? 0);

  return {
    url,
    pathname,
    title,
    ...(heading ? { heading } : {}),
    ...(active_controls.length > 0 ? { active_controls } : {}),
    ...(search_query ? { search_query } : {}),
    ...(visible_text ? { visible_text } : {}),
  };
}

/** Short label shown in the global prompt bar badge, e.g. "Finance" or "Coffee station restock". */
export function pageContextLabel(pathname: string, docTitle: string): string {
  const cleaned = cleanDocumentTitle(docTitle);
  if (cleaned && cleaned.toLowerCase() !== "convene") return cleaned;
  const segment = pathname.split("/").find(Boolean) ?? "";
  if (!segment) return "Home";
  return segment.charAt(0).toUpperCase() + segment.slice(1);
}

function normalizeUrl(href: string): string {
  if (href.startsWith("/")) return href.slice(0, 300);
  try {
    const parsed = new URL(href);
    return `${parsed.pathname}${parsed.search}`.slice(0, 300);
  } catch {
    return "/";
  }
}

function cleanDocumentTitle(title: string): string {
  return cleanText(title.replace(/\s*·\s*Convene\s*$/i, "")).slice(0, 120);
}

function readActiveControls(root: Element): string[] {
  const labels: string[] = [];
  const seen = new Set<string>();
  const nodes = root.querySelectorAll(
    '[role="tab"][aria-selected="true"], button[aria-pressed="true"]',
  );
  for (const node of nodes) {
    if (isHiddenNode(node)) continue;
    const text = cleanText(node.textContent || "").slice(0, 60);
    if (!text || seen.has(text)) continue;
    seen.add(text);
    labels.push(text);
    if (labels.length >= MAX_CONTROL_ITEMS) break;
  }
  return labels;
}

function readSearchQuery(root: Element): string | undefined {
  const inputs = root.querySelectorAll<HTMLInputElement>(
    'input[type="search"], input[aria-label^="Search" i], input[placeholder^="Search" i]',
  );
  for (const input of inputs) {
    if (input.type === "password" || isHiddenNode(input)) continue;
    const val = cleanText(input.value || "").slice(0, 120);
    if (val) return val;
  }
  return undefined;
}

function extractVisibleText(main: Element, viewportH: number): string {
  const blocks = collectTextLines(main, viewportH);
  if (blocks.length === 0) return "";
  return trimVisibleLines(blocks);
}

export function trimVisibleLines(blocks: string[], maxChars = MAX_VISIBLE_CHARS): string {
  const joined = blocks.join("\n").trim();
  if (joined.length <= maxChars) return joined;
  return `${joined.slice(0, maxChars - 1).trimEnd()}…`;
}

function collectTextLines(root: Element, viewportH: number): string[] {
  const lines: string[] = [];
  const seen = new Set<string>();
  let totalChars = 0;

  const doc = root.ownerDocument;
  const SHOW_ELEMENT = 1;
  const SHOW_TEXT = 4;

  // Prefer elements currently intersecting the viewport when layout rects exist.
  const hasLayout = viewportH > 0 && typeof root.getBoundingClientRect === "function" && root.getBoundingClientRect().height > 0;

  const walker = doc.createTreeWalker(root, SHOW_ELEMENT | SHOW_TEXT, {
    acceptNode(node) {
      if (node.nodeType === 1) {
        const el = node as Element;
        if (shouldSkipElement(el)) return 2; // FILTER_REJECT (skip subtree)
        return 3; // FILTER_SKIP (descend into children)
      }
      return 1; // FILTER_ACCEPT
    },
  });

  let currentBlock: Element | null = null;
  let buffer: string[] = [];

  const flush = () => {
    if (buffer.length === 0) return;
    const line = cleanText(buffer.join(" "));
    buffer = [];
    if (!line) return;
    // Skip duplicate consecutive lines (e.g., sr-only mirrors or repeated icons).
    if (lines.at(-1) === line) return;
    if (seen.has(line) && line.length < 30 && /^(Loading|Refresh|Clear|Close)$/i.test(line)) return;
    seen.add(line);
    lines.push(line);
    totalChars += line.length + 1;
  };

  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (totalChars >= MAX_VISIBLE_CHARS + 200) break;
    const text = cleanText(node.textContent || "");
    if (!text) continue;
    const parent = node.parentElement;
    if (!parent) continue;
    if (hasLayout && !isInViewport(parent, viewportH)) continue;

    const block = closestBlock(parent, root);
    if (block !== currentBlock) {
      flush();
      currentBlock = block;
    }
    buffer.push(text);
  }
  flush();

  // If viewport filtering yielded nothing (e.g. scrolled past content), fall back to top of <main>.
  if (lines.length === 0 && hasLayout) {
    return collectTextLines(root, 0);
  }

  return lines;
}

const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "SVG", "CANVAS", "IFRAME", "TEMPLATE", "TEXTAREA", "INPUT", "SELECT"]);
const BLOCK_TAGS = new Set([
  "H1", "H2", "H3", "H4", "H5", "H6",
  "P", "LI", "TR", "TD", "TH",
  "SECTION", "ARTICLE", "HEADER", "FOOTER", "NAV", "DIV", "BUTTON", "A", "DT", "DD",
]);

function shouldSkipElement(el: Element): boolean {
  if (SKIP_TAGS.has(el.tagName)) return true;
  if (isHiddenNode(el)) return true;
  if (el.hasAttribute("data-sticky-actions")) return true;
  return false;
}

function isHiddenNode(el: Element): boolean {
  if (el.getAttribute("aria-hidden") === "true") return true;
  if (el.hasAttribute("hidden") || el.hasAttribute("inert")) return true;
  const cls = typeof el.className === "string" ? el.className : "";
  if (/\b(sr-only|hidden)\b/.test(cls)) return true;
  return false;
}

function isInViewport(el: Element, viewportH: number): boolean {
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return false;
  // Include a slight buffer above/below the fold so partially visible cards/headers still register.
  return rect.bottom >= -120 && rect.top <= viewportH + 200;
}

function closestBlock(el: Element, stopAt: Element): Element {
  let curr: Element | null = el;
  while (curr && curr !== stopAt) {
    if (BLOCK_TAGS.has(curr.tagName)) return curr;
    curr = curr.parentElement;
  }
  return stopAt;
}

function cleanText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}
