import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { cn } from "cn";
import { ArrowLeft, Check, Copy, CornerDownRight, ImagePlus, Loader2, PanelLeft, RefreshCw, Send, Square, SquarePen } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  consumeRun,
  getLiveRun,
  markPersisted,
  onLiveSettle,
  startLiveRun,
  stopLiveRun,
  useLiveRuns,
  watchServerRuns,
  type LiveTurn,
} from "@/lib/agent/live-runs";
import { AnswerText } from "@/components/agent/answer-text";
import { A2uiView, type AgentAction } from "@/components/agent/a2ui-view";
import { StepTicker } from "@/components/agent/step-ticker";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { hideOpenFence, type AnswerPerson } from "@/lib/agent/answer";
import { splitAnswer } from "@/lib/agent/split-answer";
import { readAgentImage, type AgentImage } from "@/lib/agent/images";
import { listLocalHistory, saveLocalHistory, type StoredTurn } from "@/lib/agent/thread-store";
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

const STARTERS = [
  "Who still hasn't paid?",
  "How much is left in the pool?",
  "Which spends are waiting to go out?",
  "Who doesn't have a room yet?",
];

type HistoryKind = "threads" | "archives" | "open" | "local";

function resolveKind(id: string, history: HistoryPayload | undefined, source: string, userId: string): HistoryKind {
  const found = history?.threads.find((item) => item.id === id);
  if (found) return found.kind;
  if (source === "local" || listLocalHistory(userId, localStorage).some((chat) => chat.id === id)) return "local";
  return "threads";
}

type HistoryEntry = { id: string; kind: HistoryKind; title: string; updatedAt?: string };

export function AgentThread({ userId, conversationId }: { userId: string; conversationId: string }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const history = useQuery({
    queryKey: ["agent-history", userId],
    queryFn: () => loadHistory(userId),
  });
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [images, setImages] = useState<AgentImage[]>([]);
  const [notice, setNotice] = useState("");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [openingId, setOpeningId] = useState(conversationId);
  const [activeId, setActiveId] = useState(conversationId);
  const [activeKind, setActiveKind] = useState<HistoryKind>("threads");
  const [chainState, setChain] = useState({ id: "", environmentId: "" });
  const live = useLiveRuns();
  const shownId = conversationId || activeId;
  const watching = live.find((run) => run.threadId === shownId && !run.consumed);
  const source = history.isPending ? "loading" : (history.data?.source ?? "local");
  const busy = watching?.phase === "running";
  const chain = watching?.chain ?? chainState;
  const shownRef = useRef("");
  const loadedRef = useRef("");
  const loadedKindRef = useRef<HistoryKind | "">("");
  const requestRef = useRef(0);
  const restored = useRef<{ text: string; images: AgentImage[]; notice: string } | null>(null);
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
  const fileRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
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
  const lastAgentId = shownTurns.toReversed().find((turn) => turn.role === "agent" && !turn.pending)?.id;

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => watchServerRuns(), []);

  useEffect(() => {
    for (const run of live) {
      if (run.phase !== "done" || run.persisted) continue;
      const title = run.title || chatLabel(run.turns.find((turn) => turn.role === "user")?.text || "");
      if (run.kind === "local") {
        saveLocalHistory(
          userId,
          {
            id: run.threadId,
            title,
            updatedAt: new Date().toISOString(),
            chain: run.chain,
            turns: run.turns.filter((turn) => !turn.pending).map(toStoredTurn),
          },
          localStorage,
        );
      }
      queryClient.setQueryData(["agent-history", userId], (current: HistoryPayload | undefined) => {
        if (!current) return current;
        const rest = current.threads.filter((item) => item.id !== run.threadId);
        return {
          ...current,
          threads: [
            { id: run.threadId, kind: run.kind, title, updatedAt: new Date().toISOString() },
            ...rest,
          ],
        };
      });
      if (run.kind !== "local") void queryClient.invalidateQueries({ queryKey: ["agent-history", userId] });
      markPersisted(run.threadId);
    }
  }, [live, queryClient, userId]);

  useEffect(() => {
    return onLiveSettle((run) => {
      const onThisChat = run.threadId === activeIdRef.current;
      if (!onThisChat && !run.created) return;
      if (onThisChat) {
        if (run.created) {
          restored.current = {
            text: run.restoreText,
            images: run.restoreImages,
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
      if (draft.trim() || images.length > 0) return;
      event.preventDefault();
      void navigate({ to: "/hub" });
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeId, busy, draft, images.length, navigate]);

  function send(action?: AgentAction, preset?: string) {
    const text = (preset ?? draft).trim();
    if (busy) return;
    if (!action && !text && images.length === 0) return;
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
      images,
      chain,
      action,
    });
    setDraft("");
    setImages([]);
  }

  function stop() {
    if (activeId) stopLiveRun(activeId);
  }

  function startNew() {
    setHistoryOpen(false);
    if (!conversationId && !activeId) {
      setDraft("");
      setImages([]);
      setNotice("");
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
    void navigate({ to: "/agent" });
    inputRef.current?.focus();
  }

  async function attach(list: FileList | null) {
    if (!list) return;
    const room = 4 - images.length;
    if (room <= 0) {
      setNotice("Attach up to four images.");
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    const picked = [...list].slice(0, room);
    if (list.length > room) setNotice("Attach up to four images.");
    const read = await Promise.all(picked.map((file) => readAgentImage(file)));
    const accepted: AgentImage[] = [];
    for (const image of read) {
      if ("error" in image) {
        setNotice(image.error);
        continue;
      }
      accepted.push(image);
    }
    if (accepted.length > 0 && list.length <= room) setNotice("");
    setImages([...images, ...accepted]);
    if (fileRef.current) fileRef.current.value = "";
  }

  const chats = mergeHistory(history.data?.threads ?? [], live);
  const onNewChat = !activeId;
  const groups = historyGroups(chats);
  const canSend = Boolean(draft.trim() || images.length > 0);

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
        <div className={cn("mx-auto flex w-full max-w-[740px] flex-col gap-6 px-4 pb-8", empty ? "pt-4" : "pt-[calc(4.25rem+env(safe-area-inset-top))]")}>
          {opening ? <ChatLoading /> : shownTurns.map((turn) =>
            turn.role === "user" ? (
              <p
                key={turn.id}
                className="ml-auto w-fit max-w-[85%] rounded-2xl border border-foreground/10 bg-foreground/6 px-3.5 py-2 text-sm shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
              >
                {turn.text}
                {turn.images.length > 0 ? (
                  <span className="mt-2 flex flex-wrap gap-2">
                    {turn.images.map((image) => (
                      <img
                        key={image.data.slice(0, 32)}
                        src={`data:${image.mime_type};base64,${image.data}`}
                        alt=""
                        className="max-h-40 rounded-lg"
                      />
                    ))}
                  </span>
                ) : null}
              </p>
            ) : (
              <AgentAnswer
                key={turn.id}
                turn={turn}
                people={people}
                showFollowups={turn.id === lastAgentId}
                onAction={(action) => void send(action)}
                onFollowup={(prompt) => void send(undefined, prompt)}
                onRegenerate={
                  turn.pending
                    ? undefined
                    : () => {
                        const index = shownTurns.findIndex((item) => item.id === turn.id);
                        const asked = shownTurns.slice(0, index).findLast((item) => item.role === "user");
                        if (asked?.text) void send(undefined, asked.text);
                      }
                }
              />
            ),
          )}
        </div>
      </div>

      <form
        className={cn("mx-auto w-full max-w-[740px] px-4", empty ? "" : "pb-4")}
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        {notice ? <p className="mb-2 text-xs text-destructive">{notice}</p> : null}
        <div className="relative rounded-[28px] border border-white/40 bg-white/55 p-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.7),0_12px_32px_rgba(0,0,0,0.12)] backdrop-blur-2xl dark:border-white/15 dark:bg-white/8 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_12px_32px_rgba(0,0,0,0.35)]">
          {images.length > 0 ? (
            <div className="flex flex-wrap gap-2 px-2 pt-1.5 pb-1">
              {images.map((image) => (
                <button
                  key={fileKey(image)}
                  type="button"
                  className="relative"
                  onClick={() =>
                    setImages((current) => current.filter((item) => fileKey(item) !== fileKey(image)))
                  }
                  aria-label="Remove image"
                >
                  <img
                    src={`data:${image.mime_type};base64,${image.data}`}
                    alt=""
                    className="h-14 rounded-xl"
                  />
                </button>
              ))}
            </div>
          ) : null}
          <div className="flex items-center gap-1">
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            multiple
            className="sr-only"
            onChange={(event) => void attach(event.currentTarget.files)}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="rounded-full [&_svg]:block"
            aria-label="Attach images"
            disabled={busy || opening}
            onClick={() => fileRef.current?.click()}
          >
            <ImagePlus />
          </Button>
          <Textarea
            ref={inputRef}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Ask Convene"
            disabled={busy || opening}
            rows={1}
            className="max-h-32 min-h-8 flex-1 resize-none border-0 bg-transparent px-1 py-1.5 leading-5 shadow-none focus-visible:border-transparent focus-visible:ring-0 dark:bg-transparent"
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                void send();
              }
            }}
          />
          {busy ? (
            <Button
              type="button"
              size="icon"
              className="rounded-full [&_svg]:block"
              aria-label="Stop"
              onClick={stop}
            >
              <Square className="fill-current" />
            </Button>
          ) : (
            <Button
              type="submit"
              size="icon"
              className={cn(
                "rounded-full transition-colors disabled:opacity-100 [&_svg]:block",
                canSend
                  ? "bg-primary text-primary-foreground hover:bg-primary/90"
                  : "bg-foreground/10 text-foreground/35 hover:bg-foreground/10",
              )}
              aria-label="Send"
              disabled={!canSend}
            >
              <Send />
            </Button>
          )}
          </div>
        </div>
      </form>

      <div className={cn("flex items-start justify-center overflow-hidden", empty ? "px-4 pt-3" : "p-0")}>
        {empty ? (
          <div className="flex flex-wrap items-center justify-center gap-2">
            {STARTERS.map((starter) => (
              <button
                key={starter}
                type="button"
                className="inline-flex h-8 shrink-0 items-center rounded-full px-3.5 text-sm leading-none text-muted-foreground hover:bg-muted hover:text-foreground"
                onClick={() => void send(undefined, starter)}
              >
                {starter}
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </div>
    </div>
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

function ChatLoading() {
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

function ReplyLoading() {
  return (
    <div className="flex flex-col gap-2" aria-busy="true" aria-live="polite">
      <span className="sr-only">Writing a reply</span>
      <Skeleton className="h-4 w-full bg-foreground/8" />
      <Skeleton className="h-4 w-10/12 bg-foreground/8" />
      <Skeleton className="h-4 w-7/12 bg-foreground/8" />
    </div>
  );
}

function AgentAnswer({
  turn,
  people,
  showFollowups,
  onAction,
  onFollowup,
  onRegenerate,
}: {
  turn: Turn;
  people: AnswerPerson[];
  showFollowups: boolean;
  onAction: (action: AgentAction) => void;
  onFollowup: (prompt: string) => void;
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
  const [copied, setCopied] = useState(false);
  const copiedTimer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copiedTimer.current != null) window.clearTimeout(copiedTimer.current);
    };
  }, []);

  return (
    <article className="group/answer flex flex-col gap-3">
      <StepTicker steps={turn.steps} pending={!!turn.pending} />
      {turn.pending && !text ? <ReplyLoading /> : null}
      {text ? <AnswerText text={text} people={people} /> : null}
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
      {showFollowups && followups.length > 0 ? (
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

async function loadHistory(userId: string): Promise<HistoryPayload> {
  try {
    const response = await agentFetch("/agent/history");
    const payload = response.ok ? ((await response.json()) as HistoryPayload) : null;
    if (payload?.configured && Array.isArray(payload.threads)) {
      return { source: "remote", threads: payload.threads };
    }
  } catch {
    // The browser copy is the fallback when Firestore is not configured.
  }
  return {
    source: "local",
    threads: listLocalHistory(userId, localStorage).map((chat) => ({
      id: chat.id,
      kind: "local" as const,
      title: chat.title,
      updatedAt: chat.updatedAt,
    })),
  };
}

type HistoryPayload = {
  configured?: boolean;
  source: "remote" | "local";
  threads: HistoryEntry[];
};

type ThreadPayload = {
  configured?: boolean;
  chain?: { id?: string };
  turns?: StoredTurn[];
};

function mergeHistory(chats: HistoryEntry[], live: { threadId: string; kind: HistoryKind; title: string; phase: string; updatedAt: number }[]) {
  const running = live.filter((run) => run.phase === "running");
  const extras: HistoryEntry[] = running
    .filter((run) => !chats.some((chat) => chat.id === run.threadId))
    .map((run) => ({
      id: run.threadId,
      kind: run.kind,
      title: run.title,
      updatedAt: new Date(run.updatedAt).toISOString(),
    }));
  return [...extras, ...chats];
}

function historyGroups(chats: HistoryEntry[]) {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const today = start.getTime();
  const yesterday = today - 86_400_000;
  const week = today - 7 * 86_400_000;
  const todayItems: HistoryEntry[] = [];
  const yesterdayItems: HistoryEntry[] = [];
  const weekItems: HistoryEntry[] = [];
  const olderItems: HistoryEntry[] = [];
  for (const chat of chats) {
    const time = Date.parse(chat.updatedAt || "");
    if (!Number.isFinite(time) || time >= today) todayItems.push(chat);
    else if (time >= yesterday) yesterdayItems.push(chat);
    else if (time >= week) weekItems.push(chat);
    else olderItems.push(chat);
  }
  return [
    { label: "Today", items: todayItems },
    { label: "Yesterday", items: yesterdayItems },
    { label: "Previous 7 days", items: weekItems },
    { label: "Older", items: olderItems },
  ].filter((group) => group.items.length > 0);
}

function chatLabel(value: string) {
  const line = value.replace(/\s+/g, " ").trim();
  return (line || "New chat").slice(0, 72);
}

function toTurn(turn: StoredTurn): Turn {
  return { ...turn, images: [], files: turn.files ?? [], pending: false };
}

function toStoredTurn(turn: Turn): StoredTurn {
  return {
    id: turn.id,
    role: turn.role,
    text: turn.text,
    a2ui: turn.a2ui,
    steps: turn.steps.map((step) => ({ ...step, state: "done" as const })),
    followups: turn.followups,
    files: turn.files,
  };
}

function fileKey(file: { data: string; mime_type: string }) {
  return `${file.mime_type}:${file.data.length}:${file.data.slice(0, 24)}:${file.data.slice(-12)}`;
}
