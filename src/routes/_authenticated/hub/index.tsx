import { useDebouncedCallback } from "@tanstack/react-pacer";
import { createFileRoute, redirect, useNavigate, useRouter } from "@tanstack/react-router";
import { cn } from "cn";
import { Building, Plus, RotateCw, Search, SearchX, ShieldAlert, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { z } from "zod";
import { DeskAtmosphere, DeskEyebrow } from "@/components/desk/atmosphere";
import { VenueCard, VenueCardSkeleton } from "@/components/venues/venue-card";
import { VenueFormDialog } from "@/components/venues/venue-form-dialog";
import { VENUE_KIND } from "@/components/venues/venue-kind";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Kbd } from "@/components/ui/kbd";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { canVenueWrite, needsHub, VENUE_ORGS, type VenueOrg } from "@/lib/access";
import { ApiError } from "@/lib/api/client";
import { useSession } from "@/lib/auth/session";
import { displayName, type User } from "@/lib/auth/types";
import { useDocumentTitle } from "@/lib/use-document-title";
import { useVenues } from "@/lib/venues/queries";
import { venueKind } from "@/lib/venues/types";

const searchSchema = z.object({
  q: z.string().optional().catch(undefined),
  kind: z.enum(VENUE_ORGS).optional().catch(undefined),
  hidden: z.boolean().optional().catch(undefined),
});

export const Route = createFileRoute("/_authenticated/hub/")({
  validateSearch: searchSchema,
  beforeLoad: ({ context }) => {
    if (!needsHub(context.user)) throw redirect({ to: "/home", replace: true });
  },
  component: HubPage,
});

function greeting(date = new Date()) {
  const hour = date.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function HubPage() {
  useDocumentTitle("Hub");
  const user = useSession();
  return user ? <HubView user={user} /> : null;
}

function HubView({ user }: { user: User }) {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });

  const writer = canVenueWrite(user);
  const showHidden = writer && !!search.hidden;
  const { venues, isPending, isFetching, error, refetch } = useVenues(user, showHidden);

  const [query, setQuery] = useState(search.q ?? "");
  const [creating, setCreating] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  const router = useRouter();
  const writeQuery = useDebouncedCallback(
    (value: string) => {
      // A trailing write after opening a venue would otherwise navigate back to the Hub.
      if (router.state.location.pathname !== "/hub") return;
      navigate({ search: (s) => ({ ...s, q: value.trim() || undefined }), replace: true });
    },
    { wait: 300 },
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target;
      const typing =
        target instanceof Element &&
        target.closest("input, textarea, select, [contenteditable=true]");
      if (event.key === "/" && !typing && !event.metaKey && !event.ctrlKey) {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const counts = useMemo(() => {
    const byKind = new Map<VenueOrg, number>();
    for (const venue of venues)
      byKind.set(venueKind(venue), (byKind.get(venueKind(venue)) ?? 0) + 1);
    return byKind;
  }, [venues]);

  const needle = query.trim().toLowerCase();
  const visible = venues.filter((venue) => {
    if (search.kind && venueKind(venue) !== search.kind) return false;
    if (!needle) return true;
    return (
      venue.name.toLowerCase().includes(needle) ||
      (venue.description ?? "").toLowerCase().includes(needle) ||
      VENUE_KIND[venueKind(venue)].label.toLowerCase().includes(needle)
    );
  });

  const kindsPresent = VENUE_ORGS.filter((kind) => counts.has(kind));
  const filtered = !!needle || !!search.kind;

  const clearFilters = () => {
    setQuery("");
    writeQuery("");
    navigate({ search: (s) => ({ ...s, q: undefined, kind: undefined }), replace: true });
    searchRef.current?.focus();
  };

  return (
    <div className="relative min-h-[100dvh]">
      <DeskAtmosphere accent="hub" />
      <div className="relative mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1">
          <DeskEyebrow accent="hub" earlyAccess>
            Hub
          </DeskEyebrow>
          <p className="text-sm text-muted-foreground">
            {greeting()}, {displayName(user)}
          </p>
          <h1 className="font-heading text-3xl tracking-tight sm:text-4xl">Venues</h1>
          <p className="max-w-xl text-muted-foreground">
            Every venue in one place. Open one to reach its events, staff, status and posters.
          </p>
        </div>
        {writer ? (
          <Button
            size="lg"
            className="h-11 shrink-0 self-start rounded-full px-5 sm:self-auto"
            onClick={() => setCreating(true)}
          >
            <Plus data-icon="inline-start" />
            New venue
          </Button>
        ) : null}
      </header>

      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <InputGroup className="h-11 rounded-xl bg-surface sm:max-w-md">
            <InputGroupAddon>
              <Search />
            </InputGroupAddon>
            <InputGroupInput
              ref={searchRef}
              type="search"
              aria-label="Search venues"
              placeholder="Search venues"
              enterKeyHint="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                writeQuery(event.target.value);
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape" && query) {
                  event.preventDefault();
                  clearFilters();
                }
              }}
              className="text-base md:text-sm [&::-webkit-search-cancel-button]:hidden"
            />
            <InputGroupAddon align="inline-end">
              {query ? (
                <InputGroupButton size="icon-xs" aria-label="Clear search" onClick={clearFilters}>
                  <X />
                </InputGroupButton>
              ) : (
                <Kbd className="max-sm:hidden">/</Kbd>
              )}
            </InputGroupAddon>
          </InputGroup>

          {writer ? (
            <div className="flex items-center gap-2.5 sm:ml-auto">
              <Switch
                id="show-hidden"
                checked={showHidden}
                onCheckedChange={(checked) =>
                  navigate({
                    search: (s) => ({ ...s, hidden: checked || undefined }),
                    replace: true,
                  })
                }
              />
              <Label htmlFor="show-hidden" className="text-sm font-normal text-muted-foreground">
                Show hidden venues
              </Label>
            </div>
          ) : null}
        </div>

        {kindsPresent.length > 1 ? (
          <fieldset className="-mx-4 flex min-w-0 gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden">
            <legend className="sr-only">Filter by desk</legend>
            <KindChip
              label="All"
              count={venues.length}
              active={!search.kind}
              onClick={() =>
                navigate({ search: (s) => ({ ...s, kind: undefined }), replace: true })
              }
            />
            {kindsPresent.map((kind) => (
              <KindChip
                key={kind}
                label={VENUE_KIND[kind].label}
                dot={VENUE_KIND[kind].dot}
                count={counts.get(kind) ?? 0}
                active={search.kind === kind}
                onClick={() =>
                  navigate({
                    search: (s) => ({ ...s, kind: s.kind === kind ? undefined : kind }),
                    replace: true,
                  })
                }
              />
            ))}
          </fieldset>
        ) : null}
      </div>

      <section aria-label="Venues" aria-busy={isFetching}>
        {isPending ? (
          <VenueGrid>
            {Array.from({ length: 6 }, (_, i) => (
              <VenueCardSkeleton key={i} />
            ))}
          </VenueGrid>
        ) : error ? (
          <LoadError error={error} onRetry={refetch} />
        ) : venues.length === 0 ? (
          <NoVenues writer={writer} showingHidden={showHidden} onCreate={() => setCreating(true)} />
        ) : visible.length === 0 ? (
          <Empty className="rounded-3xl border border-dashed py-14">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <SearchX />
              </EmptyMedia>
              <EmptyTitle>No venues match</EmptyTitle>
              <EmptyDescription>
                {needle ? (
                  <>
                    Nothing matches “{query.trim()}”
                    {search.kind ? ` in ${VENUE_KIND[search.kind].label}` : ""}.
                  </>
                ) : (
                  "No venues in this desk yet."
                )}
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button variant="outline" className="rounded-full" onClick={clearFilters}>
                Clear filters
              </Button>
            </EmptyContent>
          </Empty>
        ) : (
          <>
            <p className="sr-only" aria-live="polite">
              {visible.length} {visible.length === 1 ? "venue" : "venues"}
              {filtered ? " match" : ""}
            </p>
            <VenueGrid>
              {visible.map((venue) => (
                <li key={venue.id} className="animate-in fade-in duration-surface ease-smooth">
                  <VenueCard venue={venue} />
                </li>
              ))}
            </VenueGrid>
          </>
        )}
      </section>

      <VenueFormDialog open={creating} onOpenChange={setCreating} />
      </div>
    </div>
  );
}

function VenueGrid({ children }: { children: React.ReactNode }) {
  return <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">{children}</ul>;
}

function KindChip({
  label,
  count,
  active,
  dot,
  onClick,
}: {
  label: string;
  count: number;
  active: boolean;
  dot?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "flex h-9 shrink-0 items-center gap-2 rounded-full border px-3.5 text-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        active
          ? "border-transparent bg-foreground text-background"
          : "bg-surface text-foreground/80 hover:bg-muted hover:text-foreground",
      )}
    >
      {dot ? <span className={cn("size-2 rounded-full", dot)} /> : null}
      {label}
      <span className={cn("tabular-nums", active ? "text-background/70" : "text-muted-foreground")}>
        {count}
      </span>
    </button>
  );
}

function NoVenues({
  writer,
  showingHidden,
  onCreate,
}: {
  writer: boolean;
  showingHidden: boolean;
  onCreate: () => void;
}) {
  return (
    <Empty className="rounded-3xl border border-dashed py-16">
      <EmptyHeader>
        <EmptyMedia variant="icon" className="size-12 rounded-2xl bg-accent text-accent-foreground">
          <Building className="size-6" />
        </EmptyMedia>
        <EmptyTitle className="text-lg">No venues yet</EmptyTitle>
        <EmptyDescription>
          {writer
            ? showingHidden
              ? "There are no venues, hidden or otherwise. Add the first one to get the Hub going."
              : "Venues are the starting point for everything — events, staff, status and posters hang off them. Add the first one."
            : "A general admin adds venues. Once your desk has one, it'll show up here."}
        </EmptyDescription>
      </EmptyHeader>
      {writer ? (
        <EmptyContent>
          <Button size="lg" className="h-11 rounded-full px-5" onClick={onCreate}>
            <Plus data-icon="inline-start" />
            Create the first venue
          </Button>
        </EmptyContent>
      ) : null}
    </Empty>
  );
}

function LoadError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const forbidden = error instanceof ApiError && error.failure === "forbidden";
  const [retrying, setRetrying] = useState(false);
  return (
    <Empty className="rounded-3xl border border-dashed py-14">
      <EmptyHeader>
        <EmptyMedia variant="icon">{forbidden ? <ShieldAlert /> : <RotateCw />}</EmptyMedia>
        <EmptyTitle>{forbidden ? "You can't see these venues" : "Couldn't load venues"}</EmptyTitle>
        <EmptyDescription>
          {forbidden
            ? "Your desk access may have changed. Ask a desk admin to check your membership."
            : error.message}
        </EmptyDescription>
      </EmptyHeader>
      {!forbidden ? (
        <EmptyContent>
          <Button
            variant="outline"
            className="rounded-full"
            disabled={retrying}
            onClick={async () => {
              setRetrying(true);
              try {
                await onRetry();
              } finally {
                setRetrying(false);
              }
            }}
          >
            <RotateCw data-icon="inline-start" className={cn(retrying && "animate-spin")} />
            Try again
          </Button>
        </EmptyContent>
      ) : null}
    </Empty>
  );
}
