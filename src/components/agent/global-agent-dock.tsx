import { useQuery } from "@tanstack/react-query";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { cn } from "cn";
import { ArrowLeft, ChevronDown, Eye, EyeOff, Maximize2, MessageSquare, Sparkles, SquarePen, X } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { AgentAction } from "@/components/agent/a2ui-view";
import { AgentTurnList } from "@/components/agent/agent-answer";
import { AiActionsLink } from "@/components/agent/ai-actions-link";
import { AgentComposer } from "@/components/agent/agent-composer";
import { AgentModelProfileToggle } from "@/components/agent/agent-model-profile-toggle";
import { PromptQueue } from "@/components/agent/prompt-queue";
import { Button } from "@/components/ui/button";
import type { AnswerPerson } from "@/lib/agent/answer";
import type { ApprovalDecision } from "@/lib/agent/approval-continue";
import { holdApprovalDecision } from "@/lib/agent/approval-continue";
import { useApprovalWaiting, useFlushHeldApproval, useTrackApprovalWait } from "@/lib/agent/approval-wait";
import {
  chatLabel,
  fileKey,
  type HistoryEntry,
  type HistoryKind,
  loadHistory,
  toTurn,
  type ThreadPayload,
  usePersistLiveRuns,
} from "@/lib/agent/history";
import { MAX_STAGED_ATTACHMENTS, stageAgentAttachments, type AgentTextFile } from "@/lib/agent/attachments";
import { type AgentImage } from "@/lib/agent/images";
import { capturePageContext, pageContextLabel } from "@/lib/agent/page-context";
import { usePromptQueue } from "@/lib/agent/prompt-queue";
import { dismissPromptBarAsk, notePromptBarVisit, setPromptBarShown, usePromptBarAsk } from "@/lib/agent/prompt-bar";
import {
  consumeRun,
  getLiveRun,
  onLiveSettle,
  startLiveRun,
  stopLiveRun,
  useLiveRuns,
  watchServerRuns,
  type LiveTurn,
} from "@/lib/agent/live-runs";
import { readStoredModelProfile, type AgentModelProfile } from "@/lib/agent/model-profile";
import { listLocalHistory } from "@/lib/agent/thread-store";
import { usePendingAiActionCount } from "@/lib/ai-actions/queries";
import { agentFetch } from "@/lib/agent/transport";
import { useUsersRegistrations } from "@/lib/users/queries";

export function GlobalAgentDock({ userId }: { userId: string }) {
  const navigate = useNavigate();
  const askAboutBar = usePromptBarAsk();
  const promptQueueRef = useRef<ReturnType<typeof usePromptQueue> | null>(null);
  useEffect(() => {
    notePromptBarVisit();
  }, []);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const locationHref = useRouterState({ select: (s) => s.location.href });
  const pageLabel = usePageLabel(pathname);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const [includePageContext, setIncludePageContext] = useState(true);
  const [draft, setDraft] = useState("");
  const [images, setImages] = useState<AgentImage[]>([]);
  const [files, setFiles] = useState<AgentTextFile[]>([]);
  const [notice, setNotice] = useState("");
  const [noticeTone, setNoticeTone] = useState<"info" | "error">("error");
  const [activeId, setActiveId] = useState("");
  const [activeKind, setActiveKind] = useState<HistoryKind>("threads");
  const [activeTitle, setActiveTitle] = useState("");
  const [turns, setTurns] = useState<LiveTurn[]>([]);
  const [chainState, setChain] = useState({ id: "", environmentId: "" });
  const [modelProfile, setModelProfile] = useState<AgentModelProfile>(readStoredModelProfile);
  const [loadingThread, setLoadingThread] = useState(false);
  const pendingAiActions = usePendingAiActionCount(true).data ?? 0;

  const inputRef = useRef<HTMLTextAreaElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const activeIdRef = useRef(activeId);
  const drawerOpenRef = useRef(drawerOpen);
  const prevHrefRef = useRef(locationHref);
  const requestRef = useRef(0);

  useEffect(() => {
    activeIdRef.current = activeId;
    drawerOpenRef.current = drawerOpen;
  });

  const live = useLiveRuns();
  useEffect(() => watchServerRuns(), []);
  usePersistLiveRuns(userId, live);

  // Lazy-fetch history only once the user focuses/opens the dock or has an active thread.
  const historyEnabled = focused || drawerOpen || Boolean(activeId);
  const history = useQuery({
    queryKey: ["agent-history", userId],
    queryFn: () => loadHistory(userId),
    enabled: historyEnabled,
    staleTime: 60_000,
  });
  const source = history.data?.source ?? "threads";

  // Pick up any background run started from /agent if the dock has no thread selected yet.
  const backgroundRun = !activeId ? live.find((run) => run.phase === "running" && !run.consumed) : undefined;
  const effectiveId = activeId || backgroundRun?.threadId || "";
  const watching = live.find((run) => run.threadId === effectiveId && !run.consumed);
  const busy = watching?.phase === "running";
  useFlushHeldApproval(busy, (decision) => {
    send(undefined, decision.text, decision.guidance);
  });
  const chain = watching?.chain ?? chainState;
  const modelLocked = Boolean(chain.id);
  const shownTurns =
    watching && (watching.phase === "running" || watching.phase === "done") ? watching.turns : turns;
  const threadTitle = watching?.title || activeTitle || "AI mode";
  const lastAgentText = shownTurns.findLast((turn) => turn.role === "agent")?.text ?? "";
  useTrackApprovalWait(lastAgentText);

  // Sync settled error/stopped runs back into the composer.
  useEffect(() => {
    return onLiveSettle((run) => {
      if (run.threadId !== activeIdRef.current) return;
      if (run.created) {
        setActiveId("");
        setActiveTitle("");
        setTurns([]);
        setChain({ id: "", environmentId: "" });
      } else {
        setTurns(run.turns);
      }
      setDraft(run.restoreText);
      setImages(run.restoreImages);
      setFiles(run.restoreFiles);
      setNotice(run.phase === "error" ? run.notice : "");
      consumeRun(run.threadId);
    });
  }, []);

  // Collapse the overlay when the user clicks an in-answer link to navigate elsewhere in the app.
  useEffect(() => {
    if (prevHrefRef.current !== locationHref) {
      prevHrefRef.current = locationHref;
      if (drawerOpenRef.current) setDrawerOpen(false);
    }
  }, [locationHref]);

  // Global Cmd/Ctrl+K (and Cmd/Ctrl+J) focuses the dock; Escape dismisses the drawer or blurs.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && !event.altKey) {
        const key = event.key.toLowerCase();
        if (key === "k" || key === "j") {
          event.preventDefault();
          const input = inputRef.current;
          if (document.activeElement === input) {
            setDrawerOpen((open) => !open);
          } else {
            input?.focus();
          }
          return;
        }
      }
      if (event.key === "Escape" && !event.metaKey && !event.ctrlKey && !event.altKey) {
        if (drawerOpenRef.current) {
          event.preventDefault();
          setDrawerOpen(false);
        } else if (document.activeElement === inputRef.current) {
          event.preventDefault();
          inputRef.current?.blur();
        }
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const scrollKey = shownTurns
    .map((turn) => `${turn.id}:${turn.text.length}:${turn.steps.length}:${turn.pending ? 1 : 0}`)
    .join("|");
  useEffect(() => {
    if (!drawerOpen || !scrollKey) return;
    const node = scrollerRef.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, [drawerOpen, scrollKey]);

  function send(
    action?: AgentAction,
    preset?: string,
    guidance?: string,
    fromQueue?: { images: AgentImage[]; files: AgentTextFile[] },
  ) {
    const text = (preset ?? draft).trim();
    const pics = fromQueue?.images ?? images;
    const docs = fromQueue?.files ?? files;
    if (busy) {
      if (action || guidance) return;
      promptQueueRef.current?.enqueue(text, pics, docs, guidance);
      if (preset === undefined && fromQueue === undefined) {
        setDraft("");
        setImages([]);
        setFiles([]);
      }
      return;
    }
    if (!action && !text && pics.length === 0 && docs.length === 0) return;
    setNotice("");
    const creating = !effectiveId;
    const threadId = effectiveId || crypto.randomUUID();
    const threadKind: HistoryKind = creating
      ? source === "local"
        ? "local"
        : "threads"
      : watching?.kind ?? activeKind;
    const title = creating
      ? chatLabel(action ? action.userMessage || action.name : text)
      : threadTitle;
    const prior = shownTurns.filter((turn) => !turn.pending);
    const pageContext = includePageContext
      ? capturePageContext({ pathname, href: locationHref })
      : undefined;

    setActiveId(threadId);
    setActiveKind(threadKind);
    setActiveTitle(title);
    setDrawerOpen(true);

    startLiveRun({
      threadId,
      kind: threadKind,
      title,
      created: creating,
      prior,
      userText: text,
      images: pics,
      files: docs,
      chain,
      action,
      pageContext,
      guidance,
      modelProfile,
    });
    if (fromQueue === undefined) {
      setDraft("");
      setImages([]);
      setFiles([]);
    }
  }

  function stop() {
    if (effectiveId) stopLiveRun(effectiveId);
  }

  function startNew() {
    requestRef.current += 1;
    setActiveId("");
    setActiveTitle("");
    setTurns([]);
    setDraft("");
    setImages([]);
    setFiles([]);
    setNotice("");
    setLoadingThread(false);
    setChain({ id: "", environmentId: "" });
    promptQueueRef.current?.clear();
    inputRef.current?.focus();
  }

  function openRecentChat(chat: HistoryEntry) {
    const running = getLiveRun(chat.id);
    setActiveId(chat.id);
    setActiveKind(chat.kind);
    setActiveTitle(chat.title);
    setNotice("");
    setDrawerOpen(true);
    promptQueueRef.current?.clear();
    if (running && (running.phase === "running" || running.phase === "done")) {
      setChain(running.chain);
      setTurns(running.turns);
      setLoadingThread(false);
      return;
    }
    if (chat.kind === "local" || source === "local") {
      const found = listLocalHistory(userId, localStorage).find((item) => item.id === chat.id);
      setChain(found?.chain ?? { id: "", environmentId: "" });
      setTurns((found?.turns ?? []).map(toTurn));
      setLoadingThread(false);
      return;
    }
    const token = requestRef.current + 1;
    requestRef.current = token;
    setLoadingThread(true);
    setTurns([]);
    setChain({ id: "", environmentId: "" });
    void agentFetch(`/agent/history?id=${encodeURIComponent(chat.id)}&kind=${encodeURIComponent(chat.kind)}`)
      .then(async (response) => {
        const payload = response.ok ? ((await response.json()) as ThreadPayload) : null;
        if (requestRef.current !== token) return;
        if (!payload?.configured) {
          setNotice("We couldn't load that chat.");
          return;
        }
        setChain({ id: payload.chain?.id || "", environmentId: "" });
        setTurns((payload.turns ?? []).map(toTurn));
      })
      .catch(() => {
        if (requestRef.current === token) setNotice("We couldn't load that chat.");
      })
      .finally(() => {
        if (requestRef.current === token) setLoadingThread(false);
      });
  }

  async function attach(list: FileList | File[] | null) {
    if (!list) return;
    const incoming = Array.isArray(list) ? list : [...list];
    const room = MAX_STAGED_ATTACHMENTS - images.length - files.length;
    if (room <= 0) {
      setNotice("Too many staged files. Send or remove some first.");
      setNoticeTone("error");
      return;
    }
    const slice = incoming.slice(0, room);
    const taken = await stageAgentAttachments(slice);
    if (taken.notice) {
      setNotice(taken.notice);
      setNoticeTone(taken.noticeTone ?? "error");
    } else if (taken.images.length > 0 || taken.files.length > 0) setNotice("");
    if (taken.images.length > 0) setImages((current) => [...current, ...taken.images]);
    if (taken.files.length > 0) setFiles((current) => [...current, ...taken.files]);
    if (incoming.length > slice.length) {
      setNotice(`Only ${slice.length} more files were added (staging limit).`);
      setNoticeTone("error");
    }
  }

  function openFullView() {
    setDrawerOpen(false);
    if (effectiveId) {
      void navigate({ to: "/agent/$conversationId", params: { conversationId: effectiveId } });
    } else {
      void navigate({ to: "/agent" });
    }
  }

  const waiting = useApprovalWaiting();
  const promptQueue = usePromptQueue({
    busy,
    hold: waiting || loadingThread,
    send: (item) => {
      if (effectiveId && getLiveRun(effectiveId)?.phase === "running") return false;
      send(undefined, item.text, item.guidance, { images: item.images, files: item.files });
      return true;
    },
  });
  useEffect(() => {
    promptQueueRef.current = promptQueue;
  }, [promptQueue]);
  const expandedBar = focused || drawerOpen || Boolean(draft) || images.length > 0 || files.length > 0 || busy || waiting;
  const hasThread = shownTurns.length > 0 || loadingThread || Boolean(busy);
  const activeStep = shownTurns.at(-1)?.steps.findLast((step) => step.state === "running")?.title;
  const recentChats = (history.data?.threads ?? []).slice(0, 3);
  const shortcutHint =
    typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl K";

  return (
    <>
      {drawerOpen ? (
        <button
          type="button"
          aria-label="Close AI overlay"
          onClick={() => setDrawerOpen(false)}
          className="fixed inset-0 z-30 bg-background/35 backdrop-blur-[2px] transition-opacity duration-micro ease-smooth lg:left-[var(--sidebar-w,248px)]"
        />
      ) : null}

      <div
        className={cn(
          "pointer-events-none fixed inset-x-0 z-40 flex flex-col items-center px-3 transition-[bottom] duration-micro ease-smooth sm:px-6 lg:left-[var(--sidebar-w,248px)]",
          drawerOpen
            ? "bottom-[calc(var(--desk-nav-h,0px)+0.75rem)] sm:bottom-[calc(var(--desk-nav-h,0px)+1rem)]"
            : "bottom-[calc(var(--desk-nav-h,0px)+var(--sticky-actions-h,0px)+0.75rem)] sm:bottom-[calc(var(--desk-nav-h,0px)+var(--sticky-actions-h,0px)+1rem)]",
        )}
      >
        {drawerOpen ? (
          <section
            aria-label="AI assistant"
            className="pointer-events-auto relative mb-2.5 flex max-h-[min(66dvh,600px)] w-full max-w-[740px] animate-rise-in flex-col overflow-hidden rounded-3xl border border-foreground/10 bg-[#eef2f6] [background-image:radial-gradient(60%_55%_at_10%_0%,rgba(122,162,255,0.22),transparent_70%),radial-gradient(50%_50%_at_95%_30%,rgba(215,180,255,0.24),transparent_70%),radial-gradient(65%_50%_at_40%_100%,rgba(255,208,168,0.26),transparent_72%)] shadow-[0_24px_64px_rgba(0,0,0,0.22)] dark:border-white/15 dark:bg-[#14171c] dark:[background-image:radial-gradient(60%_55%_at_10%_0%,rgba(61,109,255,0.18),transparent_70%),radial-gradient(50%_50%_at_95%_30%,rgba(122,77,255,0.14),transparent_70%),radial-gradient(65%_50%_at_40%_100%,rgba(255,138,74,0.1),transparent_72%)] dark:shadow-[0_24px_64px_rgba(0,0,0,0.55)]"
          >
            <header className="relative z-10 flex items-center justify-between gap-2 border-b border-foreground/8 px-4 py-2.5">
              <div className="flex min-w-0 items-center gap-1.5">
                {hasThread ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 gap-1 px-1.5 text-xs text-muted-foreground hover:text-foreground [&_svg]:size-3.5"
                    onClick={startNew}
                    aria-label="Back to recent chats"
                  >
                    <ArrowLeft />
                    <span className="hidden sm:inline">Back</span>
                  </Button>
                ) : (
                  <Sparkles className="size-4 shrink-0 text-primary" />
                )}
                <span className="truncate text-sm font-medium">{threadTitle}</span>
                {busy ? (
                  <span
                    className="size-1.5 shrink-0 animate-pulse rounded-full bg-primary"
                    aria-label="Working"
                  />
                ) : null}
              </div>
              <div className="flex shrink-0 items-center gap-0.5">
                <AiActionsLink
                  pendingCount={pendingAiActions}
                  className="h-7 px-2 text-xs [&_svg]:size-3.5"
                />
                {hasThread ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 gap-1.5 px-2 text-xs text-muted-foreground hover:text-foreground [&_svg]:size-3.5"
                    onClick={startNew}
                    aria-label="New chat"
                  >
                    <SquarePen />
                    <span className="hidden sm:inline">New</span>
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 gap-1.5 px-2 text-xs text-muted-foreground hover:text-foreground [&_svg]:size-3.5"
                  onClick={openFullView}
                  aria-label="Open full AI mode"
                >
                  <Maximize2 />
                  <span className="hidden sm:inline">Full view</span>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="text-muted-foreground hover:text-foreground"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Minimize AI overlay"
                >
                  <ChevronDown />
                </Button>
              </div>
            </header>

            <div ref={scrollerRef} className="relative z-10 min-h-0 flex-1 overflow-y-auto px-4 py-4">
              {hasThread ? (
                <GlobalDrawerTranscript
                  turns={shownTurns}
                  loading={loadingThread}
                  onAction={(action) => void send(action)}
                  onFollowup={(prompt) => void send(undefined, prompt)}
                  onApproval={(decision) => {
                    if (busy) holdApprovalDecision(decision);
                    else send(undefined, decision.text, decision.guidance);
                  }}
                />
              ) : (
                <div className="flex flex-col gap-4 py-2">
                  <div className="flex flex-col gap-1">
                    <p className="text-sm font-medium text-foreground">Ask Convene from anywhere</p>
                    <p className="text-xs text-muted-foreground">
                      Query registrations, finance spends & bills, stay pools, transport, or posters — then jump straight to any record.
                    </p>
                  </div>
                  {recentChats.length > 0 ? (
                    <div className="flex flex-col gap-1.5">
                      <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                        Recent chats
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {recentChats.map((chat) => (
                          <button
                            key={chat.id}
                            type="button"
                            onClick={() => openRecentChat(chat)}
                            className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-foreground/10 bg-background/60 px-3 py-1.5 text-xs text-foreground/85 transition-colors hover:bg-background hover:text-foreground"
                          >
                            <MessageSquare className="size-3 shrink-0 text-muted-foreground" />
                            <span className="truncate">{chat.title}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
              )}
            </div>
          </section>
        ) : hasThread ? (
          <div className="pointer-events-auto mb-2 flex max-w-full items-center gap-1 rounded-full border border-foreground/10 bg-background/88 py-1 pr-1 pl-3 text-xs shadow-md backdrop-blur-xl dark:border-white/15 dark:bg-[#191d24]/92">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="flex min-w-0 items-center gap-2 text-left text-foreground/90 hover:text-foreground"
            >
              {busy ? (
                <span className="size-2 shrink-0 animate-pulse rounded-full bg-primary" />
              ) : waiting ? (
                <span className="size-2 shrink-0 animate-pulse rounded-full bg-amber-500" />
              ) : (
                <Sparkles className="size-3.5 shrink-0 text-primary" />
              )}
              <span className="max-w-[220px] truncate font-medium sm:max-w-[340px]">
                {busy
                  ? activeStep || `Working on "${threadTitle}"…`
                  : waiting
                    ? "Waiting for your approval"
                    : threadTitle}
              </span>
              <span className="shrink-0 text-primary">Open</span>
            </button>
            {!busy ? (
              <button
                type="button"
                onClick={startNew}
                aria-label="Clear active chat pill"
                className="flex size-5 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <X className="size-3" />
              </button>
            ) : null}
          </div>
        ) : null}

        {askAboutBar && !drawerOpen ? (
          <div className="pointer-events-auto mb-2 w-full max-w-[460px] rounded-2xl border border-foreground/10 bg-background/92 px-3 py-2.5 shadow-md backdrop-blur-xl dark:border-white/15 dark:bg-[#191d24]/92">
            <p className="text-sm font-medium text-foreground">Keep the prompt bar on every desk?</p>
            <p className="mt-0.5 text-xs text-muted-foreground">Turn it off and open AI from AI mode.</p>
            <div className="mt-2.5 flex gap-2">
              <Button type="button" size="sm" className="rounded-full" onClick={() => dismissPromptBarAsk()}>
                Keep it
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="rounded-full"
                onClick={() => {
                  dismissPromptBarAsk();
                  setPromptBarShown(false);
                }}
              >
                Turn it off
              </Button>
            </div>
          </div>
        ) : null}

        <div className={cn("w-full", expandedBar ? "max-w-[740px]" : "max-w-[460px]")}>
          <PromptQueue items={promptQueue.queue} onRemove={promptQueue.remove} onMove={promptQueue.move} />
        </div>

        <div
          className={cn(
            "pointer-events-auto relative w-full transition-[max-width] duration-surface ease-smooth",
            expandedBar ? "max-w-[740px]" : "max-w-[460px]",
          )}
        >
          <div
            aria-hidden
            className={cn(
              "pointer-events-none absolute -inset-1 rounded-[34px] bg-gradient-to-r from-[#7aa2ff]/30 via-[#d7b4ff]/28 to-[#ffd0a8]/30 blur-lg transition-opacity duration-surface ease-smooth dark:from-[#3d6dff]/25 dark:via-[#7a4dff]/22 dark:to-[#ff8a4a]/18",
              expandedBar ? "opacity-90" : "opacity-45",
            )}
          />
          <AgentComposer
            variant="dock"
            draft={draft}
            onDraftChange={setDraft}
            images={images}
            files={files}
            onRemoveImage={(key) =>
              setImages((current) => current.filter((item) => fileKey(item) !== key))
            }
            onRemoveFile={(key) =>
              setFiles((current) => current.filter((item) => `${item.name}:${item.text.length}` !== key))
            }
            onAttachFiles={(picked) => void attach(picked)}
            notice={notice}
            noticeTone={noticeTone}
            busy={busy}
            disabled={loadingThread}
            placeholder={
              waiting
                ? "Waiting for your approval…"
                : busy
                  ? "Queue a follow-up…"
                  : hasThread
                    ? "Ask a follow-up…"
                    : "Ask Convene…"
            }
            onSubmit={() => void send()}
            onStop={stop}
            queueWhileBusy
            inputRef={inputRef}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            shortcutHint={!expandedBar ? shortcutHint : undefined}
            topSlot={
              <div className="flex flex-wrap items-end gap-2">
                <AgentModelProfileToggle
                  value={modelProfile}
                  onChange={setModelProfile}
                  locked={modelLocked}
                  compact={!expandedBar}
                />
                {expandedBar ? (
                  includePageContext ? (
                  <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-primary/20 bg-primary/8 py-1 pr-1.5 pl-2.5 text-[11px] font-medium text-primary">
                    <Eye className="size-3 shrink-0" />
                    <span className="max-w-[240px] truncate sm:max-w-[360px]">
                      Viewing: {pageLabel}
                    </span>
                    <button
                      type="button"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => setIncludePageContext(false)}
                      aria-label="Don't include current page context"
                      className="flex size-4 shrink-0 items-center justify-center rounded-full text-primary/70 transition-colors hover:bg-primary/15 hover:text-primary"
                    >
                      <X className="size-2.5" />
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => setIncludePageContext(true)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-foreground/15 px-2.5 py-1 text-[11px] text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground"
                  >
                    <EyeOff className="size-3 shrink-0" />
                    Include page ({pageLabel})
                  </button>
                )
                ) : null}
              </div>
            }
            leadingSlot={
              <Button
                type="button"
                variant="ghost"
                size="icon-lg"
                onClick={() => {
                  setDrawerOpen((open) => !open);
                  inputRef.current?.focus();
                }}
                aria-label={drawerOpen ? "Minimize AI overlay" : "Open AI overlay"}
                aria-expanded={drawerOpen}
                className={cn(
                  "shrink-0 rounded-full [&_svg]:block",
                  drawerOpen ? "bg-primary/12 text-primary" : "text-primary hover:bg-primary/10",
                )}
              >
                <Sparkles />
              </Button>
            }
          />
        </div>
      </div>
    </>
  );
}

/** Mounted only when the overlay drawer is open so regular pages don't fetch registrations unnecessarily. */
function GlobalDrawerTranscript({
  turns,
  loading,
  onAction,
  onFollowup,
  onApproval,
}: {
  turns: LiveTurn[];
  loading: boolean;
  onAction: (action: AgentAction) => void;
  onFollowup: (prompt: string) => void;
  onApproval?: (decision: ApprovalDecision) => void;
}) {
  const registrations = useUsersRegistrations();
  const people: AnswerPerson[] = (registrations.data ?? []).map((person) => ({
    name: person.name,
    email: person.email,
    phone: person.phone,
    category: person.category,
    status: person.status,
  }));

  if (loading) {
    return (
      <div className="flex flex-col gap-4 py-2 text-xs text-muted-foreground">
        Loading chat…
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <AgentTurnList
        turns={turns}
        people={people}
        onAction={onAction}
        onFollowup={onFollowup}
        onApproval={onApproval}
      />
    </div>
  );
}

/** Tracks document.title reactively so the "Viewing: …" chip updates once detail queries load. */
function subscribeDocumentTitle(onStoreChange: () => void) {
  if (typeof document === "undefined") return () => {};
  const titleEl = document.querySelector("title");
  if (!titleEl) return () => {};
  const observer = new MutationObserver(onStoreChange);
  observer.observe(titleEl, { childList: true, characterData: true, subtree: true });
  return () => observer.disconnect();
}

function getDocumentTitle() {
  return typeof document !== "undefined" ? document.title : "";
}

function usePageLabel(pathname: string) {
  const title = useSyncExternalStore(subscribeDocumentTitle, getDocumentTitle, () => "");
  return pageContextLabel(pathname, title);
}
