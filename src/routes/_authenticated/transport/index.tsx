import { useDebouncedCallback } from "@tanstack/react-pacer";
import { createFileRoute, redirect, useNavigate, useRouter } from "@tanstack/react-router";
import { CarFront, Plus, RotateCw, SearchX, ShieldAlert } from "lucide-react";
import { useMemo, useState } from "react";
import { z } from "zod";
import {
  SearchField,
  SectionLabel,
  type StatTile,
  StatTiles,
  type Tone,
} from "@/components/desk/kit";
import { DeskAtmosphere, DeskEyebrow } from "@/components/desk/atmosphere";
import { ProvisionalPasswordDialog } from "@/components/transport/provisional-password-dialog";
import { NoDropCard, TripQueueCard } from "@/components/transport/queue-cards";
import { TransportRequestDialog } from "@/components/transport/request-form-dialog";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { canTransportRequest, needsTransport } from "@/lib/access";
import { ApiError } from "@/lib/api/client";
import { useSession } from "@/lib/auth/session";
import type { User } from "@/lib/auth/types";
import { useTransportList } from "@/lib/transport/queries";
import { isOverdue, sectionQueue, tripClock, tripRelative } from "@/lib/transport/sections";
import type { TransportRequest } from "@/lib/transport/types";
import { useDocumentTitle } from "@/lib/use-document-title";
import { useNow } from "@/lib/use-now";
import { cn } from "cn";

const searchSchema = z.object({
  q: z.string().optional().catch(undefined),
  tab: z.enum(["upcoming", "history"]).optional().catch(undefined),
});

export const Route = createFileRoute("/_authenticated/transport/")({
  validateSearch: searchSchema,
  beforeLoad: ({ context }) => {
    if (!needsTransport(context.user)) throw redirect({ to: "/home", replace: true });
  },
  component: TransportQueuePage,
});

function TransportQueuePage() {
  useDocumentTitle("Transport");
  const user = useSession();
  return user ? <TransportQueue user={user} /> : null;
}

function TransportQueue({ user }: { user: User }) {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const router = useRouter();
  const now = useNow();
  const canCreate = canTransportRequest(user);
  const { data: requests = [], isPending, isFetching, error, refetch } = useTransportList(true);

  const tab = search.tab ?? "upcoming";
  const [query, setQuery] = useState(search.q ?? "");
  const [creating, setCreating] = useState(false);
  const [otp, setOtp] = useState<{ name: string; password: string } | null>(null);

  const writeQuery = useDebouncedCallback(
    (value: string) => {
      if (!router.state.location.pathname.startsWith("/transport")) return;
      navigate({ search: (s) => ({ ...s, q: value.trim() || undefined }), replace: true });
    },
    { wait: 300 },
  );

  const sections = useMemo(
    () => sectionQueue(requests, search.q ?? ""),
    [requests, search.q],
  );

  const upcomingCount =
    sections.needsCab.length + sections.cabAssigned.length + sections.noDrop.length;
  const overdue = sections.needsCab.filter((t) => isOverdue(t.trip, now)).length;
  const nextNeeds = sections.needsCab.find((t) => !isOverdue(t.trip, now));
  const nextAssigned = sections.cabAssigned[0];
  const tiles: StatTile[] = [
    {
      id: "needs",
      label: "Need cab",
      value: sections.needsCab.length,
      tone: overdue > 0 ? "danger" : "attention",
      sub:
        overdue > 0
          ? `${overdue} overdue`
          : nextNeeds
            ? tripRelative(nextNeeds.trip.expected_at, now)
            : "All covered",
      href: sections.needsCab.length ? "#needs" : undefined,
    },
    {
      id: "assigned",
      label: "Assigned",
      value: sections.cabAssigned.length,
      tone: "info",
      sub: nextAssigned ? `Next ${tripClock(nextAssigned.trip.expected_at)}` : "—",
      href: sections.cabAssigned.length ? "#assigned" : undefined,
    },
    {
      id: "nodrop",
      label: "No drop",
      value: sections.noDrop.length,
      tone: "muted",
      sub: sections.noDrop.length ? "Book return" : "—",
      href: sections.noDrop.length ? "#nodrop" : undefined,
    },
  ];

  const forbidden = error instanceof ApiError && error.failure === "forbidden";

  const onCreated = (request: TransportRequest) => {
    if (request.provisional_password) {
      setOtp({ name: request.guest_name, password: request.provisional_password });
    }
    void navigate({ to: "/transport/$requestId", params: { requestId: request.id } });
  };

  return (
    <div className="relative min-h-[100dvh]">
      <DeskAtmosphere accent="transport" />
      <div className="relative mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-8 sm:px-6 lg:py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <DeskEyebrow accent="transport">Transport</DeskEyebrow>
          <h1 className="font-heading text-3xl tracking-tight">Cab desk</h1>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="rounded-full"
            onClick={() => refetch()}
            disabled={isFetching}
            aria-label="Refresh"
          >
            {isFetching ? <Spinner /> : <RotateCw />}
          </Button>
          {canCreate ? (
            <Button
              type="button"
              className="hidden rounded-full lg:inline-flex"
              onClick={() => setCreating(true)}
            >
              <Plus data-icon="inline-start" />
              New
            </Button>
          ) : null}
        </div>
      </div>

      {isPending ? (
        <div className="grid grid-cols-3 gap-2">
          <Skeleton className="h-20 rounded-2xl" />
          <Skeleton className="h-20 rounded-2xl" />
          <Skeleton className="h-20 rounded-2xl" />
        </div>
      ) : !error || requests.length > 0 ? (
        <StatTiles tiles={tiles} />
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Tabs
          value={tab}
          onValueChange={(value) =>
            navigate({
              search: (s) => ({ ...s, tab: value as "upcoming" | "history" }),
              replace: true,
            })
          }
        >
          <TabsList>
            <TabsTrigger value="upcoming">
              Upcoming
              {!isPending ? (
                <span className="ml-1.5 tabular-nums text-muted-foreground">{upcomingCount}</span>
              ) : null}
            </TabsTrigger>
            <TabsTrigger value="history">
              History
              {!isPending ? (
                <span className="ml-1.5 tabular-nums text-muted-foreground">
                  {sections.history.length}
                </span>
              ) : null}
            </TabsTrigger>
          </TabsList>
        </Tabs>
        <SearchField
          value={query}
          onChange={(value) => {
            setQuery(value);
            writeQuery(value);
          }}
          placeholder="Guest, driver, plate…"
          label="Search transport"
          className="min-w-0 flex-1"
        />
      </div>

      {isPending ? (
        <div className="flex flex-col gap-2">
          <Skeleton className="h-16 rounded-2xl" />
          <Skeleton className="h-16 rounded-2xl" />
          <Skeleton className="h-16 rounded-2xl" />
        </div>
      ) : error && requests.length === 0 ? (
        <Empty className="rounded-3xl border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              {forbidden ? <ShieldAlert /> : <CarFront />}
            </EmptyMedia>
            <EmptyTitle>{forbidden ? "No access" : "Couldn't load the queue"}</EmptyTitle>
            <EmptyDescription>
              {forbidden
                ? "You need a transport desk membership to view requests."
                : error instanceof ApiError
                  ? error.message
                  : "Try again in a moment."}
            </EmptyDescription>
          </EmptyHeader>
          {!forbidden ? (
            <EmptyContent>
              <Button type="button" className="rounded-full" onClick={() => refetch()}>
                Try again
              </Button>
            </EmptyContent>
          ) : null}
        </Empty>
      ) : tab === "upcoming" ? (
        upcomingCount === 0 ? (
          <Empty className="rounded-3xl border bg-card">
            <EmptyHeader>
              <EmptyMedia variant="icon">{search.q ? <SearchX /> : <CarFront />}</EmptyMedia>
              <EmptyTitle>{search.q ? "No matches" : "All clear"}</EmptyTitle>
              <EmptyDescription>
                {search.q ? "Try another name, driver or plate." : "No open trips."}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className="flex flex-col gap-5">
            <QueueSection
              id="needs"
              title="Need cab"
              count={sections.needsCab.length}
              tone={overdue > 0 ? "danger" : "attention"}
            >
              {sections.needsCab.map((item) => (
                <TripQueueCard key={item.key} item={item} now={now} />
              ))}
            </QueueSection>
            <QueueSection
              id="assigned"
              title="Assigned"
              count={sections.cabAssigned.length}
              tone="info"
            >
              {sections.cabAssigned.map((item) => (
                <TripQueueCard key={item.key} item={item} now={now} />
              ))}
            </QueueSection>
            <QueueSection
              id="nodrop"
              title="No drop"
              count={sections.noDrop.length}
              tone="muted"
            >
              {sections.noDrop.map((request) => (
                <NoDropCard key={request.id} request={request} now={now} />
              ))}
            </QueueSection>
          </div>
        )
      ) : sections.history.length === 0 ? (
        <Empty className="rounded-3xl border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">{search.q ? <SearchX /> : <CarFront />}</EmptyMedia>
            <EmptyTitle>{search.q ? "No matches" : "No history yet"}</EmptyTitle>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="flex flex-col gap-2">
          {sections.history.map((item) => (
            <TripQueueCard key={item.key} item={item} now={now} />
          ))}
        </div>
      )}

      {canCreate ? (
        <>
          <TransportRequestDialog
            open={creating}
            onOpenChange={setCreating}
            mode={{ kind: "desk-create", onCreated }}
          />
          {otp ? (
            <ProvisionalPasswordDialog
              open
              onOpenChange={(next) => {
                if (!next) setOtp(null);
              }}
              guestName={otp.name}
              password={otp.password}
            />
          ) : null}
          <button
            type="button"
            onClick={() => setCreating(true)}
            className={cn(
              "fixed right-4 bottom-[calc(var(--desk-nav-h,env(safe-area-inset-bottom))+1.25rem)] z-20 flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg lg:hidden",
              "hover:bg-primary/90",
            )}
            aria-label="New request"
          >
            <Plus className="size-6" />
          </button>
        </>
      ) : null}
      </div>
    </div>
  );
}

function QueueSection({
  id,
  title,
  count,
  tone,
  children,
}: {
  id: string;
  title: string;
  count: number;
  tone: Tone;
  children: React.ReactNode;
}) {
  if (count === 0) return null;
  return (
    <section id={id} className="flex scroll-mt-24 flex-col gap-2">
      <SectionLabel count={count} tone={tone}>
        {title}
      </SectionLabel>
      <div className="flex flex-col gap-2">{children}</div>
    </section>
  );
}
