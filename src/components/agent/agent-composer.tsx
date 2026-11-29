import { cn } from "cn";
import { FileText, FileType, Paperclip, Send, Square, X } from "lucide-react";
import { type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Textarea } from "@/components/ui/textarea";
import { fileKey } from "@/lib/agent/history";
import type { AgentTextFile } from "@/lib/agent/attachments";
import type { AgentImage } from "@/lib/agent/images";
import { agentVisualDataUrl, isAgentPdfMime, isTicketPdfAttachment } from "@/lib/agent/images";

export function AgentComposer({
  draft,
  onDraftChange,
  images,
  files,
  onRemoveImage,
  onRemoveFile,
  onAttachFiles,
  notice,
  noticeTone = "error",
  queuedAfterSend,
  busy,
  disabled,
  placeholder = "Ask Convene",
  onSubmit,
  onStop,
  queueWhileBusy,
  inputRef,
  onFocus,
  onBlur,
  topSlot,
  leadingSlot,
  shortcutHint,
  variant = "full",
  className,
}: {
  draft: string;
  onDraftChange: (value: string) => void;
  images: AgentImage[];
  files: AgentTextFile[];
  onRemoveImage: (key: string) => void;
  onRemoveFile?: (key: string) => void;
  onAttachFiles: (files: FileList | File[] | null) => void;
  notice?: string;
  noticeTone?: "info" | "error";
  /** Extra attachments waiting in follow-up sends (not shown as thumbnails). */
  queuedAfterSend?: number;
  busy: boolean;
  disabled?: boolean;
  placeholder?: string;
  onSubmit: () => void;
  onStop: () => void;
  /** While a reply is running, typing stays open and submit adds to a queue. */
  queueWhileBusy?: boolean;
  inputRef?: RefObject<HTMLTextAreaElement | null>;
  onFocus?: () => void;
  onBlur?: () => void;
  topSlot?: ReactNode;
  leadingSlot?: ReactNode;
  shortcutHint?: string;
  variant?: "full" | "dock";
  className?: string;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const attachRef = useRef(onAttachFiles);
  const [dragging, setDragging] = useState(false);
  const canSend = Boolean(draft.trim() || images.length > 0 || files.length > 0);
  const locked = busy || Boolean(disabled);
  const inputLocked = queueWhileBusy ? Boolean(disabled) : locked;
  const showStop = busy;
  const showSend = !busy || Boolean(queueWhileBusy && canSend);
  const dock = variant === "dock";
  const control = dock ? "icon-lg" : "icon";

  useEffect(() => {
    attachRef.current = onAttachFiles;
  }, [onAttachFiles]);

  useEffect(() => {
    const node = formRef.current;
    if (!node) return;

    function hasFiles(event: DragEvent) {
      return [...(event.dataTransfer?.types ?? [])].includes("Files");
    }

    function onDragEnter(event: DragEvent) {
      event.preventDefault();
      if (inputLocked || !hasFiles(event)) return;
      setDragging(true);
    }

    function onDragOver(event: DragEvent) {
      event.preventDefault();
      if (inputLocked || !event.dataTransfer) return;
      event.dataTransfer.dropEffect = "copy";
    }

    function onDragLeave(event: DragEvent) {
      const root = formRef.current;
      if (!root || root.contains(event.relatedTarget as Node | null)) return;
      setDragging(false);
    }

    function onDrop(event: DragEvent) {
      event.preventDefault();
      setDragging(false);
      if (inputLocked) return;
      const dropped = event.dataTransfer?.files;
      if (dropped && dropped.length > 0) attachRef.current(dropped);
    }

    node.addEventListener("dragenter", onDragEnter);
    node.addEventListener("dragover", onDragOver);
    node.addEventListener("dragleave", onDragLeave);
    node.addEventListener("drop", onDrop);
    return () => {
      node.removeEventListener("dragenter", onDragEnter);
      node.removeEventListener("dragover", onDragOver);
      node.removeEventListener("dragleave", onDragLeave);
      node.removeEventListener("drop", onDrop);
    };
  }, [inputLocked]);

  return (
    <form
      ref={formRef}
      className={cn("w-full", className)}
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      {notice || (queuedAfterSend ?? 0) > 0 ? (
        <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 px-2 text-xs">
          {notice ? (
            <p className={noticeTone === "info" ? "text-muted-foreground" : "text-destructive"}>{notice}</p>
          ) : null}
          {(queuedAfterSend ?? 0) > 0 && !notice?.includes("will queue") ? (
            <p className="text-muted-foreground">
              {queuedAfterSend === 1
                ? "1 more file will send right after this message (4 per turn)."
                : `${queuedAfterSend} more files will send in follow-up turns (4 per turn).`}
            </p>
          ) : null}
        </div>
      ) : null}
      <div
        className={cn(
          "relative border backdrop-blur-2xl transition-[border-color,box-shadow,background-color] duration-micro ease-smooth",
          dock ? "rounded-[30px] p-3" : "rounded-[28px] p-1.5",
          dragging && "ring-2 ring-primary/35 ring-offset-0",
          variant === "dock"
            ? "border-foreground/12 bg-background/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.65),0_12px_36px_rgba(0,0,0,0.16)] focus-within:border-primary/40 dark:border-white/15 dark:bg-[#191d24]/88 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_16px_44px_rgba(0,0,0,0.52)]"
            : "border-white/40 bg-white/55 shadow-[inset_0_1px_0_rgba(255,255,255,0.7),0_12px_32px_rgba(0,0,0,0.12)] dark:border-white/15 dark:bg-white/8 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_12px_32px_rgba(0,0,0,0.35)]",
        )}
      >
        {topSlot ? (
          <div className={cn("flex flex-wrap items-center", dock ? "mb-3 gap-2" : "mb-1.5 gap-1.5 px-2.5")}>
            {topSlot}
          </div>
        ) : null}
        {images.length > 0 || files.length > 0 ? (
          <div
            className={cn(
              "flex max-h-36 flex-wrap gap-2 overflow-y-auto overscroll-contain",
              dock ? "mb-3" : "px-2 pt-1.5 pb-1",
            )}
          >
            {images.map((image) => {
              const key = fileKey(image);
              const pdf = isTicketPdfAttachment(image);
              const pdfBytesOnly = isAgentPdfMime(image.mime_type);
              return (
                <button
                  key={key}
                  type="button"
                  className="group/thumb relative"
                  onClick={() => onRemoveImage(key)}
                  aria-label={pdf ? "Remove PDF" : "Remove image"}
                >
                  {pdf && pdfBytesOnly ? (
                    <span className="flex h-14 max-w-36 items-center gap-2 rounded-xl border border-foreground/10 bg-background/80 px-2.5">
                      <FileType className="size-4 shrink-0 text-muted-foreground" />
                      <span className="min-w-0 truncate text-xs">{image.name ?? "ticket.pdf"}</span>
                    </span>
                  ) : (
                    <img
                      src={agentVisualDataUrl(image)}
                      alt=""
                      className="h-14 rounded-xl border border-foreground/10 object-cover"
                    />
                  )}
                  <span className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full bg-foreground text-background opacity-0 shadow-sm transition-opacity group-hover/thumb:opacity-100 group-focus-visible/thumb:opacity-100">
                    <X className="size-3" />
                  </span>
                </button>
              );
            })}
            {files.map((file) => {
              const key = `${file.name}:${file.text.length}`;
              return (
                <button
                  key={key}
                  type="button"
                  className="group/file inline-flex h-14 max-w-48 items-center gap-2 rounded-xl border border-foreground/10 bg-background/80 px-2.5 text-left"
                  onClick={() => onRemoveFile?.(key)}
                  aria-label={`Remove ${file.name}`}
                >
                  <FileText className="size-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 truncate text-xs">{file.name}</span>
                </button>
              );
            })}
          </div>
        ) : null}
        <div className={cn("flex items-center", dock ? "gap-1.5" : "gap-1")}>
          {leadingSlot}
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/jpg,image/webp,image/gif,application/pdf,.png,.jpg,.jpeg,.webp,.gif,.pdf,.csv,.tsv,.txt,.json,.md,text/csv,text/plain,application/json,text/markdown"
            multiple
            className="sr-only"
            onChange={(event) => {
              onAttachFiles(event.currentTarget.files);
              event.currentTarget.value = "";
            }}
          />
          <Button
            type="button"
            variant="ghost"
            size={control}
            className="shrink-0 rounded-full text-muted-foreground hover:text-foreground [&_svg]:block"
            aria-label="Attach files"
            disabled={inputLocked}
            onClick={() => fileRef.current?.click()}
          >
            <Paperclip />
          </Button>
          <Textarea
            ref={inputRef}
            value={draft}
            onChange={(event) => onDraftChange(event.target.value)}
            onFocus={onFocus}
            onBlur={onBlur}
            onPaste={(event) => {
              const items = [...(event.clipboardData?.items ?? [])];
              const pasted = items
                .filter((item) => item.kind === "file")
                .map((item) => item.getAsFile())
                .filter((file): file is File => file !== null);
              if (pasted.length > 0) {
                event.preventDefault();
                onAttachFiles(pasted);
              }
            }}
            placeholder={placeholder}
            disabled={inputLocked}
            rows={1}
            className={cn(
              "max-h-32 flex-1 resize-none border-0 bg-transparent leading-5 shadow-none focus-visible:border-transparent focus-visible:ring-0 dark:bg-transparent",
              dock ? "min-h-9 px-1.5 py-2" : "min-h-8 px-1 py-1.5",
            )}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                onSubmit();
              }
            }}
          />
          {shortcutHint && !canSend && !busy ? (
            <Kbd className="mr-1 hidden shrink-0 sm:inline-flex">{shortcutHint}</Kbd>
          ) : null}
          {showStop ? (
            <Button
              type="button"
              size={control}
              className="shrink-0 rounded-full [&_svg]:block"
              aria-label="Stop"
              onClick={onStop}
            >
              <Square className="fill-current" />
            </Button>
          ) : null}
          {showSend ? (
            <Button
              type="submit"
              size={control}
              className={cn(
                "shrink-0 rounded-full transition-colors disabled:opacity-100 [&_svg]:block",
                canSend
                  ? "bg-primary text-primary-foreground hover:bg-primary/90"
                  : "bg-foreground/10 text-foreground/35 hover:bg-foreground/10",
              )}
              aria-label={busy ? "Add to queue" : "Send"}
              disabled={!canSend}
            >
              <Send />
            </Button>
          ) : null}
        </div>
      </div>
    </form>
  );
}
