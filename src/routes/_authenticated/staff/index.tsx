import { useDebouncedCallback } from "@tanstack/react-pacer";
import { createFileRoute, Link, redirect, useNavigate, useRouter } from "@tanstack/react-router";
import { ArrowLeft, ChevronRight, Copy, KeyRound, Mail, Pencil, Plus, RotateCw, Search, SearchX, ShieldAlert, SlidersHorizontal, Users, X } from "lucide-react";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { DeskAtmosphere, DeskEyebrow } from "@/components/desk/atmosphere";
import { StaffMemberDialog } from "@/components/staff/member-dialog";
import { NewPersonPanel } from "@/components/staff/new-person-panel";
import { PersonInspector } from "@/components/staff/person-inspector";
import { Kbd } from "@/components/ui/kbd";
import { ProvisionalPasswordDialog } from "@/components/transport/provisional-password-dialog";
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
import { canStaffWriteAnywhere, type OrgSlug } from "@/lib/access";
import { ApiError } from "@/lib/api/client";
import { useSession } from "@/lib/auth/session";
import { labelForPerson } from "@/lib/auth/types";
import type { User } from "@/lib/auth/types";
import { copyText, credentialsMailtoHref, demoCredsFor, formatLoginCredentials } from "@/lib/staff/credentials";
import { useStaffList } from "@/lib/staff/queries";
import {
  categoryLabel,
  conferenceRoleLabel,
  deskName,
  matchesStaff,
  membershipsOf,
  orgsPresent,
  staffCategory,
  type StaffCategory,
  uniqueStaffByEmail,
} from "@/lib/staff/sections";
import {
  CONFERENCE_ROLES,
  type ConferenceRole,
  type StaffUser,
} from "@/lib/staff/types";
import { useDocumentTitle } from "@/lib/use-document-title";
import { cn } from "cn";

const searchSchema = z.object({
  q: z.string().optional().catch(undefined),
  type: z
    .enum(["faculty", "student", "industry", "other", "college"])
    .optional()
    .catch(undefined)
    .transform((v) => (v === "college" ? "faculty" : v)),
  role: z.enum(CONFERENCE_ROLES).optional().catch(undefined),
  org: z.string().optional().catch(undefined),
  scope: z.enum(["admins", "desks"]).optional().catch(undefined),
});

export const Route = createFileRoute("/_authenticated/staff/")({
  validateSearch: searchSchema,
  beforeLoad: ({ context }) => {
    if (!canStaffWriteAnywhere(context.user)) throw redirect({ to: "/home", replace: true });
  },
  component: StaffPage,
});

function StaffPage() {
  useDocumentTitle("Directory");
  const user = useSession();
  return user ? <StaffDirectory user={user} /> : null;
}

function StaffDirectory({ user }: { user: User }) {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const router = useRouter();
  const canWrite = canStaffWriteAnywhere(user);
  const { data: people = [], isPending, isFetching, error, refetch } = useStaffList(
    search.q,
    true,
  );

  const [query, setQuery] = useState(search.q ?? "");
  const [editing, setEditing] = useState<StaffUser | null>(null);
  const [creating, setCreating] = useState(false);
  const [selectedEmail, setSelectedEmail] = useState<string | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const openNew = () => {
    setEditing(null);
    setSelectedEmail(null);
    setCreating(true);
  };

  const [provision, setProvision] = useState<{
    name: string;
    email: string;
    password: string;
    demo: boolean;
  } | null>(null);

  const writeQuery = useDebouncedCallback(
    (value: string) => {
      if (!router.state.location.pathname.startsWith("/staff")) return;
      navigate({ search: (s) => ({ ...s, q: value.trim() || undefined }), replace: true });
    },
    { wait: 300 },
  );

  const typeFilter = search.type as StaffCategory | undefined;
  const roleFilter = search.role as ConferenceRole | undefined;
  const orgFilter = (search.org as OrgSlug | undefined) || undefined;
  const directory = useMemo(() => uniqueStaffByEmail(people), [people]);

  const facetBase = useMemo(() => {
    let list = directory.filter((p) => matchesStaff(p, search.q ?? ""));
    if (search.scope === "admins") {
      list = list.filter(isDirectoryAdmin);
    }
    if (search.scope === "desks") {
      list = list.filter((p) => membershipsOf(p).length > 0);
    }
    return list;
  }, [directory, search.q, search.scope]);

  const facetCounts = useMemo(() => countFacets(facetBase), [facetBase]);

  const filtered = useMemo(() => {
    let list = facetBase;
    if (typeFilter) list = list.filter((p) => staffCategory(p) === typeFilter);
    if (roleFilter) list = list.filter((p) => p.conference_role === roleFilter);
    if (orgFilter) {
      list = list.filter((p) => membershipsOf(p).some((membership) => membership.orgSlug === orgFilter));
    }
    return list.toSorted((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
  }, [facetBase, typeFilter, roleFilter, orgFilter]);

  const groups = useMemo(() => {
    const admins = filtered.filter(isDirectoryAdmin);
    const members = filtered.filter((person) => !isDirectoryAdmin(person));
    return [
      admins.length ? { key: "admins", title: "Admins", people: admins } : null,
      members.length ? { key: "members", title: "Members", people: members } : null,
    ].filter((group) => group !== null);
  }, [filtered]);
  const ordered = useMemo(() => groups.flatMap((group) => group.people), [groups]);

  const selected = ordered.find((person) => person.email.trim().toLowerCase() === selectedEmail) ?? null;
  const visible = filtered.length;
  const orgOptions = orgsPresent(directory);
  const narrowed = Boolean(search.q || typeFilter || roleFilter || orgFilter || search.scope);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target;
      const typing =
        target instanceof Element && target.closest("input, textarea, select, [contenteditable=true]");
      if (event.key === "/" && !typing && !event.metaKey && !event.ctrlKey) {
        event.preventDefault();
        searchRef.current?.focus();
      }
      if (!selectedEmail || typing) return;
      if (event.key === "Escape") {
        setSelectedEmail(null);
        return;
      }
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      event.preventDefault();
      const index = ordered.findIndex((person) => person.email.trim().toLowerCase() === selectedEmail);
      const next = ordered[event.key === "ArrowDown" ? index + 1 : index - 1];
      if (next) setSelectedEmail(next.email.trim().toLowerCase());
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ordered, selectedEmail]);

  const adminCount = directory.filter(isDirectoryAdmin).length;

  const scopeCards = [
    {
      id: undefined,
      label: "People",
      value: directory.length,
      sub: !search.scope && visible !== directory.length ? `${visible} showing` : "In your directory",
      dot: "bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.75)]",
      border: "border-sky-400/80",
      glow: "rgba(56, 189, 248, 0.12)",
    },
    {
      id: "admins" as const,
      label: "Admins",
      value: adminCount,
      sub: "Vertical, general, or super",
      dot: "bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.75)]",
      border: "border-amber-400/80",
      glow: "rgba(251, 191, 36, 0.14)",
    },
    {
      id: "desks" as const,
      label: "Desks",
      value: orgOptions.length,
      sub: search.scope === "desks" ? "People on a desk" : orgOptions.length ? orgOptions.map(deskName).join(" · ") : "None yet",
      dot: "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)]",
      border: "border-emerald-400/80",
      glow: "rgba(52, 211, 153, 0.14)",
    },
  ];

  const tokens = [
    typeFilter ? { kind: "type" as const, label: categoryLabel(typeFilter) } : null,
    roleFilter ? { kind: "role" as const, label: conferenceRoleLabel(roleFilter) } : null,
    orgFilter ? { kind: "org" as const, label: deskName(orgFilter) } : null,
  ].filter((token): token is { kind: "type" | "role" | "org"; label: string } => !!token);

  const prefix = /^(role|type|desk)\s*:\s*(.*)$/i.exec(query.trim());
  const suggestionsOpen = filterOpen || (searchFocused && !!prefix);

  const clearFilters = () => {
    navigate({
      search: (current) => ({ ...current, type: undefined, role: undefined, org: undefined }),
      replace: true,
    });
  };

  const forbidden = error instanceof ApiError && error.failure === "forbidden";

  return (
    <div className="relative min-h-[100dvh]">
      <DeskAtmosphere accent="staff" />
      <div className="relative mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-8 pb-28 sm:px-6 lg:py-10">
      <nav className="flex items-center gap-1 text-sm text-muted-foreground">
        <Link to="/home" className="inline-flex items-center gap-1.5 hover:text-foreground">
          <ArrowLeft className="size-4" />
          Back
        </Link>
      </nav>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <DeskEyebrow accent="staff" earlyAccess>
            People
          </DeskEyebrow>
          <h1 className="font-heading text-3xl tracking-tight">Directory</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Org accounts and memberships. For venue work, open People from Hub.
          </p>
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
          {canWrite ? (
            <Button type="button" className="rounded-full" onClick={openNew}>
              <Plus data-icon="inline-start" />
              New
            </Button>
          ) : null}
        </div>
      </div>

      {!isPending && !error ? (
        <div className="grid grid-cols-3 gap-2">
          {scopeCards.map((card) => {
            const active = (search.scope ?? undefined) === card.id;
            return (
              <button
                key={card.label}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  navigate({
                    search: (s) => ({ ...s, scope: active ? undefined : card.id }),
                    replace: true,
                  })
                }
                className={cn(
                  "relative flex min-w-0 flex-col gap-1 overflow-hidden rounded-2xl border px-3.5 py-3 text-left",
                  "bg-card/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]",
                  active ? card.border : "border-foreground/10",
                )}
              >
                {active ? (
                  <span
                    aria-hidden
                    className="pointer-events-none absolute inset-0"
                    style={{ background: `radial-gradient(circle at top left, ${card.glow}, transparent 70%)` }}
                  />
                ) : null}
                <span className="relative flex items-center gap-1.5 truncate text-[0.7rem] font-medium tracking-wide text-muted-foreground uppercase">
                  <span className={cn("size-1.5 shrink-0 rounded-full", card.dot)} aria-hidden />
                  {card.label}
                </span>
                <span className="relative font-heading text-2xl tracking-tight tabular-nums">{card.value}</span>
                <span className="relative truncate text-xs text-muted-foreground">{card.sub}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      <div className="flex flex-col gap-2">
      <div
        className="relative"
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
            setSearchFocused(false);
            setFilterOpen(false);
          }
        }}
      >
        <div className="flex items-center gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-2xl border border-foreground/10 bg-card/80 px-2 py-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-[20px]">
          <Search className="ml-1 size-4 shrink-0 text-muted-foreground" />
          <input
            ref={searchRef}
            value={query}
            aria-label="Search people"
            placeholder="Name, email, phone, or role:"
            className="h-8 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            onFocus={() => setSearchFocused(true)}
            onChange={(event) => {
              setQuery(event.target.value);
              writeQuery(event.target.value);
              setSearchFocused(true);
            }}
          />
          {query ? null : <Kbd>/</Kbd>}
        </div>
          <button
            type="button"
            aria-expanded={filterOpen}
            className={cn(
              "inline-flex h-11 shrink-0 items-center gap-1.5 rounded-2xl border bg-card/80 px-3 text-sm shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-[20px]",
              tokens.length
                ? "border-sky-400/70 bg-sky-500/10 text-sky-800 dark:text-sky-200"
                : "border-foreground/10 text-muted-foreground hover:bg-foreground/[0.04] hover:text-foreground",
              filterOpen && !tokens.length && "bg-foreground/[0.06] text-foreground",
            )}
            onClick={() => setFilterOpen((open) => !open)}
          >
            <SlidersHorizontal className="size-3.5" />
            Filter{tokens.length ? ` (${tokens.length})` : ""}
          </button>
        </div>
        {suggestionsOpen ? (
          <FilterMenu
            prefix={prefix?.[1]?.toLowerCase()}
            needle={(prefix?.[2] ?? "").trim().toLowerCase()}
            typeFilter={typeFilter}
            roleFilter={roleFilter}
            orgFilter={orgFilter}
            desks={orgOptions}
            counts={facetCounts}
            onReset={tokens.length ? clearFilters : undefined}
            onPick={(kind, id) => {
              navigate({
                search: (current) => ({
                  ...current,
                  type: kind === "type" ? (current.type === id ? undefined : (id as StaffCategory)) : current.type,
                  role: kind === "role" ? (current.role === id ? undefined : (id as ConferenceRole)) : current.role,
                  org: kind === "org" ? (current.org === id ? undefined : id) : current.org,
                }),
                replace: true,
              });
              if (prefix) {
                setQuery("");
                writeQuery("");
                setFilterOpen(false);
                setSearchFocused(false);
                searchRef.current?.blur();
              }
            }}
          />
        ) : null}
      </div>
      {tokens.length ? (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-muted-foreground">Filtered by</span>
          {tokens.map((token) => (
            <button
              key={token.kind}
              type="button"
              className="inline-flex items-center gap-1 rounded-full border border-foreground/10 bg-card/80 px-2 py-0.5"
              onClick={() =>
                navigate({
                  search: (current) => ({
                    ...current,
                    type: token.kind === "type" ? undefined : current.type,
                    role: token.kind === "role" ? undefined : current.role,
                    org: token.kind === "org" ? undefined : current.org,
                  }),
                  replace: true,
                })
              }
            >
              {token.kind === "role" ? "Role" : token.kind === "type" ? "Type" : "Desk"}: {token.label}
              <X className="size-3 text-muted-foreground" />
              <span className="sr-only">Remove {token.label}</span>
            </button>
          ))}
          <button type="button" className="px-1 text-muted-foreground hover:text-foreground" onClick={clearFilters}>
            Clear all
          </button>
        </div>
      ) : null}
      </div>

      {isPending ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-36 rounded-2xl" />
          <Skeleton className="h-36 rounded-2xl" />
          <Skeleton className="h-36 rounded-2xl" />
        </div>
      ) : error && people.length === 0 ? (
        <Empty className="rounded-3xl border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              {forbidden ? <ShieldAlert /> : <Users />}
            </EmptyMedia>
            <EmptyTitle>{forbidden ? "No access" : "Couldn't load people"}</EmptyTitle>
            <EmptyDescription>
              {forbidden
                ? "You need staff.read on a desk to open this."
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
      ) : visible === 0 ? (
        <Empty className="rounded-3xl border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">{narrowed ? <SearchX /> : <Users />}</EmptyMedia>
            <EmptyTitle>{narrowed ? "No matches" : "No people yet"}</EmptyTitle>
            <EmptyDescription>
              {narrowed
                ? "Try another search or clear filters."
                : canWrite
                  ? "Add someone when a desk needs a new account."
                  : null}
            </EmptyDescription>
          </EmptyHeader>
          {canWrite && !narrowed ? (
            <EmptyContent>
              <Button type="button" className="rounded-full" onClick={openNew}>
                New
              </Button>
            </EmptyContent>
          ) : null}
        </Empty>
      ) : (
        <div className="flex flex-col gap-4">
          {groups.map((group) => (
            <section key={group.key} className="flex flex-col gap-2">
              <h2 className="px-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                {group.title}
                <span className="ml-2 tabular-nums">{group.people.length}</span>
              </h2>
              <div className="overflow-hidden rounded-2xl border border-foreground/10 bg-card/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
                {group.people.map((person, index) => (
                  <PersonRow
                    key={person.email.trim().toLowerCase()}
                    person={person}
                    sessionEmail={user.email}
                    canWrite={canWrite}
                    selected={selected?.email === person.email}
                    divided={index > 0}
                    onOpen={() => setSelectedEmail(person.email.trim().toLowerCase())}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {canWrite && creating && !editing ? (
        <NewPersonPanel onClose={() => setCreating(false)} onProvisioned={(info) => setProvision(info)} />
      ) : null}

      {canWrite && editing ? (
        <StaffMemberDialog
          open={creating}
          onOpenChange={(open) => {
            setCreating(open);
            if (!open) setEditing(null);
          }}
          editing={editing}
          onProvisioned={(info) => setProvision(info)}
        />
      ) : null}

      {canWrite ? (
        <button
          type="button"
          onClick={openNew}
          className={cn(
            "fixed right-4 bottom-[calc(var(--desk-nav-h,env(safe-area-inset-bottom))+1.25rem)] z-20 flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg lg:hidden",
          )}
          aria-label="New person"
        >
          <Plus className="size-6" />
        </button>
      ) : null}

      {selected ? (
        <PersonInspector
          person={selected}
          user={user}
          onClose={() => setSelectedEmail(null)}
          onEditDetails={() => {
            setEditing(selected);
            setCreating(true);
          }}
        />
      ) : null}

      <ProvisionalPasswordDialog
        open={!!provision}
        onOpenChange={(open) => {
          if (!open) setProvision(null);
        }}
        guestName={provision?.name ?? ""}
        password={provision?.password ?? ""}
        email={provision?.email}
        demo={provision?.demo}
      />
      </div>
    </div>
  );
}

const FEATURED_ROLES: readonly ConferenceRole[] = [
  "KEYNOTE_SPEAKER",
  "PAPER_AUTHOR",
  "CONFERENCE_CHAIR",
  "PROGRAM_CHAIR",
  "WORKING_GROUP",
  "WORKSHOP_CHAIR",
  "STEERING_COMMITTEE",
  "POSTERS_CHAIR",
];

const STAFF_TYPE_OPTIONS = [
  { id: "faculty", label: "Faculty" },
  { id: "student", label: "Student" },
  { id: "industry", label: "Industry" },
  { id: "other", label: "Other" },
] as const;

function FilterMenu({
  prefix,
  needle,
  typeFilter,
  roleFilter,
  orgFilter,
  desks,
  counts,
  onReset,
  onPick,
}: {
  prefix?: string;
  needle: string;
  typeFilter?: string;
  roleFilter?: string;
  orgFilter?: string;
  desks: OrgSlug[];
  counts: FacetCounts;
  onReset?: () => void;
  onPick: (kind: "type" | "role" | "org", id: string) => void;
}) {
  const [showAllRoles, setShowAllRoles] = useState(false);
  const show = (kind: string) => !prefix || prefix === kind;
  const matches = (label: string) => !needle || label.toLowerCase().includes(needle);
  const types = STAFF_TYPE_OPTIONS.filter((option) => matches(option.label));
  const roles = CONFERENCE_ROLES.map((role) => ({ id: role, label: conferenceRoleLabel(role) }))
    .filter((option) => matches(option.label))
    .toSorted((a, b) => featuredRank(a.id) - featuredRank(b.id));
  const previewRoles =
    needle || showAllRoles ? roles : roles.filter((role, index) => index < FEATURED_ROLES.length || role.id === roleFilter);
  const hiddenRoles = roles.length - previewRoles.length;
  const deskOptions = desks.map((slug) => ({ id: slug, label: deskName(slug) })).filter((option) => matches(option.label));
  const showType = show("type") && types.length > 0;
  const showRole = show("role") && roles.length > 0;
  const showDesk = show("desk") && deskOptions.length > 0;
  const columns = [showType, showRole, showDesk].filter(Boolean).length;

  return (
    <div className="absolute z-30 mt-2 w-full rounded-2xl border border-white/10 bg-popover/90 p-3 shadow-xl backdrop-blur-[20px]">
      <div className="mb-2 flex items-center justify-between gap-3 px-1">
        <p className="text-sm font-medium">Filter directory</p>
        {onReset ? (
          <button type="button" className="text-xs text-muted-foreground hover:text-foreground" onMouseDown={(event) => event.preventDefault()} onClick={onReset}>
            Reset all
          </button>
        ) : null}
      </div>
      <div
        className={cn(
          "grid items-start gap-3",
          columns === 3 && "md:grid-cols-[minmax(9rem,0.7fr)_minmax(0,1.5fr)_minmax(10rem,0.9fr)]",
          columns === 2 && "md:grid-cols-2",
        )}
      >
        {showType ? (
          <FilterColumn label="Type">
            {types.map((option) => (
              <FilterOption
                key={option.id}
                selected={typeFilter === option.id}
                count={counts.types[option.id] ?? 0}
                onClick={() => onPick("type", option.id)}
              >
                {option.label}
              </FilterOption>
            ))}
          </FilterColumn>
        ) : null}
        {showRole ? (
          <FilterColumn label="Conference role">
            <div className="grid grid-cols-1 gap-0.5 sm:grid-cols-2">
              {previewRoles.map((option) => (
                <FilterOption
                  key={option.id}
                  selected={roleFilter === option.id}
                  count={counts.roles.get(option.id) ?? 0}
                  onClick={() => onPick("role", option.id)}
                >
                  {option.label}
                </FilterOption>
              ))}
            </div>
            {hiddenRoles > 0 ? (
              <button
                type="button"
                className="px-2 py-1 text-left text-xs text-muted-foreground hover:text-foreground"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => setShowAllRoles(true)}
              >
                + {hiddenRoles} more {hiddenRoles === 1 ? "role" : "roles"}
              </button>
            ) : null}
          </FilterColumn>
        ) : null}
        {showDesk ? (
          <FilterColumn label="Desk">
            {deskOptions.map((option) => (
              <FilterOption
                key={option.id}
                selected={orgFilter === option.id}
                count={counts.desks.get(option.id) ?? 0}
                dot={deskDotClass(option.id)}
                onClick={() => onPick("org", option.id)}
              >
                {option.label}
              </FilterOption>
            ))}
          </FilterColumn>
        ) : null}
      </div>
    </div>
  );
}

function FilterColumn({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="px-2 py-1 text-[0.65rem] font-medium tracking-wide text-muted-foreground uppercase">{label}</p>
      {children}
    </div>
  );
}

function FilterOption({
  selected,
  count,
  dot,
  onClick,
  children,
}: {
  selected: boolean;
  count: number;
  dot?: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={cn(
        "flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-foreground/[0.04]",
        selected && "bg-foreground/[0.06]",
      )}
    >
      <span
        aria-hidden
        className={cn("mt-1.5 size-1.5 shrink-0 rounded-full", selected ? "bg-foreground" : "bg-foreground/25")}
      />
      {dot ? <span aria-hidden className={cn("mt-1.5 size-1.5 shrink-0 rounded-full", dot)} /> : null}
      <span className="min-w-0 flex-1 leading-snug">{children}</span>
      <span className="shrink-0 tabular-nums text-xs text-muted-foreground">{count}</span>
    </button>
  );
}

function IdentityMeta({ role, typeName, className }: { role: string | null; typeName: string; className?: string }) {
  return (
    <div className={cn("flex min-w-0 flex-col justify-center leading-tight", className)}>
      {role ? (
        <span className="truncate text-xs font-medium text-foreground" title={role}>
          {role}
        </span>
      ) : null}
      <span className="truncate text-xs text-muted-foreground">{typeName}</span>
    </div>
  );
}

function PersonRow({
  person,
  sessionEmail,
  canWrite,
  selected,
  divided,
  onOpen,
}: {
  person: StaffUser;
  sessionEmail: string;
  canWrite: boolean;
  selected: boolean;
  divided: boolean;
  onOpen: () => void;
}) {
  const label = labelForPerson(person, sessionEmail);
  const desks = [
    person.is_general_admin
      ? { key: "general", label: "General", tint: "bg-amber-500/15 text-amber-800 shadow-[inset_0_0_0_1px_rgba(245,158,11,0.3)] dark:text-amber-300" }
      : null,
    ...membershipsOf(person).map((membership) => ({
      key: membership.orgSlug,
      label: deskName(membership.orgSlug),
      tint: deskPillClass(membership.orgSlug),
    })),
  ].filter((desk) => desk !== null);
  const shownDesks = desks.slice(0, 2);
  const hiddenDesks = desks.slice(2);
  const conferenceRole = person.conference_role ? conferenceRoleLabel(person.conference_role) : null;
  const typeName = categoryLabel(staffCategory(person));

  return (
    <div
      className={cn(
        "group relative flex items-center gap-3 px-3 py-2.5 hover:bg-foreground/[0.03] dark:hover:bg-white/[0.03]",
        selected && "bg-foreground/[0.05]",
      )}
    >
      {divided ? <span aria-hidden className="pointer-events-none absolute top-0 right-3 left-[3.75rem] h-px bg-foreground/10" /> : null}
      <button type="button" onClick={onOpen} className="shrink-0" aria-label={`Open ${label}`}>
        <Initials name={label} />
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <button type="button" onClick={onOpen} className="max-w-full truncate text-left text-sm font-medium">
            {label}
          </button>
          {shownDesks.map((desk) => (
            <span
              key={desk.key}
              className={cn(
                "inline-flex max-w-full items-center rounded-full px-2 py-0.5 text-[0.65rem] font-medium whitespace-nowrap",
                desk.tint,
              )}
            >
              {desk.label}
            </span>
          ))}
          {hiddenDesks.length > 0 ? (
            <span className="text-[0.65rem] text-muted-foreground" title={hiddenDesks.map((desk) => desk.label).join(", ")}>
              +{hiddenDesks.length}
            </span>
          ) : null}
        </div>
        <button
          type="button"
          className="inline-flex max-w-full cursor-pointer items-center gap-1 truncate text-xs text-muted-foreground hover:text-foreground"
          onClick={() => {
            void copyText(person.email).then((ok) => {
              toast[ok ? "success" : "error"](ok ? "Copied to clipboard" : "Couldn't copy");
            });
          }}
        >
          {person.email}
          <Copy className="size-3 shrink-0 opacity-0 group-hover:opacity-70" />
        </button>
        <IdentityMeta role={conferenceRole} typeName={typeName} className="mt-1 items-start sm:hidden" />
      </div>
      <IdentityMeta
        role={conferenceRole}
        typeName={typeName}
        className="hidden w-52 shrink-0 items-end text-right sm:flex"
      />
      <span className="flex w-8 shrink-0 items-center justify-center">
        {person.demo_password ? (
          <IconAction
            label="Copy login"
            onClick={() => {
              void copyText(formatLoginCredentials(demoCredsFor(person))).then((ok) => {
                toast[ok ? "success" : "error"](ok ? "Login copied" : "Couldn't copy");
              });
            }}
          >
            <KeyRound className="size-4 text-amber-700 dark:text-amber-300" />
          </IconAction>
        ) : null}
      </span>
      <div className="flex shrink-0 items-center justify-end gap-0.5 overflow-hidden transition-all duration-micro ease-smooth max-sm:max-w-16 max-sm:opacity-100 sm:max-w-0 sm:opacity-0 sm:group-focus-within:max-w-16 sm:group-focus-within:opacity-100 sm:group-hover:max-w-16 sm:group-hover:opacity-100">
        <a
          href={person.demo_password ? credentialsMailtoHref(demoCredsFor(person)) : `mailto:${person.email}`}
          aria-label={person.demo_password ? "Mail login" : "Mail"}
          className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-foreground/8 hover:text-foreground"
        >
          <Mail className="size-4" />
        </a>
        {canWrite ? (
          <IconAction label="Edit" onClick={onOpen}>
            <Pencil className="size-4" />
          </IconAction>
        ) : null}
      </div>
      <button type="button" onClick={onOpen} aria-label={`Open ${label}`} className="inline-flex w-8 shrink-0 items-center justify-center text-muted-foreground/70 group-hover:text-foreground">
        <ChevronRight className="size-4" />
      </button>
    </div>
  );
}

function IconAction({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-foreground/8 hover:text-foreground"
    >
      {children}
    </button>
  );
}

const AVATAR_TINTS = [
  "bg-indigo-500/15 text-indigo-700 shadow-[inset_0_0_0_1px_rgba(99,102,241,0.3)] dark:text-indigo-300",
  "bg-emerald-500/15 text-emerald-700 shadow-[inset_0_0_0_1px_rgba(16,185,129,0.3)] dark:text-emerald-300",
  "bg-amber-500/15 text-amber-800 shadow-[inset_0_0_0_1px_rgba(245,158,11,0.3)] dark:text-amber-300",
  "bg-rose-500/15 text-rose-700 shadow-[inset_0_0_0_1px_rgba(244,63,94,0.3)] dark:text-rose-300",
  "bg-cyan-500/15 text-cyan-800 shadow-[inset_0_0_0_1px_rgba(6,182,212,0.3)] dark:text-cyan-300",
  "bg-violet-500/15 text-violet-700 shadow-[inset_0_0_0_1px_rgba(139,92,246,0.3)] dark:text-violet-300",
] as const;

function avatarTint(name: string) {
  let hash = 0;
  for (const char of name.trim().toLowerCase()) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return AVATAR_TINTS[hash % AVATAR_TINTS.length];
}

function isDirectoryAdmin(person: StaffUser) {
  return (
    person.is_platform_administrator ||
    person.is_general_admin ||
    person.orgs.some((org) => org.role?.toLowerCase() === "admin")
  );
}

function featuredRank(role: ConferenceRole) {
  const index = FEATURED_ROLES.indexOf(role);
  return index === -1 ? FEATURED_ROLES.length : index;
}

type FacetCounts = {
  types: Record<string, number>;
  roles: Map<string, number>;
  desks: Map<string, number>;
};

function countFacets(people: StaffUser[]): FacetCounts {
  const types: Record<string, number> = { faculty: 0, student: 0, industry: 0, other: 0 };
  const roles = new Map<string, number>();
  const desks = new Map<string, number>();
  for (const person of people) {
    const category = staffCategory(person);
    types[category] = (types[category] ?? 0) + 1;
    if (person.conference_role) {
      roles.set(person.conference_role, (roles.get(person.conference_role) ?? 0) + 1);
    }
    for (const membership of membershipsOf(person)) {
      desks.set(membership.orgSlug, (desks.get(membership.orgSlug) ?? 0) + 1);
    }
  }
  return { types, roles, desks };
}

function deskDotClass(slug: string) {
  switch (slug) {
    case "hall":
      return "bg-violet-400";
    case "transport":
      return "bg-teal-400";
    case "accommodation":
      return "bg-sky-400";
    case "pr":
    case "design":
      return "bg-rose-400";
    case "finance":
      return "bg-amber-400";
    case "food":
      return "bg-orange-400";
    case "sponsor":
      return "bg-cyan-400";
    default:
      return "bg-indigo-400";
  }
}

function deskPillClass(slug: string) {
  switch (slug) {
    case "hall":
      return "bg-violet-500/15 text-violet-700 shadow-[inset_0_0_0_1px_rgba(139,92,246,0.3)] dark:text-violet-300";
    case "transport":
      return "bg-teal-500/15 text-teal-800 shadow-[inset_0_0_0_1px_rgba(20,184,166,0.3)] dark:text-teal-300";
    case "accommodation":
      return "bg-sky-500/15 text-sky-800 shadow-[inset_0_0_0_1px_rgba(14,165,233,0.3)] dark:text-sky-300";
    case "pr":
    case "design":
      return "bg-rose-500/15 text-rose-700 shadow-[inset_0_0_0_1px_rgba(244,63,94,0.3)] dark:text-rose-300";
    case "finance":
      return "bg-amber-500/15 text-amber-800 shadow-[inset_0_0_0_1px_rgba(245,158,11,0.3)] dark:text-amber-300";
    case "food":
      return "bg-orange-500/15 text-orange-800 shadow-[inset_0_0_0_1px_rgba(249,115,22,0.3)] dark:text-orange-300";
    case "sponsor":
      return "bg-cyan-500/15 text-cyan-800 shadow-[inset_0_0_0_1px_rgba(6,182,212,0.3)] dark:text-cyan-300";
    default:
      return "bg-indigo-500/15 text-indigo-700 shadow-[inset_0_0_0_1px_rgba(99,102,241,0.3)] dark:text-indigo-300";
  }
}

function Initials({ name }: { name: string }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
  return (
    <span
      className={cn(
        "flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
        avatarTint(name),
      )}
    >
      {initials || "?"}
    </span>
  );
}
