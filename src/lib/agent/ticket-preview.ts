import type { AgentImage } from "@/lib/agent/images";
import type { LiveTurn } from "@/lib/agent/live-runs";

const TICKET_ATTACHMENT = /Ticket (?:image|file):\s*([^\s]+)/i;
const TICKET_ID = /Ticket id:\s*([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i;

function notesFromBody(body: unknown): unknown {
  if (!body || typeof body !== "object") return null;
  return (body as Record<string, unknown>).notes;
}

export function ticketImageNameFromNotes(notes: unknown): string | null {
  return ticketAttachmentNameFromNotes(notes);
}

export function ticketAttachmentNameFromNotes(notes: unknown): string | null {
  if (typeof notes !== "string" || !notes.trim()) return null;
  return TICKET_ATTACHMENT.exec(notes)?.[1]?.trim() ?? null;
}

export function ticketIdFromNotes(notes: unknown): string | null {
  if (typeof notes !== "string" || !notes.trim()) return null;
  return TICKET_ID.exec(notes)?.[1]?.trim() ?? null;
}

export function ticketImageNameFromTransportBody(body: unknown): string | null {
  return ticketImageNameFromNotes(notesFromBody(body));
}

export function ticketIdFromTransportBody(body: unknown): string | null {
  return ticketIdFromNotes(notesFromBody(body));
}

export function indexTicketImagesFromTurns(turns: LiveTurn[]): Map<string, AgentImage> {
  const index = new Map<string, AgentImage>();
  for (const turn of turns) {
    if (turn.role !== "user") continue;
    for (const image of turn.images) {
      const name = image.name?.trim();
      if (!name) continue;
      index.set(name.toLowerCase(), image);
    }
  }
  return index;
}

export function resolveTicketImage(filename: string, index: ReadonlyMap<string, AgentImage>): AgentImage | null {
  const needle = filename.trim().toLowerCase();
  if (!needle) return null;
  const direct = index.get(needle);
  if (direct) return direct;
  for (const [name, image] of index) {
    if (name === needle || name.endsWith(`/${needle}`) || needle.endsWith(name)) return image;
  }
  return null;
}
