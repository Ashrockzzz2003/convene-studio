const IMAGE_MIME = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
};

const MAX_BYTES = 1_500_000;
const MAX_IMAGES = 4;

/** Image files the agent saved under artifacts/. Other files stay out of the chat. */
export function selectImageArtifacts(items) {
  if (!Array.isArray(items)) return [];
  const chosen = [];
  for (const item of items) {
    if (chosen.length >= MAX_IMAGES) break;
    const listed = listedArtifact(item);
    if (!listed) continue;
    const size = Number(item?.sizeBytes ?? 0);
    if (Number.isFinite(size) && size > MAX_BYTES) continue;
    const mime = mimeFor(listed.name);
    if (!mime) continue;
    chosen.push({ path: listed.path, absolute: listed.absolute, name: listed.name, mime });
  }
  return chosen;
}

/**
 * Drop a markdown image that points at a saved artifact. The picture renders on its own,
 * with that label as its description.
 */
export function captionImages(text, files) {
  const alts = new Map();
  const cleaned = String(text ?? "").replace(/!\[([^\]]*)\]\(([^)\n]+)\)/g, (whole, alt, href) => {
    const name = String(href).split("/").pop()?.split("?")[0] || "";
    const file = files.find((item) => item.name === name);
    if (!file) return whole;
    const label = String(alt || "").trim();
    if (label && !alts.has(file.name)) alts.set(file.name, label.slice(0, 200));
    return "";
  });
  return {
    text: cleaned.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n"),
    files: files.map((file) => ({
      mime_type: file.mime_type,
      data: file.data,
      alt: alts.get(file.name) || labelFromName(file.name),
    })),
  };
}

function listedArtifact(item) {
  if (!item || typeof item !== "object") return null;
  if (typeof item.path === "string") {
    const relative = relativeArtifact(item.path);
    if (!relative) return null;
    return { path: relative.path, absolute: "", name: relative.name };
  }
  if (typeof item.absolutePath === "string") {
    const relative = relativeArtifact(item.absolutePath);
    if (!relative) return null;
    return { path: relative.path, absolute: item.absolutePath, name: relative.name };
  }
  return null;
}

function relativeArtifact(raw) {
  const trimmed = raw.trim();
  let relative = "";
  if (trimmed.startsWith("artifacts/")) relative = trimmed;
  else if (!trimmed.includes("/") && mimeFor(trimmed)) relative = `artifacts/${trimmed}`;
  else {
    const marker = "/artifacts/";
    const index = trimmed.indexOf(marker);
    if (index === -1) return null;
    relative = `artifacts/${trimmed.slice(index + marker.length)}`;
  }
  if (relative.includes("..") || relative.includes("\\") || relative.includes("\0")) return null;
  const name = relative.split("/").pop() || "";
  if (!name || name.includes("/") || !mimeFor(name)) return null;
  return { path: relative, name };
}

function mimeFor(name) {
  const ext = name.split(".").pop()?.toLowerCase() || "";
  return IMAGE_MIME[ext] || "";
}

function labelFromName(name) {
  const stem = name.replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " ").trim();
  return stem || "Image";
}
