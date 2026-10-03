import { useDebouncedCallback } from "@tanstack/react-pacer";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, redirect, useNavigate, useRouter } from "@tanstack/react-router";
import { ImageIcon, Plus, RotateCw, SearchX, ShieldAlert, X } from "lucide-react";
import { useMemo, useState } from "react";
import { z } from "zod";
import { DeskAtmosphere, DeskEyebrow } from "@/components/desk/atmosphere";
import { HubBackLink } from "@/components/desk/hub-back-link";
import { SearchField, SectionLabel, StatusRail, ToneDot } from "@/components/desk/kit";
import {
  ArtworkThumb,
  PosterMetaLine,
  statusLabel,
  workflowTone,
} from "@/components/pr/bits";
import { CreatePosterDialog } from "@/components/pr/dialogs";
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
import {
  canActOnPosterReview,
  canPosterWrite,
  needsPr,
} from "@/lib/access";
import { ApiError } from "@/lib/api/client";
import { useSession } from "@/lib/auth/session";
import type { User } from "@/lib/auth/types";
import { getEvent } from "@/lib/events/api";
import { eventKeys } from "@/lib/events/queries";
import { placeSearch } from "@/lib/hub-nav";
import { usePosters } from "@/lib/poster/queries";
import {
  audienceTypeLabel,
  deskStats,
  groupPostersByStatus,
  matchesPoster,
  needsPrAdmin,
  posterTypeLabel,
} from "@/lib/poster/sections";
import {
  AUDIENCE_TYPES,
  type AudienceType,
  type Poster,
  POSTER_TYPES,
  type PosterType,
} from "@/lib/poster/types";
import { useDocumentTitle } from "@/lib/use-document-title";
import { venueDetailQuery } from "@/lib/venues/queries";
import { cn } from "cn";

const searchSchema = z.object({
  q: z.string().optional().catch(undefined),
  type: z.enum(POSTER_TYPES).optional().catch(undefined),
  audience: z.enum(AUDIENCE_TYPES).optional().catch(undefined),
  venueId: z.string().optional().catch(undefined),
  eventId: z.string().optional().catch(undefined),
});

export const Route = createFileRoute("/_authenticated/pr/")({
  validateSearch: searchSchema,
  beforeLoad: ({ context }) => {
    if (!needsPr(context.user)) throw redirect({ to: "/home", replace: true });
  },
  component: PrHomePage,
});

function PrHomePage() {
  useDocumentTitle("Design");
  const user = useSession();
  return user ? <PrHome user={user} /> : null;
}

function PrHome({ user }: { user: User }) {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const router = useRouter();
  const canWrite = canPosterWrite(user);
  const typeFilter = search.type as PosterType | undefined;
  const audienceFilter = search.audience as AudienceType | undefined;
  const filters = {
    ...(search.eventId
      ? { eventId: search.eventId }
      : { venueId: search.venueId }),
    q: search.q,
    posterType: typeFilter,
    audienceType: audienceFilter,
  };
  const postersQuery = usePosters(filters);
  const venueQuery = useQuery({
    ...venueDetailQuery(search.venueId ?? ""),
    enabled: !!search.venueId && !search.eventId,
  });
  const eventQuery = useQuery({
    queryKey: eventKeys.detail(search.eventId ?? ""),
    queryFn: ({ signal }) => getEvent(search.eventId!, signal),
    enabled: !!search.eventId,
  });
  const [query, setQuery] = useState(search.q ?? "");
  const [creating, setCreating] = useState(false);

  const filterLabel = search.eventId
    ? eventQuery.data?.name || "this event"
    : search.venueId
      ? venueQuery.data?.name || "this venue"
      : null;

  const writeQuery = useDebouncedCallback(
    (value: string) => {
      if (!router.state.location.pathname.startsWith("/pr")) return;
      navigate({ search: (s) => ({ ...s, q: value.trim() || undefined }), replace: true });
    },
    { wait: 300 },
  );

  const posters = postersQuery.data ?? [];
  // API already applies poster_type / audience_type / q; keep a local pass for soft matching.
  const filtered = useMemo(
    () => posters.filter((p) => matchesPoster(p, search.q ?? "")),
    [posters, search.q],
  );
  const groups = useMemo(() => groupPostersByStatus(filtered), [filtered]);
  const stats = deskStats(posters);

  return (
    <div className="relative min-h-[100dvh]">
      <DeskAtmosphere accent="pr" />
      <div className="relative mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 py-8 pb-28 sm:px-6 lg:py-10">
        <header className="flex flex-col gap-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <HubBackLink
                venueId={search.venueId ?? eventQuery.data?.venue_id}
                eventId={search.eventId}
                className="mb-3"
              />
              <DeskEyebrow accent="pr" earlyAccess>
                Desk
              </DeskEyebrow>
              <h1 className="font-heading text-4xl tracking-tight sm:text-5xl">Design</h1>
              <p className="mt-1 max-w-md text-sm text-pretty text-muted-foreground">
                Artwork under review — banners, ID cards, and standees waiting on a Design admin.
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="shrink-0 rounded-full"
              onClick={() => postersQuery.refetch()}
              disabled={postersQuery.isFetching}
              aria-label="Refresh"
            >
              {postersQuery.isFetching ? <Spinner /> : <RotateCw />}
            </Button>
          </div>

          {!postersQuery.isPending && posters.length > 0 ? (
            <p className="text-sm tabular-nums text-muted-foreground">
              {stats.inReview} in review
              {stats.drafts ? ` · ${stats.drafts} draft${stats.drafts === 1 ? "" : "s"}` : ""}
              {stats.approved ? ` · ${stats.approved} approved` : ""}
            </p>
          ) : null}

          {filterLabel ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border bg-card/80 px-3 py-1 text-xs">
                Showing posters for <span className="font-medium">{filterLabel}</span>
                <button
                  type="button"
                  className="rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                  aria-label="Clear place filter"
                  onClick={() =>
                    navigate({
                      search: (s) => ({ ...s, venueId: undefined, eventId: undefined }),
                      replace: true,
                    })
                  }
                >
                  <X className="size-3.5" />
                </button>
              </span>
            </div>
          ) : null}
        </header>

        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <SearchField
              label="Search posters"
              value={query}
              onChange={(value) => {
                setQuery(value);
                writeQuery(value);
              }}
              placeholder="Search title, venue, type"
              className="flex-1"
            />
            {canWrite ? (
              <Button
                type="button"
                className="rounded-full"
                onClick={() => setCreating(true)}
              >
                <Plus data-icon="inline-start" />
                New poster
              </Button>
            ) : null}
          </div>

          <FilterRow
            label="Type"
            options={POSTER_TYPES.map((type) => ({
              id: type,
              label: posterTypeLabel(type),
            }))}
            selected={typeFilter}
            onSelect={(id) =>
              navigate({
                search: (s) => {
                  const nextType = id === typeFilter ? undefined : (id as PosterType);
                  return {
                    ...s,
                    type: nextType,
                    audience: nextType === "ID_CARD" ? s.audience : undefined,
                  };
                },
                replace: true,
              })
            }
          />

          {typeFilter === "ID_CARD" || audienceFilter ? (
            <FilterRow
              label="Category"
              options={AUDIENCE_TYPES.map((type) => ({
                id: type,
                label: audienceTypeLabel(type),
              }))}
              selected={audienceFilter}
              onSelect={(id) =>
                navigate({
                  search: (s) => ({
                    ...s,
                    type: "ID_CARD",
                    audience: id === audienceFilter ? undefined : (id as AudienceType),
                  }),
                  replace: true,
                })
              }
            />
          ) : null}
        </div>

        {postersQuery.isPending ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Skeleton className="h-56 rounded-3xl" />
            <Skeleton className="h-56 rounded-3xl" />
            <Skeleton className="h-56 rounded-3xl sm:col-span-2 lg:col-span-1" />
          </div>
        ) : postersQuery.error ? (
          <Empty className="rounded-3xl border bg-card/80 backdrop-blur">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ShieldAlert />
              </EmptyMedia>
              <EmptyTitle>
                {postersQuery.error instanceof ApiError &&
                postersQuery.error.failure === "forbidden"
                  ? "No access"
                  : "Couldn't load Design"}
              </EmptyTitle>
              <EmptyDescription>
                {postersQuery.error instanceof ApiError
                  ? postersQuery.error.message
                  : "Try again in a moment."}
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button
                type="button"
                className="rounded-full"
                onClick={() => postersQuery.refetch()}
              >
                Try again
              </Button>
            </EmptyContent>
          </Empty>
        ) : filtered.length === 0 ? (
          <Empty className="rounded-3xl border bg-card/80 backdrop-blur">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                {search.q ? <SearchX /> : <ImageIcon />}
              </EmptyMedia>
              <EmptyTitle>{search.q ? "No matches" : "No posters yet"}</EmptyTitle>
              <EmptyDescription>
                {search.q
                  ? "Try another search."
                  : canWrite
                    ? filterLabel
                      ? `Propose artwork for ${filterLabel}.`
                      : "Propose artwork for a venue or campaign."
                    : "Nothing to show yet."}
              </EmptyDescription>
            </EmptyHeader>
            {canWrite && !search.q ? (
              <EmptyContent>
                <Button type="button" className="rounded-full" onClick={() => setCreating(true)}>
                  New poster
                </Button>
              </EmptyContent>
            ) : null}
          </Empty>
        ) : (
          <div className="flex flex-col gap-6">
            {groups.map((group) => (
              <section key={group.status} className="flex flex-col gap-2">
                <SectionLabel>
                  <span className="inline-flex items-center gap-1.5">
                    <ToneDot tone={group.tone} />
                    {group.label}
                  </span>
                </SectionLabel>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {group.items.map((poster) => (
                    <PosterCard
                      key={poster.id}
                      poster={poster}
                      needsReview={
                        poster.status === "IN_REVIEW" &&
                        canActOnPosterReview(user, poster.reviewers)
                      }
                      place={{
                        venueId: search.venueId ?? eventQuery.data?.venue_id,
                        eventId: search.eventId,
                      }}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>

      <CreatePosterDialog
        open={creating}
        onOpenChange={setCreating}
        venueId={search.venueId ?? eventQuery.data?.venue_id}
        eventId={search.eventId}
      />
    </div>
  );
}

function PosterCard({
  poster,
  needsReview,
  place,
}: {
  poster: Poster;
  needsReview: boolean;
  place: { venueId?: string; eventId?: string };
}) {
  const waitingAdmin = needsPrAdmin(poster) && poster.status === "IN_REVIEW";
  const tone = workflowTone(poster.status, needsReview);
  return (
    <Link
      to="/pr/$posterId"
      params={{ posterId: poster.id }}
      search={placeSearch(place)}
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-3xl border bg-card/90 backdrop-blur transition-colors hover:bg-muted/30",
        needsReview && "border-amber-500/40 bg-amber-500/[0.04]",
      )}
    >
      <StatusRail tone={tone} className="inset-y-auto top-3 left-0 h-10" />
      <div className="relative aspect-[4/3] bg-muted/40">
        <ArtworkThumb
          poster={poster}
          className="size-full rounded-none object-cover ring-0 group-hover:brightness-[0.98]"
        />
        <span className="absolute top-2.5 right-2.5 rounded-full bg-background/90 px-2 py-0.5 text-[0.65rem] font-medium shadow-sm ring-1 ring-border backdrop-blur-sm">
          {statusLabel(poster.status)}
        </span>
      </div>
      <div className="flex min-w-0 flex-col gap-0.5 px-3.5 py-3 pl-5">
        <p className="truncate font-medium text-balance">{poster.title}</p>
        <p className="truncate text-xs text-muted-foreground">
          <PosterMetaLine poster={poster} />
          {waitingAdmin ? " · needs Design admin" : ""}
        </p>
      </div>
    </Link>
  );
}

function FilterRow({
  label,
  options,
  selected,
  onSelect,
}: {
  label: string;
  options: Array<{ id: string; label: string }>;
  selected?: string;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={label}>
      <span className="mr-1 text-[0.65rem] font-medium tracking-wide text-muted-foreground uppercase">
        {label}
      </span>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          onClick={() => onSelect(option.id)}
          className={cn(
            "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
            selected === option.id
              ? "border-foreground bg-foreground text-background"
              : "hover:bg-muted",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
