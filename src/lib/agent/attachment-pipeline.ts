import type { AgentAttachmentBatch } from "@/lib/agent/attachments";
import { MAX_AGENT_ATTACHMENTS, attachmentBatchGuidance } from "@/lib/agent/attachments";
import type { AgentTextFile } from "@/lib/agent/attachments";
import type { AgentImage } from "@/lib/agent/images";

/** Goldfish passes ingest a slice without the full chat; the elephant session owns the user request. */
export const ATTACHMENT_GOLDFISH_GUIDANCE =
  "This turn is an automatic background attachment slice only. The user already sent the full request once; Convene Studio uploads the remaining files without any action from them. Do not tell the user to send, upload, or wait for more batches or slices. Do not mention batch numbers in your reply. Do not restart the review from scratch, and do not propose writes until the final slice has arrived.";

export function splitAttachmentBatches(
  images: AgentImage[],
  files: AgentTextFile[],
  limit = MAX_AGENT_ATTACHMENTS,
): AgentAttachmentBatch[] {
  if (images.length === 0 && files.length === 0) return [];
  const batches: AgentAttachmentBatch[] = [];
  let batch: AgentAttachmentBatch = { images: [], files: [] };
  const pushIfNeeded = () => {
    if (batch.images.length > 0 || batch.files.length > 0) {
      batches.push(batch);
      batch = { images: [], files: [] };
    }
  };
  const room = () => batch.images.length + batch.files.length;

  for (const image of images) {
    if (room() >= limit) pushIfNeeded();
    batch.images.push(image);
  }
  for (const file of files) {
    if (room() >= limit) pushIfNeeded();
    batch.files.push(file);
  }
  pushIfNeeded();
  return batches;
}

export function ingestBatchGuidance(batchIndex: number, batchCount: number) {
  const batchHint = attachmentBatchGuidance(batchIndex, batchCount);
  return batchCount > 1 ? `${ATTACHMENT_GOLDFISH_GUIDANCE}\n\n${batchHint}` : batchHint;
}

const INGEST_STEP_PREFIX = "Reading batch ";

export function ingestStepTitle(batchIndex: number, batchCount: number, attachmentCount?: number) {
  if (batchCount <= 1) return "Thinking";
  const files =
    attachmentCount && attachmentCount > 0 ? ` · ${attachmentCount} ${attachmentCount === 1 ? "file" : "files"}` : "";
  return `${INGEST_STEP_PREFIX}${batchIndex}/${batchCount}${files}`;
}

export function ingestStepBody(batchIndex: number, batchCount: number, attachmentCount?: number) {
  if (batchCount <= 1) return "";
  const files =
    attachmentCount && attachmentCount > 0
      ? `${attachmentCount} ${attachmentCount === 1 ? "file" : "files"} in ${batchCount} batches (4 per batch).`
      : "";
  return files
    ? `Uploading batch ${batchIndex} of ${batchCount}. ${files}`
    : `Uploading batch ${batchIndex} of ${batchCount}.`;
}

export function isIngestStepTitle(title: string) {
  return title.startsWith(INGEST_STEP_PREFIX);
}