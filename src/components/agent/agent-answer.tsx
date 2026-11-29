import { cn } from "cn";
import { Check, Copy, CornerDownRight, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { A2uiView, type AgentAction } from "@/components/agent/a2ui-view";
import { AnswerText } from "@/components/agent/answer-text";
import { StepTicker } from "@/components/agent/step-ticker";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ApprovalWait, ChatApprovals } from "@/components/agent/chat-approval";
import { approvalActionIds, hideOpenFence, type AnswerPerson } from "@/lib/agent/answer";
import type { ApprovalDecision } from "@/lib/agent/approval-continue";
import { UserAttachmentGrid } from "@/components/agent/user-attachment-grid";
import { fileKey } from "@/lib/agent/history";
import type { LiveTurn } from "@/lib/agent/live-runs";
import { splitAnswer } from "@/lib/agent/split-answer";

export function ChatLoading() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading chat</span>
      <Skeleton className="ml-auto h-10 w-2/3 rounded-2xl bg-foreground/8" />
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-full bg-foreground/8" />
        <Skeleton className="h-4 w-11/12 bg-foreground/8" />
        <Skeleton className="h-4 w-4/5 bg-foreground/8" />
      </div>
      <Skeleton className="h-28 w-full rounded-3xl bg-foreground/8" />
    </div>
  );
}

export function ReplyLoading() {
  return (
    <div className="flex flex-col gap-2" aria-busy="true" aria-live="polite">
      <span className="sr-only">Writing a reply</span>
      <Skeleton className="h-4 w-full bg-foreground/8" />
      <Skeleton className="h-4 w-10/12 bg-foreground/8" />
      <Skeleton className="h-4 w-7/12 bg-foreground/8" />
    </div>
  );
}

export function AgentTurnList({
  turns,
  people,
  onAction,
  onFollowup,
  onApproval,
}: {
  turns: LiveTurn[];
  people: AnswerPerson[];
  onAction: (action: AgentAction) => void;
  onFollowup: (prompt: string) => void;
  onApproval?: (decision: ApprovalDecision) => void;
}) {
  const lastAgentId = turns.toReversed().find((turn) => turn.role === "agent" && !turn.pending)?.id;

  return (
    <>
      {turns.map((turn) =>
        turn.role === "user" ? (
          <p
            key={turn.id}
            className="ml-auto w-fit max-w-[85%] rounded-2xl border border-foreground/10 bg-foreground/6 px-3.5 py-2 text-sm shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] [contain-intrinsic-size:auto_3rem] [content-visibility:auto]"
          >
            {turn.text}
            {turn.attachmentNames && turn.attachmentNames.length > 0 ? (
              <span className="mt-1 flex flex-col gap-0.5 text-xs text-muted-foreground">
                {turn.attachmentNames.map((name) => (
                  <span key={name}>{name}</span>
                ))}
              </span>
            ) : null}
            <UserAttachmentGrid images={turn.images} />
            {turn.images.length + (turn.attachmentNames?.length ?? 0) > 1 ? (
              <span className="mt-1 block text-[11px] text-muted-foreground">
                {turn.images.length + (turn.attachmentNames?.length ?? 0)} attachments in this message
              </span>
            ) : null}
          </p>
        ) : (
          <AgentAnswer
            key={turn.id}
            turn={turn}
            turns={turns}
            people={people}
            showFollowups={turn.id === lastAgentId}
            onAction={onAction}
            onFollowup={onFollowup}
            onApproval={onApproval}
            onRegenerate={
              turn.pending
                ? undefined
                : () => {
                    const index = turns.findIndex((item) => item.id === turn.id);
                    const asked = turns.slice(0, index).findLast((item) => item.role === "user");
                    if (asked?.text) onFollowup(asked.text);
                  }
            }
          />
        ),
      )}
    </>
  );
}

export function AgentAnswer({
  turn,
  turns,
  people,
  showFollowups,
  onAction,
  onFollowup,
  onApproval,
  onRegenerate,
}: {
  turn: LiveTurn;
  turns: LiveTurn[];
  people: AnswerPerson[];
  showFollowups: boolean;
  onAction: (action: AgentAction) => void;
  onFollowup: (prompt: string) => void;
  onApproval?: (decision: ApprovalDecision) => void;
  onRegenerate?: () => void;
}) {
  const parsed = useMemo(() => {
    const raw = turn.pending ? hideOpenFence(turn.text) : turn.text;
    const split = splitAnswer(raw);
    return {
      text: split.text,
      a2ui: turn.a2ui.length > 0 ? turn.a2ui : split.a2ui,
      followups: turn.followups.length > 0 ? turn.followups : split.followups,
    };
  }, [turn.a2ui, turn.followups, turn.pending, turn.text]);
  const { text, a2ui, followups } = parsed;
  const approvalIds = useMemo(() => approvalActionIds(text), [text]);
  const linked = approvalIds.length > 0;
  const [cleared, setCleared] = useState(false);
  const awaitingApproval = linked && !cleared;
  const reportAwaiting = useCallback((next: boolean) => setCleared(!next), []);
  const [copied, setCopied] = useState(false);
  const copiedTimer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copiedTimer.current != null) window.clearTimeout(copiedTimer.current);
    };
  }, []);

  return (
    <article className="group/answer flex flex-col gap-3 [contain-intrinsic-size:auto_14rem] [content-visibility:auto]">
      <StepTicker steps={turn.steps} pending={!!turn.pending} />
      {turn.pending && !text ? <ReplyLoading /> : null}
      {text ? <AnswerText text={text} people={people} /> : null}
      {awaitingApproval && approvalIds.length <= 1 ? <ApprovalWait /> : null}
      {text ? (
        <ChatApprovals
          text={text}
          turns={turns}
          onAwaitingChange={reportAwaiting}
          onContinue={showFollowups ? onApproval : undefined}
        />
      ) : null}
      {text && !turn.pending ? (
        <div
          className={cn(
            "flex gap-1 transition-opacity duration-micro ease-smooth",
            copied ? "opacity-100" : "opacity-0 group-hover/answer:opacity-100 focus-within:opacity-100",
          )}
        >
          <Button
            type="button"
            variant="ghost"
            size={copied ? "sm" : "icon-sm"}
            className="text-muted-foreground"
            aria-label={copied ? "Copied" : "Copy"}
            onClick={() => {
              void copyAnswer(text).then((ok) => {
                if (!ok) return;
                setCopied(true);
                if (copiedTimer.current != null) window.clearTimeout(copiedTimer.current);
                copiedTimer.current = window.setTimeout(() => setCopied(false), 1600);
              });
            }}
          >
            {copied ? <Check /> : <Copy />}
            {copied ? "Copied" : null}
          </Button>
          {onRegenerate ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="text-muted-foreground"
              aria-label="Regenerate"
              onClick={onRegenerate}
            >
              <RefreshCw />
            </Button>
          ) : null}
        </div>
      ) : null}
      {turn.files.length > 0 ? (
        <div className="flex flex-col gap-2">
          {turn.files.map((file) =>
            file.mime_type.startsWith("image/") ? (
              <img
                key={fileKey(file)}
                src={`data:${file.mime_type};base64,${file.data}`}
                alt={file.alt || "Generated image"}
                className="h-auto max-h-96 w-auto max-w-full rounded-2xl border border-foreground/10 bg-white"
              />
            ) : (
              <a
                key={fileKey(file)}
                href={`data:${file.mime_type};base64,${file.data}`}
                download="convene-file"
                className="text-sm text-primary underline-offset-4 hover:underline"
              >
                Download file
              </a>
            ),
          )}
        </div>
      ) : null}
      {a2ui.length > 0 ? <A2uiView messages={a2ui} onAction={onAction} /> : null}
      {showFollowups && !awaitingApproval && followups.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {followups.map((prompt) => (
            <button
              key={prompt}
              type="button"
              className="inline-flex h-8 shrink-0 items-center gap-2 rounded-full border px-3 text-xs leading-none text-muted-foreground hover:bg-muted hover:text-foreground [&_svg]:block"
              onClick={() => onFollowup(prompt)}
            >
              <CornerDownRight className="size-3" />
              {prompt}
            </button>
          ))}
        </div>
      ) : null}
    </article>
  );
}

async function copyAnswer(value: string) {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = value;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.left = "-9999px";
    document.body.append(area);
    area.select();
    const copied = document.execCommand("copy");
    area.remove();
    return copied;
  }
}
