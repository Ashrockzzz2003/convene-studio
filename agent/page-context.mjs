const MAX_URL = 300;
const MAX_PATH = 200;
const MAX_TITLE = 120;
const MAX_HEADING = 140;
const MAX_SEARCH = 120;
const MAX_CONTROLS = 8;
const MAX_CONTROL_LEN = 60;
const MAX_VISIBLE = 2600;

/** Validates and trims client-sent page_context so it stays bounded and safe to inject. */
export function parsePageContext(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const url = clean(raw.url, MAX_URL);
  const pathname = clean(raw.pathname, MAX_PATH);
  if (!url && !pathname) return null;
  if (url && !url.startsWith("/")) return null;
  if (pathname && !pathname.startsWith("/")) return null;

  const title = clean(raw.title, MAX_TITLE);
  const heading = clean(raw.heading, MAX_HEADING);
  const searchQuery = clean(raw.search_query, MAX_SEARCH);
  const visibleText = cleanMultiline(raw.visible_text, MAX_VISIBLE);

  const activeControls = Array.isArray(raw.active_controls)
    ? raw.active_controls
        .map((item) => clean(item, MAX_CONTROL_LEN))
        .filter(Boolean)
        .slice(0, MAX_CONTROLS)
    : [];

  return {
    url: url || pathname,
    pathname: pathname || url.split("?")[0] || "/",
    title,
    heading,
    activeControls,
    searchQuery,
    visibleText,
  };
}

/** Formats page context as a concise prompt block for the agent (never stored as user transcript). */
export function formatPageContext(ctx) {
  if (!ctx) return "";
  const lines = ["Current screen context (what the user is looking at right now in Convene):"];
  const label = ctx.heading || ctx.title || ctx.pathname;
  lines.push(`Page: ${label} (${ctx.url})`);
  if (ctx.title && ctx.heading && ctx.title !== ctx.heading) {
    lines.push(`Document title: ${ctx.title}`);
  }
  if (ctx.activeControls.length > 0) {
    lines.push(`Active tabs/filters: ${ctx.activeControls.join(", ")}`);
  }
  if (ctx.searchQuery) {
    lines.push(`Search box value: "${ctx.searchQuery}"`);
  }
  if (ctx.visibleText) {
    lines.push("Visible on screen:");
    lines.push(ctx.visibleText);
  }
  lines.push(
    'Use this screen context only when the question refers to what is on screen (like "this", "here", "this page", or "this list") or clearly builds on it. If the user asks about a different desk, record, person, or topic, ignore the current screen context and answer normally using the relevant convene MCP tools. Even when using screen context, still verify figures and details with convene MCP tools before stating facts or taking actions.',
  );
  return lines.join("\n");
}

function clean(value, max) {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

function cleanMultiline(value, max) {
  if (typeof value !== "string") return "";
  return value
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter(Boolean)
    .join("\n")
    .slice(0, max);
}
