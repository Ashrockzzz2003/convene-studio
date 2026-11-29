import { ChevronDown, ChevronUp, X } from "lucide-react";
import type { QueuedPrompt } from "@/lib/agent/prompt-queue";

export function PromptQueue({
  items,
  onRemove,
  onMove,
}: {
  items: QueuedPrompt[];
  onRemove: (id: string) => void;
  onMove: (id: string, direction: -1 | 1) => void;
}) {
  if (items.length === 0) return null;
  return (
    <ol aria-label="Queued prompts" className="pointer-events-auto mb-2 flex w-full flex-col gap-1.5">
      {items.map((item, index) => {
        const label =
          item.text ||
          [
            item.images.length > 0 ? (item.images.length === 1 ? "1 image" : `${item.images.length} images`) : "",
            item.files.length === 1 ? item.files[0]?.name : item.files.length > 1 ? `${item.files.length} files` : "",
          ]
            .filter(Boolean)
            .join(", ") ||
          "Attachment";
        return (
          <li
            key={item.id}
            className="flex items-center gap-1 rounded-2xl border border-foreground/10 bg-background/92 py-1 pr-1 pl-3 text-sm shadow-md backdrop-blur-xl dark:border-white/15 dark:bg-[#191d24]/92"
          >
            <span className="w-5 shrink-0 text-xs text-muted-foreground tabular-nums">{index + 1}</span>
            <span className="min-w-0 flex-1 truncate">{label}</span>
            <button
              type="button"
              aria-label="Move earlier in the queue"
              disabled={index === 0}
              onClick={() => onMove(item.id, -1)}
              className="flex size-7 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
            >
              <ChevronUp className="size-4" />
            </button>
            <button
              type="button"
              aria-label="Move later in the queue"
              disabled={index === items.length - 1}
              onClick={() => onMove(item.id, 1)}
              className="flex size-7 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
            >
              <ChevronDown className="size-4" />
            </button>
            <button
              type="button"
              aria-label="Remove from queue"
              onClick={() => onRemove(item.id)}
              className="flex size-7 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="size-4" />
            </button>
          </li>
        );
      })}
    </ol>
  );
}
