import { FileType } from "lucide-react";
import type { AgentImage } from "@/lib/agent/images";
import { agentVisualDataUrl, isAgentPdfMime, isTicketPdfAttachment } from "@/lib/agent/images";
import { cn } from "cn";

export function AgentVisualAttachment({
  image,
  className,
  imgClassName,
  label,
}: {
  image: AgentImage;
  className?: string;
  imgClassName?: string;
  label?: string;
}) {
  const href = agentVisualDataUrl(image);
  const title = label ?? image.name ?? "Attachment";

  if (isTicketPdfAttachment(image) && isAgentPdfMime(image.mime_type)) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        title={title}
        className={cn(
          "flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-lg border border-foreground/10 bg-muted/30 px-2 py-3 text-center text-[11px] text-muted-foreground hover:bg-muted/50",
          className,
        )}
      >
        <FileType className="size-5 shrink-0 text-foreground/70" />
        <span className="line-clamp-2 font-mono text-[10px] text-foreground/80">{image.name ?? "ticket.pdf"}</span>
        <span className="text-[10px]">Open PDF</span>
      </a>
    );
  }

  return (
    <img
      src={href}
      alt={title}
      className={cn("rounded-lg border border-foreground/10 object-cover", imgClassName, className)}
    />
  );
}