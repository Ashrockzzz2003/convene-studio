import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { cn } from "cn";
import { ArrowLeft, Loader2, PanelLeft, SquarePen } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { AgentAction } from "@/components/agent/a2ui-view";
import { AgentTurnList, ChatLoading } from "@/components/agent/agent-answer";
import { AiActionsLink } from "@/components/agent/ai-actions-link";
import { AgentComposer } from "@/components/agent/agent-composer";
import { AgentModelProfileToggle } from "@/components/agent/agent-model-profile-toggle";
import { PromptQueue } from "@/components/agent/prompt-queue";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { AnswerPerson } from "@/lib/agent/answer";
import { holdApprovalDecision } from "@/lib/agent/approval-continue";
import { useApprovalWaiting, useFlushHeldApproval, useTrackApprovalWait } from "@/lib/agent/approval-wait";
import {
  chatLabel,
  fileKey,
  historyGroups,
  type HistoryKind,
  loadHistory,
  mergeHistory,
  resolveKind,
  type ThreadPayload,
  toTurn,
  usePersistLiveRuns,
} from "@/lib/agent/history";
import { MAX_STAGED_ATTACHMENTS, stageAgentAttachments, type AgentTextFile } from "@/lib/agent/attachments";
import { type AgentImage } from "@/lib/agent/images";
import { usePromptQueue } from "@/lib/agent/prompt-queue";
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

type Turn = LiveTurn;

const HISTORY_ROWS = [
  { id: "history-1", width: "w-4/5" },
  { id: "history-2", width: "w-full" },
  { id: "history-3", width: "w-3/5" },
  { id: "history-4", width: "w-11/12" },
  { id: "history-5", width: "w-2/3" },
  { id: "history-6", width: "w-4/5" },
];


export function AgentThread({ userId, conversationId }: { userId: string; conversationId: string }) {
  const navigate = useNavigate();
  const history = useQuery({
    queryKey: ["agent-history", userId],
    queryFn: () => loadHistory(userId),
  });
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [images, setImages] = useState<AgentImage[]>([]);
  const [files, setFiles] = useState<AgentTextFile[]>([]);
  const [notice, setNotice] = useState("");
  const [noticeTone, setNoticeTone] = useState<"info" | "error">("error");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [openingId, setOpeningId] = useState(conversationId);
  const [activeId, setActiveId] = useState(conversationId);
  const [activeKind, setActiveKind] = useState<HistoryKind>("threads");
  const [chainState, setChain] = useState({ id: "", environmentId: "" });
  const [modelProfile, setModelProfile] = useState<AgentModelProfile>(readStoredModelProfile);
  const live = useLiveRuns();
  const pendingAiActions = usePendingAiActionCount(true).data ?? 0;
  const shownId = conversationId || activeId;
  const watching = live.find((run) => run.threadId === shownId && !run.consumed);
  const source = history.isPending ? "loading" : (history.data?.source ?? "local");
  const busy = watching?.phase === "running";
  useFlushHeldApproval(busy, (decision) => {
    send(undefined, decision.text, decision.guidance);
  });
  const chain = watching?.chain ?? chainState;
  const modelLocked = Boolean(chain.id);
  const shownRef = useRef("");
  const loadedRef = useRef("");
  const loadedKindRef = useRef<HistoryKind | "">("");
  const requestRef = useRef(0);
  const restored = useRef<{ text: string; images: AgentImage[]; files: AgentTextFile[]; notice: string } | null>(null);
  const activeIdRef = useRef(activeId);
  const sourceRef = useRef(source);
  useEffect(() => {
    activeIdRef.current = activeId;
    sourceRef.current = source;
  });

  useEffect(() => {
    const id = conversationId;
    if (!id) {
      if (!activeIdRef.current && !restored.current) return;
      requestRef.current += 1;
      shownRef.current = "";
      loadedRef.current = "";
      loadedKindRef.current = "";
      setActiveId("");
      setActiveKind(source === "local" ? "local" : "threads");
      setTurns([]);
      setOpeningId("");
      setChain({ id: "", environmentId: "" });
      const kept = restored.current;
      restored.current = null;
      if (kept) {
        setDraft(kept.text);
        setImages(kept.images);
        setFiles(kept.files);
        setNotice(kept.notice);
      }
      return;
    }
    const running = getLiveRun(id);
    if (running && (running.phase === "running" || running.phase === "done")) {
      requestRef.current += 1;
      shownRef.current = id;
      loadedRef.current = id;
      loadedKindRef.current = running.kind;
      setOpeningId("");
      setActiveId(id);
      setActiveKind(running.kind);
      setChain(running.chain);
      setTurns(running.turns);
      setNotice("");
      return;
    }
    const kind = resolveKind(id, history.data, source, userId);
    if (loadedRef.current === id && loadedKindRef.current === kind) return;
    const token = requestRef.current + 1;
    requestRef.current = token;
    shownRef.current = id;
    loadedRef.current = id;
    loadedKindRef.current = kind;
    setNotice("");
    setDraft("");
    setImages([]);
    setActiveId(id);
    setActiveKind(kind);
    if (kind === "local" || source === "local") {
      setOpeningId("");
      const found = listLocalHistory(userId, localStorage).find((chat) => chat.id === id);
      setChain(found?.chain ?? { id: "", environmentId: "" });
      setTurns((found?.turns ?? []).map(toTurn));
      return;
    }
    setOpeningId(id);
    setTurns([]);
    setChain({ id: "", environmentId: "" });
    void agentFetch(`/agent/history?id=${encodeURIComponent(id)}&kind=${encodeURIComponent(kind)}`)
      .then(async (response) => {
        const payload = response.ok ? ((await response.json()) as ThreadPayload) : null;
        if (requestRef.current !== token) return;
        const latest = getLiveRun(id);
        if (latest && (latest.phase === "running" || latest.phase === "done")) {
          setChain(latest.chain);
          setTurns(latest.turns);
          return;
        }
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
        if (requestRef.current === token) setOpeningId("");
      });
  }, [conversationId, history.data, history.isPending, source, userId]);

  const inputRef = useRef<HTMLTextAreaElement>(null);
  const promptQueueRef = useRef<ReturnType<typeof usePromptQueue> | null>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const registrations = useUsersRegistrations();
  const people: AnswerPerson[] = (registrations.data ?? []).map((person) => ({
    name: person.name,
    email: person.email,
    phone: person.phone,
    category: person.category,
    status: person.status,
  }));
  const routeMatches = conversationId === "" || conversationId === activeId;
  const shownTurns =
    watching && (watching.phase === "running" || watching.phase === "done")
      ? watching.turns
      : routeMatches
        ? turns
        : [];
  const opening = conversationId !== "" && (openingId === conversationId || !routeMatches) && !watching;
  const empty = !opening && shownTurns.length === 0;
  const lastAgentText = shownTurns.findLast((turn) => turn.role === "agent")?.text ?? "";
  useTrackApprovalWait(lastAgentText);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => watchServerRuns(), []);
  usePersistLiveRuns(userId, live);

  useEffect(() => {
    return onLiveSettle((run) => {
      const onThisChat = run.threadId === activeIdRef.current;
      if (!onThisChat && !run.created) return;
      if (onThisChat) {
        if (run.created) {
          restored.current = {
            text: run.restoreText,
            images: run.restoreImages,
            files: run.restoreFiles,
            notice: run.phase === "error" ? run.notice : "",
          };
          shownRef.current = "";
          loadedRef.current = "";
          loadedKindRef.current = "";
          void navigate({ to: "/agent", replace: true });
        } else {
          setTurns(run.turns);
          setDraft(run.restoreText);
          setImages(run.restoreImages);
          setNotice(run.phase === "error" ? run.notice : "");
        }
      }
      consumeRun(run.threadId);
    });
  }, [navigate]);

  const scrollKey = shownTurns.map((turn) => `${turn.id}:${turn.text.length}:${turn.pending ? 1 : 0}`).join("|");
  useEffect(() => {
    const node = scrollerRef.current;
    if (!node || !scrollKey) return;
    node.scrollTop = node.scrollHeight;
  }, [scrollKey]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.metaKey || event.ctrlKey || event.altKey) return;
      if (busy && activeId) {
        event.preventDefault();
        stopLiveRun(activeId);
        return;
      }
      if (draft.trim() || images.length > 0 || files.length > 0) return;
      event.preventDefault();
      void navigate({ to: "/hub" });
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeId, busy, draft, images.length, files.length, navigate]);

  const waitingForApproval = useApprovalWaiting();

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
    const creating = !activeId;
    const threadId = activeId || crypto.randomUUID();
    const threadKind: HistoryKind = creating ? (source === "local" ? "local" : "threads") : activeKind;
    const title = chatLabel(action ? action.userMessage || action.name : text);
    const prior = (watching?.turns ?? turns).filter((turn) => !turn.pending);
    if (creating) {
      shownRef.current = threadId;
      loadedRef.current = threadId;
      loadedKindRef.current = threadKind;
      setActiveId(threadId);
      setActiveKind(threadKind);
      void navigate({ to: "/agent/$conversationId", params: { conversationId: threadId }, replace: true });
    }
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
      guidance,
      modelProfile,
    });
    if (fromQueue === undefined) {
      setDraft("");
      setImages([]);
      setFiles([]);
    }
  }

  const promptQueue = usePromptQueue({
    busy,
    hold: waitingForApproval || opening,
    send: (item) => {
      if (activeId && getLiveRun(activeId)?.phase === "running") return false;
      send(undefined, item.text, item.guidance, { images: item.images, files: item.files });
      return true;
    },
  });
  useEffect(() => {
    promptQueueRef.current = promptQueue;
  }, [promptQueue]);

  function stop() {
    if (activeId) stopLiveRun(activeId);
  }

  function startNew() {
    setHistoryOpen(false);
    if (!conversationId && !activeId) {
      setDraft("");
      setImages([]);
      setNotice("");
      promptQueueRef.current?.clear();
      inputRef.current?.focus();
      return;
    }
    shownRef.current = "";
    loadedRef.current = "";
    loadedKindRef.current = "";
    setActiveId("");
    setTurns([]);
    setDraft("");
    setImages([]);
    setNotice("");
    setOpeningId("");
    setChain({ id: "", environmentId: "" });
    promptQueueRef.current?.clear();
    void navigate({ to: "/agent" });
    inputRef.current?.focus();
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

  const chats = mergeHistory(history.data?.threads ?? [], live);
  const onNewChat = !activeId;
  const groups = historyGroups(chats);

  return (
    <div className="relative h-dvh overflow-hidden">
      <aside
        inert={historyOpen ? undefined : true}
        aria-hidden={!historyOpen}
        className={cn(
          "absolute inset-y-0 left-0 z-30 flex h-dvh w-64 flex-col border-r border-white/10 bg-sidebar/95 shadow-[16px_0_48px_rgba(0,0,0,0.38)] backdrop-blur-2xl transition-[translate,opacity] duration-panel ease-smooth",
          historyOpen ? "translate-x-0 opacity-100" : "pointer-events-none -translate-x-full opacity-0",
        )}
      >
        <div className="flex items-center justify-between px-2 pt-3 pb-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="text-foreground/80 [&_svg]:block"
            aria-label="Hide history"
            aria-expanded={historyOpen}
            onClick={() => setHistoryOpen(false)}
          >
            <PanelLeft />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 gap-1.5 px-2.5 text-muted-foreground [&_svg]:block"
            aria-label="New chat"
            disabled={onNewChat}
            onClick={startNew}
          >
            <SquarePen />
            New chat
          </Button>
        </div>
        <div className="px-2 pb-2">
          <AiActionsLink pendingCount={pendingAiActions} variant="row" />
        </div>
        <nav className="min-h-0 flex-1 overflow-y-auto px-2 pb-2" aria-label="History" aria-busy={source === "loading"}>
          {source === "loading" ? (
            <div className="flex flex-col gap-2 px-3 pt-4">
              <span className="sr-only">Loading history</span>
              {HISTORY_ROWS.map((row) => (
                <Skeleton key={row.id} className={cn("h-7 bg-foreground/8", row.width)} />
              ))}
            </div>
          ) : chats.length === 0 ? (
            <p className="px-3 py-2 text-xs text-muted-foreground">Past chats show up here.</p>
          ) : (
            groups.map((group) => (
              <section key={group.label} className="pt-3">
                <h2 className="px-3 pb-1 text-[11px] font-medium tracking-wide text-[#6e6e73] uppercase">
                  {group.label}
                </h2>
                <ul className="flex flex-col gap-0.5">
                  {group.items.map((chat) => {
                    const working = live.some((run) => run.threadId === chat.id && run.phase === "running");
                    const loadingChat = openingId === chat.id;
                    return (
                      <li key={chat.id}>
                        <Link
                          to="/agent/$conversationId"
                          params={{ conversationId: chat.id }}
                          className={cn(
                            "flex w-full min-w-0 items-center gap-2 rounded-lg px-3 py-1.5 text-left text-sm transition-colors duration-micro ease-smooth",
                            chat.id === shownId
                              ? "bg-foreground/8 text-foreground"
                              : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground",
                          )}
                          aria-current={chat.id === shownId ? "page" : undefined}
                          aria-busy={loadingChat}
                          aria-label={loadingChat ? `${chat.title}, loading` : working ? `${chat.title}, working` : chat.title}
                          onClick={() => setHistoryOpen(false)}
                        >
                          {loadingChat ? (
                            <Loader2 className="size-3.5 shrink-0 animate-spin" />
                          ) : working ? (
                            <span className="size-1.5 shrink-0 animate-pulse rounded-full bg-primary" />
                          ) : null}
                          <span className="truncate">{chat.title}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))
          )}
        </nav>
      </aside>
      <button
        type="button"
        className={cn(
          "absolute inset-0 z-20 bg-[#07080c]/35 backdrop-blur-[1px] transition-opacity duration-panel ease-smooth",
          historyOpen ? "opacity-100" : "pointer-events-none opacity-0",
        )}
        aria-hidden={!historyOpen}
        tabIndex={historyOpen ? 0 : -1}
        aria-label="Hide history"
        onClick={() => setHistoryOpen(false)}
      />
      <div
        className={cn(
          "relative grid min-w-0 flex-1 overflow-hidden bg-[#e8edf2] transition-[grid-template-rows] duration-panel ease-smooth dark:bg-[#121418]",
          empty ? "h-dvh grid-rows-[1fr_auto_1fr]" : "h-dvh grid-rows-[minmax(0,1fr)_auto_0fr]",
        )}
      >
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute -top-32 -left-16 h-[28rem] w-[28rem] rounded-full bg-[#7aa2ff]/35 blur-3xl dark:bg-[#3d6dff]/30" />
          <div className="absolute top-1/3 right-[-6rem] h-[22rem] w-[22rem] rounded-full bg-[#d7b4ff]/40 blur-3xl dark:bg-[#7a4dff]/25" />
          <div className="absolute bottom-[-8rem] left-1/4 h-[26rem] w-[36rem] rounded-full bg-[#ffd0a8]/50 blur-3xl dark:bg-[#ff8a4a]/20" />
        </div>
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 z-10 h-[calc(5.25rem+env(safe-area-inset-top))] bg-gradient-to-b from-[#e8edf2]/90 via-[#e8edf2]/55 to-transparent backdrop-blur-2xl [mask-image:linear-gradient(to_bottom,#000_38%,transparent)] dark:from-[#121418]/88 dark:via-[#121418]/50"
        />
        <header className="pointer-events-none absolute inset-x-0 top-0 z-40 flex items-center justify-between gap-3 px-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className={cn(
              "pointer-events-auto text-foreground/80 transition-[opacity,translate] duration-micro ease-smooth [&_svg]:block",
              historyOpen ? "pointer-events-none -translate-x-1 opacity-0" : "translate-x-0 opacity-100",
            )}
            aria-label="Show history"
            aria-expanded={historyOpen}
            aria-hidden={historyOpen}
            tabIndex={historyOpen ? -1 : 0}
            onClick={() => setHistoryOpen(true)}
          >
            <PanelLeft />
          </Button>
          <div className="pointer-events-auto flex items-center gap-1">
            <AiActionsLink pendingCount={pendingAiActions} />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 gap-1.5 px-2.5 text-muted-foreground [&_svg]:block"
              aria-label="New chat"
              disabled={onNewChat}
              onClick={startNew}
            >
              <SquarePen />
              New chat
            </Button>
            <Link
              to="/hub"
              className={cn(
                buttonVariants({ variant: "ghost", size: "sm" }),
                "h-8 gap-2 px-2.5 text-muted-foreground [&_svg]:block",
              )}
            >
              <ArrowLeft />
              Back to Convene
            </Link>
          </div>
        </header>

        <div ref={scrollerRef} className="min-h-0 overflow-y-auto">
          <div
            className={cn(
              "mx-auto flex w-full max-w-[740px] flex-col gap-6 px-4 pb-8",
              empty ? "pt-4" : "pt-[calc(4.25rem+env(safe-area-inset-top))]",
            )}
          >
            {opening ? (
              <ChatLoading />
            ) : (
              <AgentTurnList
                turns={shownTurns}
                people={people}
                onAction={(action) => void send(action)}
                onFollowup={(prompt) => void send(undefined, prompt)}
                onApproval={(decision) => {
                  if (busy) holdApprovalDecision(decision);
                  else send(undefined, decision.text, decision.guidance);
                }}
              />
            )}
          </div>
        </div>

        <div className={cn("mx-auto w-full max-w-[740px] px-4", promptQueue.queue.length > 0 && "pb-2")}>
          <PromptQueue items={promptQueue.queue} onRemove={promptQueue.remove} onMove={promptQueue.move} />
        </div>
        <AgentComposer
          variant="full"
          className={cn("mx-auto max-w-[740px] px-4", empty ? "" : "pb-4")}
          topSlot={
            <AgentModelProfileToggle
              value={modelProfile}
              onChange={setModelProfile}
              locked={modelLocked}
            />
          }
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
          disabled={opening}
          placeholder={
            waitingForApproval ? "Waiting for your approval…" : busy ? "Queue a follow-up…" : "Ask Convene"
          }
          onSubmit={() => void send()}
          onStop={stop}
          queueWhileBusy
          inputRef={inputRef}
        />
      </div>
    </div>
  );
}
