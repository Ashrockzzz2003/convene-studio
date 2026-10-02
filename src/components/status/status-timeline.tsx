import { Bot, Check, MessageSquare, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { SectionLabel, type Tone, toneText } from "@/components/desk/kit";
import {
  FormDialog,
  FormDialogBody,
  saveErrorMessage,
  useFormDialog,
} from "@/components/form-dialog";
import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { can } from "@/lib/access";
import type { User } from "@/lib/auth/types";
import { formatRelative } from "@/lib/format";
import {
  useCreateStatusUpdate,
  useDeleteStatusUpdate,
  useStatusUpdates,
} from "@/lib/status/queries";
import {
  categoryLabel,
  categoryTone,
  defaultCategoryForTarget,
} from "@/lib/status/sections";
import {
  STATUS_CATEGORIES,
  type StatusCategory,
  type StatusTargetType,
  type StatusUpdate,
  isManualSource,
  normalizeCategory,
} from "@/lib/status/types";
import { cn } from "cn";

export function StatusTimeline({
  user,
  orgId,
  targetType,
  targetId,
}: {
  user: User;
  orgId: string;
  targetType: StatusTargetType;
  targetId: string;
}) {
  const canWrite = can(user, "status.write", orgId);
  const query = useStatusUpdates(targetType, targetId);
  const remove = useDeleteStatusUpdate(targetType, targetId);
  const [filter, setFilter] = useState<StatusCategory | "all">("all");
  const [composerOpen, setComposerOpen] = useState(false);

  const entries = useMemo(() => {
    const rows = query.data ?? [];
    if (filter === "all") return rows;
    return rows.filter((e) => normalizeCategory(e.category) === filter);
  }, [query.data, filter]);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          <FilterChip
            label="All"
            active={filter === "all"}
            onClick={() => setFilter("all")}
          />
          {STATUS_CATEGORIES.map((cat) => (
            <FilterChip
              key={cat}
              label={categoryLabel(cat)}
              tone={categoryTone(cat)}
              active={filter === cat}
              onClick={() => setFilter(cat)}
            />
          ))}
        </div>
        {canWrite ? (
          <Button type="button" className="rounded-full" onClick={() => setComposerOpen(true)}>
            <MessageSquare data-icon="inline-start" />
            Post update
          </Button>
        ) : null}
      </div>

      <section className="flex flex-col gap-3">
        <SectionLabel count={entries.length}>Activity</SectionLabel>
        {query.isPending ? (
          <div className="flex flex-col gap-3">
            <Skeleton className="h-24 rounded-2xl" />
            <Skeleton className="h-24 rounded-2xl" />
          </div>
        ) : query.error ? (
          <p className="text-sm text-destructive">Couldn&apos;t load status updates.</p>
        ) : entries.length === 0 ? (
          <p className="rounded-2xl border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
            {canWrite
              ? "No status updates yet. Post the first note for this desk."
              : "No status updates yet."}
          </p>
        ) : (
          <ol className="relative ml-3 flex flex-col gap-3 border-l border-border/70 pl-5">
            {entries.map((entry, index) => (
              <StatusEntryCard
                key={entry.id}
                entry={entry}
                isLatest={index === 0}
                canDelete={canWrite && isManualSource(entry.source)}
                deleting={remove.isPending}
                onDelete={() =>
                  remove.mutate(entry.id, {
                    onSuccess: () => toast.success("Removed"),
                    onError: () => toast.error("Couldn't delete that note"),
                  })
                }
              />
            ))}
          </ol>
        )}
      </section>

      <StatusComposerDialog
        open={composerOpen}
        onOpenChange={setComposerOpen}
        orgId={orgId}
        targetType={targetType}
        targetId={targetId}
      />
    </div>
  );
}

function FilterChip({
  label,
  active,
  onClick,
  tone,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  tone?: Tone;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
        active
          ? "border-foreground bg-foreground text-background"
          : cn("hover:bg-muted", tone ? toneText[tone] : "text-muted-foreground"),
      )}
    >
      {label}
    </button>
  );
}

function StatusEntryCard({
  entry,
  isLatest,
  canDelete,
  deleting,
  onDelete,
}: {
  entry: StatusUpdate;
  isLatest: boolean;
  canDelete: boolean;
  deleting: boolean;
  onDelete: () => void;
}) {
  const tone = categoryTone(entry.category);
  const ai = !isManualSource(entry.source);
  const author =
    entry.author_name?.trim() || entry.author_email?.trim() || (ai ? "Convene AI" : "Someone");

  return (
    <li className="relative">
      <span
        className={cn(
          "absolute top-2.5 -left-[1.9rem] flex size-5 items-center justify-center rounded-full bg-background ring-1 ring-border",
          isLatest && "ring-foreground/40",
        )}
      >
        {ai ? (
          <Bot className="size-2.5 text-muted-foreground" />
        ) : (
          <Check className="size-2.5 text-muted-foreground" />
        )}
      </span>
      <div className="rounded-2xl rounded-tl-sm bg-muted/60 px-3.5 py-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <span
            className={cn(
              "rounded-full border px-2 py-0.5 text-[0.65rem] font-medium tracking-wide uppercase",
              toneText[tone],
            )}
          >
            {categoryLabel(entry.category)}
            {ai ? " · AI" : ""}
          </span>
          <time dateTime={entry.created_at} className="shrink-0 text-xs text-muted-foreground">
            {formatRelative(entry.created_at)}
          </time>
        </div>
        {entry.title ? (
          <p className="mt-2 text-sm font-medium text-foreground">{entry.title}</p>
        ) : null}
        <p className={cn("text-sm text-pretty", entry.title ? "mt-0.5" : "mt-2")}>{entry.message}</p>
        <div className="mt-2 flex items-center justify-between gap-2">
          <p className="truncate text-xs text-muted-foreground">{author}</p>
          {canDelete ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 rounded-full px-2 text-destructive"
              disabled={deleting}
              onClick={onDelete}
            >
              {deleting ? <Spinner /> : <Trash2 className="size-3.5" />}
              Delete
            </Button>
          ) : null}
        </div>
      </div>
    </li>
  );
}

function StatusComposerDialog({
  open,
  onOpenChange,
  orgId,
  targetType,
  targetId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orgId: string;
  targetType: StatusTargetType;
  targetId: string;
}) {
  return (
    <FormDialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <StatusComposerForm orgId={orgId} targetType={targetType} targetId={targetId} />
      ) : null}
    </FormDialog>
  );
}

function StatusComposerForm({
  orgId,
  targetType,
  targetId,
}: {
  orgId: string;
  targetType: StatusTargetType;
  targetId: string;
}) {
  const { done } = useFormDialog();
  const create = useCreateStatusUpdate(targetType, targetId);
  const [message, setMessage] = useState("");
  const [category, setCategory] = useState<StatusCategory>(defaultCategoryForTarget(targetType));
  const [attempt, setAttempt] = useState(0);
  const [submitError, setSubmitError] = useState<unknown>(null);

  return (
    <FormDialogBody
      title="New status update"
      description="Visible to everyone with access to this desk."
      dirty={message.trim().length > 0}
      pending={create.isPending}
      submitLabel="Post update"
      pendingLabel="Posting…"
      onSubmit={(event) => {
        event.preventDefault();
        if (!message.trim()) return;
        setSubmitError(null);
        create.mutate(
          {
            orgId,
            targetType,
            targetId,
            message: message.trim(),
            category,
          },
          {
            onSuccess: () => {
              toast.success("Posted");
              done();
            },
            onError: (error) => {
              setSubmitError(error);
              setAttempt((n) => n + 1);
            },
          },
        );
      }}
    >
      <FieldGroup className="gap-4">
        <FormAlert
          message={saveErrorMessage(submitError, "You can't post here.", "Couldn't post.")}
          attempt={attempt}
        />
        <Field>
          <FieldLabel htmlFor="status-message">Message</FieldLabel>
          <Textarea
            id="status-message"
            rows={4}
            autoFocus
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="What’s happening?"
          />
          {!message.trim() ? <FieldError>Enter a message.</FieldError> : null}
        </Field>
        <Field>
          <FieldLabel>Category</FieldLabel>
          <div className="flex flex-wrap gap-1.5">
            {STATUS_CATEGORIES.map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setCategory(value)}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                  category === value
                    ? "border-foreground bg-foreground text-background"
                    : "hover:bg-muted",
                )}
              >
                {categoryLabel(value)}
              </button>
            ))}
          </div>
        </Field>
      </FieldGroup>
    </FormDialogBody>
  );
}
