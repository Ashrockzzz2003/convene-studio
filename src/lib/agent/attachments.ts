import { resolveAgentImageMime, readAgentImage, type AgentImage } from "@/lib/agent/images";

export type AgentTextFile = { name: string; mime_type: string; text: string };
export type AgentAttachmentBatch = { images: AgentImage[]; files: AgentTextFile[] };

export const AGENT_TEXT_EXTENSIONS = ["csv", "tsv", "txt", "json", "md"] as const;

export const MAX_AGENT_TEXT_BYTES = 1024 * 1024;

export const MAX_AGENT_TEXT_CHARS = 200_000;

export const MAX_AGENT_ATTACHMENTS = 4;

/** Staging cap in the elephant UI (API still sends goldfish slices of MAX_AGENT_ATTACHMENTS). */
export const MAX_STAGED_ATTACHMENTS = 80;

const textMime: Record<(typeof AGENT_TEXT_EXTENSIONS)[number], string> = {
  csv: "text/csv",
  tsv: "text/tab-separated-values",
  txt: "text/plain",
  json: "application/json",
  md: "text/markdown",
};

export function attachmentExtension(name: string) {
  const match = /\.([A-Za-z0-9]+)$/.exec(name.trim());
  return match?.[1]?.toLowerCase() ?? "";
}

export function attachmentKind(name: string, type: string): "image" | "text" | null {
  if (resolveAgentImageMime(name, type)) return "image";
  const extension = attachmentExtension(name);
  if ((AGENT_TEXT_EXTENSIONS as readonly string[]).includes(extension)) return "text";
  return null;
}

export function textMimeFor(name: string) {
  const extension = attachmentExtension(name);
  return textMime[extension as keyof typeof textMime] ?? "text/plain";
}

export function readAgentTextFile(file: File): Promise<AgentTextFile | { error: string }> {
  if (file.size > MAX_AGENT_TEXT_BYTES) {
    return Promise.resolve({ error: "That file is too large." });
  }
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.addEventListener("error", () => resolve({ error: "That file couldn't be read." }));
    reader.addEventListener("load", () => {
      const text = typeof reader.result === "string" ? reader.result.replace(/^\uFEFF/, "") : "";
      if (!text.trim()) {
        resolve({ error: "That file is empty." });
        return;
      }
      if (text.length > MAX_AGENT_TEXT_CHARS) {
        resolve({ error: "That file is too large." });
        return;
      }
      const name = file.name.trim().slice(0, 120) || "attachment.txt";
      resolve({ name, mime_type: textMimeFor(name), text });
    });
    reader.readAsText(file);
  });
}

/** Stage every picked file in the composer (elephant tray). Transport chunks on send. */
export async function stageAgentAttachments(list: File[]) {
  const images: AgentImage[] = [];
  const files: AgentTextFile[] = [];
  let rejected = 0;
  let firstError = "";

  for (const file of list) {
    // oxlint-disable-next-line no-await-in-loop
    const item = await readAgentAttachment(file);
    if ("error" in item) {
      rejected += 1;
      if (!firstError) firstError = item.error;
      continue;
    }
    if ("image" in item) images.push(item.image);
    else files.push(item.file);
  }

  const staged = images.length + files.length;
  if (staged > MAX_STAGED_ATTACHMENTS) {
    return {
      images: [],
      files: [],
      rejected: list.length,
      notice: `Attach up to ${MAX_STAGED_ATTACHMENTS} files at once.`,
      noticeTone: "error" as const,
    };
  }

  let notice = "";
  let noticeTone: "info" | "error" | null = null;
  if (rejected > 0 && staged > 0) {
    notice = `${rejectedNotice(rejected)}`;
    noticeTone = "error";
  } else if (staged === 0 && firstError) {
    notice = firstError;
    noticeTone = "error";
  } else if (staged === 0 && list.length > 0) {
    notice = "Attach an image, PDF, CSV, TSV, text, JSON, or Markdown file.";
    noticeTone = "error";
  }

  return { images, files, rejected, notice, noticeTone, staged };
}

export async function readAgentAttachment(
  file: File,
): Promise<{ image: AgentImage } | { file: AgentTextFile } | { error: string }> {
  const kind = attachmentKind(file.name, file.type);
  if (kind === "image") {
    const image = await readAgentImage(file);
    return "error" in image ? image : { image };
  }
  if (kind === "text") {
    const text = await readAgentTextFile(file);
    return "error" in text ? text : { file: text };
  }
  return {
    error: "Attach an image, PDF, CSV, TSV, text, JSON, or Markdown file.",
  };
}

function emptyBatch(): AgentAttachmentBatch {
  return { images: [], files: [] };
}

function batchCount(batch: AgentAttachmentBatch) {
  return batch.images.length + batch.files.length;
}

function pushAttachment(
  batch: AgentAttachmentBatch,
  item: { image: AgentImage } | { file: AgentTextFile },
): AgentAttachmentBatch {
  if ("image" in item) batch.images.push(item.image);
  else batch.files.push(item.file);
  return batch;
}

function queueNotice(queued: number) {
  return queued === 1 ? "1 more file will queue after send." : `${queued} more files will queue after send.`;
}

function rejectedNotice(rejected: number) {
  return rejected === 1 ? "1 file couldn't be attached." : `${rejected} files couldn't be attached.`;
}

export function attachmentBatchGuidance(index: number, total: number) {
  const intro = `Background attachment slice ${index} of ${total} in this thread (uploaded automatically by Studio; the user does nothing between slices).`;
  if (index < total) {
    return `${intro} Do not send any user-visible reply. Do not ask them to send more files, batches, or slices. Leave the message empty. Combine mentally with earlier slices; more slices follow without user action.`;
  }
  return `${intro} This is the final slice. Give one merged answer using every attachment from every slice. Never tell the user to upload or send more.`;
}

export function queueContinuedAttachmentTurns(
  enqueue: (text: string, images: AgentImage[], files: AgentTextFile[], guidance?: string) => void,
  text: string,
  firstImages: AgentImage[],
  firstFiles: AgentTextFile[],
  rest: AgentAttachmentBatch[],
) {
  const total = 1 + rest.length;
  enqueue(
    text,
    firstImages,
    firstFiles,
    total > 1 ? attachmentBatchGuidance(1, total) : undefined,
  );
  rest.forEach((batch, index) => {
    enqueue(text, batch.images, batch.files, attachmentBatchGuidance(index + 2, total));
  });
}

export const TRANSPORT_TICKET_IMPORT_PROMPT =
  "Import these travel tickets into transport requests. Extract pickup/drop, times, and locations for each registered traveller. Group them as Ready, Needs confirmation, and Skip, then propose creates only for the rows I confirm.";

/** Read valid attachments, keep the current turn within `room`, and queue the rest in full-turn batches. */
export async function collectAgentAttachments(list: File[], room: number) {
  const current = emptyBatch();
  const queued: AgentAttachmentBatch[] = [];
  let batch = room > 0 ? emptyBatch() : null;
  let rejected = 0;
  let firstError = "";

  for (const file of list) {
    // Sequential so a rejected file does not consume a slot for a later good one.
    // oxlint-disable-next-line no-await-in-loop
    const item = await readAgentAttachment(file);
    if ("error" in item) {
      rejected += 1;
      if (!firstError) firstError = item.error;
      continue;
    }

    if (room > 0 && batch && batchCount(current) < room) {
      pushAttachment(current, item);
      continue;
    }

    if (!batch || batchCount(batch) >= MAX_AGENT_ATTACHMENTS) {
      if (batch && batchCount(batch) > 0) queued.push(batch);
      batch = emptyBatch();
    }
    pushAttachment(batch, item);
  }

  if (batch && batch !== current && batchCount(batch) > 0) queued.push(batch);

  const queuedCount = queued.reduce((sum, item) => sum + batchCount(item), 0);
  const accepted = batchCount(current) + queuedCount;
  let notice = "";
  let noticeTone: "info" | "error" | null = null;
  if (queuedCount > 0) {
    notice = queueNotice(queuedCount);
    noticeTone = "info";
  }
  if (rejected > 0 && accepted > 0) notice = `${rejectedNotice(rejected)} ${notice}`.trim();
  else if (accepted === 0 && firstError) notice = firstError;
  else if (accepted === 0 && list.length > 0) notice = "Attach an image, CSV, TSV, text, JSON, or Markdown file.";
  if (!noticeTone && notice) noticeTone = "error";

  return { images: current.images, files: current.files, queued, notice, noticeTone, queuedCount };
}

export function pendingQueuedAttachmentCount(batches: AgentAttachmentBatch[]) {
  return batches.reduce((sum, batch) => sum + batchCount(batch), 0);
}
