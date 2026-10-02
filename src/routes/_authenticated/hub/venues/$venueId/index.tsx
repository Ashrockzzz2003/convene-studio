import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { cn } from "cn";
import {
  Activity,
  ArrowLeft,
  Check,
  Copy,
  Eye,
  EyeOff,
  Image,
  type LucideIcon,
  Mail,
  MoreHorizontal,
  Pencil,
  ReceiptText,
  RotateCw,
  SearchX,
  ShieldAlert,
  Users,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { VenueEvents } from "@/components/events/venue-events";
import { VenueFormDialog } from "@/components/venues/venue-form-dialog";
import { VENUE_KIND, VenueKindTile } from "@/components/venues/venue-kind";
import { can, canProcurementWrite, canVenueWrite, needsHub, slugForOrgId } from "@/lib/access";
import { ApiError } from "@/lib/api/client";
import { useSession } from "@/lib/auth/session";
import type { User } from "@/lib/auth/types";
import { formatDateTime, formatRelative } from "@/lib/format";
import { useDocumentTitle } from "@/lib/use-document-title";
import { useSetVenueHidden, useVenue } from "@/lib/venues/queries";
import { type Venue, venueKind } from "@/lib/venues/types";

export const Route = createFileRoute("/_authenticated/hub/venues/$venueId/")({
  beforeLoad: ({ context }) => {
    if (!needsHub(context.user)) throw redirect({ to: "/home", replace: true });
  },
  component: VenuePage,
});

function VenuePage() {
  const user = useSession();
  const { venueId } = Route.useParams();
  const venue = useVenue(venueId);
  useDocumentTitle(venue.data?.name ?? "Venue");

  if (!user) return null;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
      <Link
        to="/hub"
        className="-ml-2 flex w-fit items-center gap-1.5 rounded-full px-2 py-1 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Hub
      </Link>

      {venue.isPending ? (
        <VenueSkeleton />
      ) : venue.error ? (
        <VenueError error={venue.error} onRetry={() => venue.refetch()} />
      ) : (
        <VenueView user={user} venue={venue.data} />
      )}
    </div>
  );
}

function VenueView({ user, venue }: { user: User; venue: Venue }) {
  const kind = venueKind(venue);
  const writer = canVenueWrite(user);
  const [editing, setEditing] = useState(false);
  const [confirmHide, setConfirmHide] = useState(false);
  const setHidden = useSetVenueHidden(venue.id);

  const hide = () =>
    setHidden.mutate(true, {
      onSuccess: () => {
        setConfirmHide(false);
        toast.success(`${venue.name} is hidden`, {
          description: "Desk members won't see it on the Hub.",
          action: { label: "Undo", onClick: () => setHidden.mutate(false) },
        });
      },
      onError: () => toast.error("Couldn't hide the venue. Please try again."),
    });

  const unhide = () =>
    setHidden.mutate(false, {
      onSuccess: () => toast.success(`${venue.name} is visible again`),
      onError: () => toast.error("Couldn't show the venue. Please try again."),
    });

  return (
    <>
      <header className="flex flex-col gap-5 sm:flex-row sm:items-start">
        <VenueKindTile kind={kind} size="lg" className={cn(venue.is_hidden && "opacity-60")} />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            <span className="flex items-center gap-1.5 font-medium text-foreground/80">
              <span className={cn("size-2 rounded-full", VENUE_KIND[kind].dot)} />
              {VENUE_KIND[kind].label} venue
            </span>
            <span title={formatDateTime(venue.updated_at)}>
              Updated {formatRelative(venue.updated_at)}
            </span>
          </div>
          <h1 className="font-heading text-3xl leading-tight tracking-tight text-balance sm:text-4xl">
            {venue.name}
          </h1>
          {venue.description ? (
            <p className="max-w-2xl text-pretty text-muted-foreground">{venue.description}</p>
          ) : writer ? (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="w-fit rounded-sm text-left text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            >
              Add a description so desks know what this venue is for.
            </button>
          ) : null}
        </div>

        {writer ? (
          <div className="flex shrink-0 gap-2">
            <Button
              variant="outline"
              className="h-10 rounded-full px-4"
              onClick={() => setEditing(true)}
            >
              <Pencil data-icon="inline-start" />
              Edit
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="outline"
                    size="icon"
                    className="size-10 rounded-full"
                    aria-label="More actions"
                  />
                }
              >
                <MoreHorizontal />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                {venue.is_hidden ? (
                  <DropdownMenuItem onClick={unhide}>
                    <Eye /> Show on Hub
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem variant="destructive" onClick={() => setConfirmHide(true)}>
                    <EyeOff /> Hide venue
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ) : null}
      </header>

      {venue.is_hidden ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-dashed bg-muted/40 p-4 sm:flex-row sm:items-center">
          <EyeOff className="size-5 shrink-0 text-muted-foreground" />
          <div className="flex-1 text-sm">
            <p className="font-medium">This venue is hidden</p>
            <p className="text-muted-foreground">
              Desk members can't see it. Only admins find it under “Show hidden venues”.
            </p>
          </div>
          {writer ? (
            <Button
              variant="outline"
              className="rounded-full"
              disabled={setHidden.isPending}
              onClick={unhide}
            >
              {setHidden.isPending ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <Eye data-icon="inline-start" />
              )}
              Show on Hub
            </Button>
          ) : null}
        </div>
      ) : null}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-10">
        <div className="flex min-w-0 flex-col gap-8">
          {kind === "hall" && can(user, "event.read", venue.org_id) ? (
            <VenueEvents user={user} venue={venue} />
          ) : null}
          <GoTo user={user} venue={venue} />
        </div>
        <Details venue={venue} />
      </div>

      <VenueFormDialog open={editing} onOpenChange={setEditing} venue={venue} />

      <AlertDialog
        open={confirmHide}
        onOpenChange={(open) => !setHidden.isPending && setConfirmHide(open)}
      >
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Hide {venue.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Desk members won't see it on the Hub anymore. Nothing is deleted — you can show it
              again any time.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={setHidden.isPending}>Keep visible</AlertDialogCancel>
            <AlertDialogAction variant="destructive" disabled={setHidden.isPending} onClick={hide}>
              {setHidden.isPending ? <Spinner data-icon="inline-start" /> : null}
              Hide venue
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

interface Door {
  key: string;
  label: string;
  blurb: string;
  icon: LucideIcon;
  to?: "/pr" | "/finance" | "/staff/allotments" | "/status/$targetType/$targetId";
  params?: { targetType: string; targetId: string };
  search?: Record<string, string>;
}

/** Where a venue leads. Destinations without `to` still show as coming soon. */
function GoTo({ user, venue }: { user: User; venue: Venue }) {
  const org = venue.org_id;
  const orgSlug = slugForOrgId(org);
  const doors: Door[] = [
    ...(can(user, "staff.write", org)
      ? [
          {
            key: "staff",
            label: "People",
            blurb: "Who’s on this desk and what they’re working on",
            icon: Users,
            to: "/staff/allotments" as const,
            search: {
              venueId: venue.id,
              ...(orgSlug ? { org: orgSlug } : {}),
            },
          },
        ]
      : []),
    ...(can(user, "status.read", org)
      ? [
          {
            key: "status",
            label: "Status",
            blurb: "Notes and updates as the day unfolds",
            icon: Activity,
            to: "/status/$targetType/$targetId" as const,
            params: { targetType: "venue", targetId: venue.id },
            search: { orgId: org, title: venue.name },
          },
        ]
      : []),
    {
      key: "posters",
      label: "Posters",
      blurb: "Artwork proposed for this venue",
      icon: Image,
      to: "/pr" as const,
      search: { venueId: venue.id },
    },
    ...(can(user, "procurement.read", org) || canProcurementWrite(user)
      ? [
          {
            key: "finance",
            label: "Finance",
            blurb: "Procurements and bills for this venue",
            icon: ReceiptText,
            to: "/finance" as const,
            search: { venueId: venue.id },
          },
        ]
      : []),
    ...(can(user, "notify.read", org)
      ? [{ key: "notify", label: "Notify", blurb: "Email the people involved", icon: Mail }]
      : []),
  ];

  const liveCount = doors.filter((d) => d.to).length;

  return (
    <section aria-labelledby="go-to" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between">
        <h2 id="go-to" className="text-lg font-semibold">
          Go to
        </h2>
        {liveCount < doors.length ? (
          <p className="text-sm text-muted-foreground">More coming to the web soon</p>
        ) : null}
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {doors.map(({ key, label, blurb, icon: Icon, to, params, search }) => (
          <li key={key}>
            {to ? (
              <Link
                to={to}
                params={params}
                search={search}
                className="flex items-start gap-4 rounded-2xl border bg-card p-4 text-card-foreground transition-colors hover:bg-muted/40"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                  <Icon className="size-5" />
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="font-medium">{label}</span>
                  <span className="text-sm text-muted-foreground">{blurb}</span>
                </div>
              </Link>
            ) : (
              <div className="flex items-start gap-4 rounded-2xl border bg-card p-4 text-card-foreground">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                  <Icon className="size-5" />
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{label}</span>
                    <span className="rounded-full bg-muted px-1.5 py-0.5 text-[0.65rem] font-medium tracking-wide text-muted-foreground uppercase">
                      Soon
                    </span>
                  </div>
                  <span className="text-sm text-muted-foreground">{blurb}</span>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Details({ venue }: { venue: Venue }) {
  const kind = venueKind(venue);
  const [copied, setCopied] = useState(false);

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(venue.id);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Couldn't copy to the clipboard.");
    }
  };

  const rows: [string, React.ReactNode][] = [
    ["Owned by", `${VENUE_KIND[kind].label} desk`],
    ["Visibility", venue.is_hidden ? "Hidden from desk members" : "Visible on the Hub"],
    ["Created", formatDateTime(venue.created_at)],
    ["Last updated", formatDateTime(venue.updated_at)],
  ];

  return (
    <aside aria-labelledby="details" className="flex flex-col gap-3">
      <h2 id="details" className="text-lg font-semibold">
        Details
      </h2>
      <dl className="flex flex-col divide-y rounded-2xl border bg-card text-sm">
        {rows.map(([term, value]) => (
          <div key={term} className="flex justify-between gap-4 px-4 py-3">
            <dt className="text-muted-foreground">{term}</dt>
            <dd className="text-right font-medium">{value}</dd>
          </div>
        ))}
        <div className="flex items-center justify-between gap-4 px-4 py-2.5">
          <dt className="text-muted-foreground">Venue ID</dt>
          <dd className="flex min-w-0 items-center gap-1">
            <code className="truncate font-mono text-xs text-muted-foreground">
              {venue.id.slice(0, 8)}…
            </code>
            <Button
              variant="ghost"
              size="icon-sm"
              className="rounded-full"
              aria-label={copied ? "Copied" : "Copy venue ID"}
              onClick={copyId}
            >
              {copied ? <Check className="text-success-foreground" /> : <Copy />}
            </Button>
          </dd>
        </div>
      </dl>
    </aside>
  );
}

function VenueSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading venue">
      <div className="flex flex-col gap-5 sm:flex-row">
        <Skeleton className="size-14 rounded-2xl" />
        <div className="flex flex-1 flex-col gap-3">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-9 w-2/3" />
          <Skeleton className="h-4 w-full max-w-xl" />
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:max-w-[calc(100%-340px)]">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-20 rounded-2xl" />
        ))}
      </div>
    </div>
  );
}

function VenueError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const navigate = useNavigate();
  const failure = error instanceof ApiError ? error.failure : "server";
  const notFound = failure === "not-found" || failure === "invalid";
  const forbidden = failure === "forbidden";

  return (
    <Empty className="rounded-3xl border border-dashed py-16">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          {notFound ? <SearchX /> : forbidden ? <ShieldAlert /> : <RotateCw />}
        </EmptyMedia>
        <EmptyTitle>
          {notFound
            ? "Venue not found"
            : forbidden
              ? "You don't have access to this venue"
              : "Couldn't load this venue"}
        </EmptyTitle>
        <EmptyDescription>
          {notFound
            ? "It may have been removed, or the link is wrong."
            : forbidden
              ? "It belongs to a desk you're not part of. Ask that desk's admin if you need in."
              : error.message}
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent className="flex-row justify-center gap-2">
        {!notFound && !forbidden ? (
          <Button variant="outline" className="rounded-full" onClick={onRetry}>
            <RotateCw data-icon="inline-start" />
            Try again
          </Button>
        ) : null}
        <Button className="rounded-full" onClick={() => navigate({ to: "/hub" })}>
          Back to Hub
        </Button>
      </EmptyContent>
    </Empty>
  );
}
