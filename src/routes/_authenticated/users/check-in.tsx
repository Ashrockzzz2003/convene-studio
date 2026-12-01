import { useDebouncedCallback } from "@tanstack/react-pacer";
import { createFileRoute, Link, redirect, useNavigate, useRouter } from "@tanstack/react-router";
import { ArrowLeft, BadgeCheck, Package, RotateCw, SearchX, UserCheck } from "lucide-react";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { DeskAtmosphere, DeskEyebrow } from "@/components/desk/atmosphere";
import { SearchField, SectionLabel } from "@/components/desk/kit";
import { DeskFlags } from "@/components/users/desk-flags";
import { RoleBadge } from "@/components/users/role-badge";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { canRegistrationDeskWrite, needsUsers } from "@/lib/access";
import { ApiError } from "@/lib/api/client";
import { useSession } from "@/lib/auth/session";
import { usePatchRegistrationDesk, useUsersRegistrations } from "@/lib/users/queries";
import { matchesRegistrationSearch } from "@/lib/users/sections";
import type { Registration } from "@/lib/users/types";
import { useDocumentTitle } from "@/lib/use-document-title";
import { cn } from "cn";

const QUEUES = ["check-in", "kit", "on-site", "all"] as const;
type Queue = (typeof QUEUES)[number];

function resolveQueue(raw: Queue | undefined): Queue {
  if (raw === "all") return "on-site";
  return raw ?? "check-in";
}

const searchSchema = z.object({
  q: z.string().optional().catch(undefined),
  queue: z.enum(QUEUES).optional().catch(undefined),
});

export const Route = createFileRoute("/_authenticated/users/check-in")({
  validateSearch: searchSchema,
  beforeLoad: ({ context }) => {
    if (!needsUsers(context.user)) throw redirect({ to: "/home", replace: true });
    if (!canRegistrationDeskWrite(context.user)) {
      throw redirect({ to: "/users", replace: true });
    }
  },
  component: CheckInPage,
});

function CheckInPage() {
  useDocumentTitle("Check-in desk");
  const user = useSession();
  if (!user) return null;
  return <CheckInDesk />;
}

function matchesQueue(person: Registration, queue: Queue) {
  if (queue === "check-in") return !person.present;
  if (queue === "kit") return person.present && !person.kit_issued;
  if (queue === "on-site") return person.present || person.kit_issued;
  return true;
}

function matchesCheckInList(person: Registration, queue: Queue, query: string) {
  const needle = query.trim();
  if (needle) return matchesRegistrationSearch(person, needle);
  return matchesQueue(person, queue);
}

function queueSnapshot(
  done: Registration[],
  queue: Queue,
  query: string,
): string[] {
  return done
    .filter((person) => matchesCheckInList(person, queue, query))
    .toSorted((a, b) => displayName(a.name).localeCompare(displayName(b.name)))
    .map((person) => person.email);
}

function stepDone(person: Registration, queue: Queue) {
  if (queue === "check-in") return person.present;
  if (queue === "kit") return person.kit_issued;
  return person.present && person.kit_issued;
}

function CheckInDesk() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const router = useRouter();
  const queue = resolveQueue(search.queue);
  const [query, setQuery] = useState(search.q ?? "");
  const [pinnedEmails, setPinnedEmails] = useState<string[]>([]);
  const listFilterKey = `${queue}\x00${query.trim().toLowerCase()}`;
  const lastListFilterKey = useRef<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const searchResetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const writeQuery = useDebouncedCallback(
    (value: string) => {
      if (!router.state.location.pathname.startsWith("/users/check-in")) return;
      navigate({ search: (s) => ({ ...s, q: value.trim() || undefined }), replace: true });
    },
    { wait: 300 },
  );
  const regsQuery = useUsersRegistrations();
  const deskPatch = usePatchRegistrationDesk();
  const people = regsQuery.data ?? [];

  const done = useMemo(
    () => people.filter((person) => person.status === "done"),
    [people],
  );

  const counts = useMemo(() => {
    let needCheckIn = 0;
    let needKit = 0;
    let onSite = 0;
    for (const person of done) {
      if (!person.present) needCheckIn += 1;
      else if (!person.kit_issued) needKit += 1;
      if (person.present || person.kit_issued) onSite += 1;
    }
    return { needCheckIn, needKit, onSite };
  }, [done]);

  useEffect(() => {
    const isNewFilter = lastListFilterKey.current !== listFilterKey;
    const needsInitialPin = pinnedEmails.length === 0 && done.length > 0;
    if (!isNewFilter && !needsInitialPin) return;
    lastListFilterKey.current = listFilterKey;
    setPinnedEmails(queueSnapshot(done, queue, query));
  }, [listFilterKey, done, queue, query, pinnedEmails.length]);

  const visible = useMemo(() => {
    const byEmail = new Map(done.map((person) => [person.email, person]));
    return pinnedEmails
      .map((email) => byEmail.get(email))
      .filter((person): person is Registration => Boolean(person));
  }, [pinnedEmails, done]);

  const refreshPinnedList = () => {
    setPinnedEmails(queueSnapshot(done, queue, query));
  };

  useEffect(() => {
    return () => {
      if (searchResetTimer.current) clearTimeout(searchResetTimer.current);
    };
  }, []);

  const scheduleSearchHandoff = () => {
    if (!query.trim()) {
      searchRef.current?.focus();
      return;
    }
    if (searchResetTimer.current) clearTimeout(searchResetTimer.current);
    searchResetTimer.current = setTimeout(() => {
      setQuery("");
      writeQuery("");
      searchRef.current?.focus();
    }, 1200);
  };

  const patchDesk = (body: { email: string; present?: boolean; kit_issued?: boolean }) => {
    void deskPatch
      .mutateAsync(body)
      .then(() => {
        if (body.present === false && body.kit_issued === false) toast.success("Check-in and kit cleared");
        else if (body.present === false) toast.success("Check-in cleared");
        else if (body.kit_issued === false) toast.success("Kit cleared");
        else if (body.present && body.kit_issued) toast.success("Checked in with kit");
        else if (body.present) toast.success("Checked in");
        else if (body.kit_issued) toast.success("Kit issued");
        scheduleSearchHandoff();
      })
      .catch((err: unknown) => {
        toast.error(err instanceof ApiError ? err.message : "Couldn't update desk flags");
      });
  };

  return (
    <div className="relative min-h-[100dvh]">
      <DeskAtmosphere accent="users" />
      <div className="relative mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 py-8 pb-28 sm:px-6">
        <header className="flex flex-col gap-3">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="-ml-2 w-fit text-muted-foreground"
            nativeButton={false}
            render={<Link to="/users" />}
          >
            <ArrowLeft className="size-4" />
            Registrations
          </Button>
          <div>
            <DeskEyebrow accent="users">Desk</DeskEyebrow>
            <h1 className="font-heading text-3xl tracking-tight sm:text-4xl">Check-in</h1>
            <p className="mt-1 text-sm text-foreground/75">
              Cards stay put after you mark them. To undo later, open <span className="font-medium">On site</span>{" "}
              or search by name. Tap Checked in or Kit issued, confirm Undo. Refresh list rebuilds the queue.
            </p>
          </div>
        </header>

        <QueueStats>
          <StatCard
            icon={UserCheck}
            label="Need check-in"
            value={counts.needCheckIn}
            active={queue === "check-in"}
            onClick={() => navigate({ search: (s) => ({ ...s, queue: "check-in" }), replace: true })}
          />
          <StatCard
            icon={Package}
            label="Need kit"
            value={counts.needKit}
            active={queue === "kit"}
            onClick={() => navigate({ search: (s) => ({ ...s, queue: "kit" }), replace: true })}
          />
          <StatCard
            icon={BadgeCheck}
            label="On site"
            value={counts.onSite}
            active={queue === "on-site"}
            onClick={() => navigate({ search: (s) => ({ ...s, queue: "on-site" }), replace: true })}
            className="col-span-2 sm:col-span-1"
          />
        </QueueStats>

        <SearchField
          ref={searchRef}
          label="Find delegate"
          value={query}
          onChange={(value) => {
            setQuery(value);
            writeQuery(value);
          }}
          placeholder="Name, email, or phone…"
          className="h-11 w-full text-base"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <SectionLabel count={regsQuery.isPending ? undefined : visible.length}>
            {queue === "check-in"
              ? "Not checked in"
              : queue === "kit"
                ? "Need kit"
                : queue === "on-site"
                  ? "On site — undo here"
                  : "Everyone"}
          </SectionLabel>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-8 gap-1.5 rounded-lg px-2.5 text-xs text-muted-foreground"
            onClick={refreshPinnedList}
          >
            <RotateCw className="size-3.5" />
            Refresh list
          </Button>
        </div>

        {regsQuery.isPending ? (
          <div className="flex flex-col gap-3">
            <Skeleton className="h-28 rounded-2xl" />
            <Skeleton className="h-28 rounded-2xl" />
          </div>
        ) : visible.length === 0 ? (
          <Empty className="rounded-2xl border bg-card/80">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <SearchX />
              </EmptyMedia>
              <EmptyTitle>{query.trim() ? "No matches" : "Queue empty"}</EmptyTitle>
              <EmptyDescription>
                {query.trim()
                  ? "Try another spelling or clear search."
                  : queue === "check-in"
                    ? "Everyone in this snapshot is checked in."
                    : queue === "kit"
                      ? "No one is waiting for a kit."
                      : queue === "on-site"
                        ? "No one is checked in or has a kit yet."
                        : "No done registrations in the snapshot."}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ul className="flex list-none flex-col gap-3 p-0">
            {visible.map((person) => (
              <li key={person.email}>
                <CheckInCard
                  person={person}
                  queue={queue}
                  pending={deskPatch.isPending && deskPatch.variables?.email === person.email}
                  onPatch={patchDesk}
                  emphasize={
                    queue === "kit" ? "kit" : queue === "on-site" ? "present" : "present"
                  }
                />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function QueueStats({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{children}</div>;
}

function StatCard({
  icon: Icon,
  label,
  value,
  active,
  onClick,
  className,
}: {
  icon: typeof UserCheck;
  label: string;
  value: number;
  active: boolean;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "flex flex-col items-start rounded-2xl border px-3 py-2.5 text-left shadow-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        active
          ? "border-sky-500/50 bg-sky-500/10"
          : "border-border bg-card/80 hover:bg-muted/40",
        className,
      )}
    >
      <Icon className="size-4 text-muted-foreground" />
      <p className="mt-2 font-heading text-2xl tabular-nums leading-none">{value}</p>
      <p className="mt-1 text-[0.65rem] font-medium text-muted-foreground">{label}</p>
    </button>
  );
}

function partialDeskTag(person: Registration) {
  if (person.kit_issued && !person.present) return "Kit pre-issued";
  if (person.present && !person.kit_issued) return "Needs kit";
  return null;
}

function CheckInCard({
  person,
  queue,
  pending,
  onPatch,
  emphasize,
}: {
  person: Registration;
  queue: Queue;
  pending: boolean;
  onPatch: (body: { email: string; present?: boolean; kit_issued?: boolean }) => void;
  emphasize: "present" | "kit";
}) {
  const fullyOnSite = person.present && person.kit_issued;
  const partialTag = partialDeskTag(person);

  return (
    <article
      className={cn(
        "rounded-2xl border bg-card/90 p-3.5 shadow-sm backdrop-blur transition-[border-color,opacity,background-color]",
        fullyOnSite && queue === "on-site" && "border-emerald-500/45 bg-emerald-500/[0.06]",
        fullyOnSite && queue !== "on-site" && "border-emerald-500/50 bg-emerald-500/[0.07] opacity-[0.82]",
        !fullyOnSite && stepDone(person, queue) && queue !== "on-site" && "border-emerald-500/30",
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 className="min-w-0 flex-1 text-lg font-semibold leading-snug">
          {displayName(person.name)}
        </h2>
        {person.category.trim() ? <RoleBadge category={person.category} /> : null}
      </div>
      {partialTag ? (
        <p className="mt-1.5 inline-flex rounded-md border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[0.65rem] font-medium text-amber-950 dark:text-amber-100">
          {partialTag}
        </p>
      ) : null}
      {person.affiliation.trim() ? (
        <p className="mt-1 line-clamp-2 text-pretty text-xs text-foreground/70">
          {person.affiliation.trim()}
        </p>
      ) : null}
      <p className="mt-1.5 truncate text-xs text-muted-foreground">
        {person.email}
        {person.phone ? (
          <>
            <span className="px-1 opacity-50">·</span>
            {person.phone}
          </>
        ) : null}
      </p>
      <div className="mt-3 border-t pt-3">
        <DeskFlags
          person={person}
          canWrite
          pending={pending}
          onPatch={onPatch}
          variant="desk"
          layout="grid"
          emphasize={fullyOnSite ? undefined : emphasize}
        />
      </div>
    </article>
  );
}

function displayName(name: string) {
  return name
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase()
    .replace(/(^|[\s\-'])(\p{L})/gu, (_, boundary: string, letter: string) => {
      return boundary + letter.toLocaleUpperCase();
    });
}