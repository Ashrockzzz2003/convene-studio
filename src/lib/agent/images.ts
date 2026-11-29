import { rasterizePdfFirstPage } from "@/lib/agent/pdf-raster";

export const AGENT_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"] as const;

export const AGENT_PDF_MIME = "application/pdf" as const;

export const MAX_AGENT_IMAGE_BYTES = 4 * 1024 * 1024;

export type AgentImage = {
  data: string;
  mime_type: string;
  name?: string;
  /** Set when a PDF was rasterized to PNG for the vision API; UI still treats the name as a PDF ticket. */
  source_format?: "pdf";
};

const allowed = new Set<string>(AGENT_IMAGE_TYPES);

const IMAGE_EXTENSIONS: Record<string, AgentVisualMime> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  pdf: AGENT_PDF_MIME,
};

const MIME_ALIASES: Record<string, (typeof AGENT_IMAGE_TYPES)[number]> = {
  "image/jpg": "image/jpeg",
  "image/pjpeg": "image/jpeg",
};

function baseMime(type: string) {
  const raw = type.split(";")[0]?.trim().toLowerCase() ?? "";
  return MIME_ALIASES[raw] ?? raw;
}

export function isAgentPdfMime(mime: string) {
  return baseMime(mime) === AGENT_PDF_MIME;
}

export function isTicketPdfAttachment(image: Pick<AgentImage, "mime_type" | "source_format">) {
  return image.source_format === "pdf" || isAgentPdfMime(image.mime_type);
}

export function isAgentVisualMime(mime: string) {
  const base = baseMime(mime);
  return allowed.has(base) || base === AGENT_PDF_MIME;
}

export type AgentVisualMime = (typeof AGENT_IMAGE_TYPES)[number] | typeof AGENT_PDF_MIME;

/** Resolve a browser MIME (or empty type + filename) to a supported image or PDF MIME. */
export function resolveAgentImageMime(name: string, type: string): AgentVisualMime | null {
  const aliased = baseMime(type);
  if (allowed.has(aliased)) return aliased as (typeof AGENT_IMAGE_TYPES)[number];
  if (aliased === AGENT_PDF_MIME) return AGENT_PDF_MIME;
  const match = /\.([A-Za-z0-9]+)$/.exec(name.trim());
  const extension = match?.[1]?.toLowerCase() ?? "";
  return IMAGE_EXTENSIONS[extension] ?? null;
}

export function sanitizeAttachmentBase64(data: string) {
  return data.replace(/\s/g, "");
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("error", () => reject(new Error("read")));
    reader.addEventListener("load", () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      if (!result.includes(",")) {
        reject(new Error("read"));
        return;
      }
      resolve(result);
    });
    reader.readAsDataURL(file);
  });
}

export async function readAgentImage(file: File): Promise<AgentImage | { error: string }> {
  const mime = resolveAgentImageMime(file.name, file.type);
  if (!mime) return { error: "Only images and PDFs can be attached." };
  if (file.size > MAX_AGENT_IMAGE_BYTES) return { error: "That file is too large." };

  const name = file.name.trim().slice(0, 120) || "attachment";

  try {
    if (mime === AGENT_PDF_MIME) {
      const data = await rasterizePdfFirstPage(file);
      return {
        data: sanitizeAttachmentBase64(data),
        mime_type: "image/png",
        name,
        source_format: "pdf",
      };
    }

    const dataUrl = await readFileAsDataUrl(file);
    const data = sanitizeAttachmentBase64(dataUrl.slice(dataUrl.indexOf(",") + 1));
    if (!data) return { error: "That file couldn't be read." };
    return { data, mime_type: mime, name };
  } catch {
    return { error: mime === AGENT_PDF_MIME ? "That PDF couldn't be read." : "That file couldn't be read." };
  }
}

export function agentVisualDataUrl(image: AgentImage) {
  return `data:${image.mime_type};base64,${image.data}`;
}