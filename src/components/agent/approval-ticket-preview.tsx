import type { AgentImage } from "@/lib/agent/images";
import { agentVisualDataUrl, isAgentPdfMime, isTicketPdfAttachment } from "@/lib/agent/images";
import { ticketAttachmentNameFromNotes, ticketIdFromNotes } from "@/lib/agent/ticket-preview";
import { useAgentUpload } from "@/lib/ai-actions/queries";
import { cn } from "cn";
import { FileType } from "lucide-react";

export function ApprovalTicketPreview({
  image,
  src,
  contentType,
  filename,
  compact,
  className,
}: {
  image?: AgentImage | null;
  src?: string | null;
  contentType?: string | null;
  filename: string;
  compact?: boolean;
  className?: string;
}) {
  if (!filename && !src) return null;
  const href = image ? agentVisualDataUrl(image) : src || undefined;
  const pdf =
    contentType === "application/pdf" ||
    (Boolean(image) && isTicketPdfAttachment(image!) && isAgentPdfMime(image!.mime_type));
  return (
    <div
      className={cn(
        "flex flex-col gap-2",
        !compact && "sm:flex-row sm:items-start sm:gap-3",
        className,
      )}
    >
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          className={cn(
            "block shrink-0 overflow-hidden rounded-xl border border-foreground/12 bg-foreground/5",
            compact ? "max-w-full" : "w-full sm:w-40",
          )}
        >
          {pdf ? (
            <div
              className={cn(
                "flex w-full flex-col items-center justify-center gap-2 bg-muted/40 px-3 text-center text-muted-foreground",
                compact ? "min-h-28 py-4" : "aspect-[3/4] min-h-40 py-6 sm:min-h-52",
              )}
            >
              <FileType className="size-8 text-foreground/75" />
              <span className="font-mono text-[10px] text-foreground/80">{filename || "ticket.pdf"}</span>
              <span className="text-[11px]">Open PDF ticket</span>
            </div>
          ) : (
            <img
              src={href}
              alt={`Travel ticket ${filename}`}
              className={cn(
                "w-full object-cover object-top",
                compact ? "max-h-36" : "aspect-[3/4] max-h-52 sm:max-h-56",
              )}
            />
          )}
        </a>
      ) : (
        <div
          className={cn(
            "flex shrink-0 flex-col items-center justify-center rounded-xl border border-dashed border-foreground/15 bg-muted/40 px-3 py-4 text-center text-[11px] text-muted-foreground",
            compact ? "min-h-20 w-full" : "aspect-[3/4] w-full sm:w-40",
          )}
        >
          <span>Ticket not in this session</span>
          <span className="mt-1 font-mono text-[10px] opacity-80">{filename}</span>
        </div>
      )}
      {!compact ? (
        <p className="text-[11px] text-muted-foreground sm:pt-1">
          Ticket preview
          <span className="mt-0.5 block font-mono text-[10px] text-foreground/70">{filename}</span>
        </p>
      ) : null}
    </div>
  );
}

export function TicketNotesPreview({
  notes,
  image,
  compact,
  className,
}: {
  notes?: unknown;
  image?: AgentImage | null;
  compact?: boolean;
  className?: string;
}) {
  const filename = ticketAttachmentNameFromNotes(notes);
  const ticketId = ticketIdFromNotes(notes);
  const query = useAgentUpload(ticketId, { enabled: Boolean(ticketId) && !image });
  const name = filename || query.data?.original_name || "";
  if (!name && !ticketId) return null;
  return (
    <ApprovalTicketPreview
      image={image}
      src={query.data?.download_url}
      contentType={query.data?.content_type}
      filename={name}
      compact={compact}
      className={className}
    />
  );
}
