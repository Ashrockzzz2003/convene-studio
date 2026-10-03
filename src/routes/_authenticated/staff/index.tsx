import { useDebouncedCallback } from "@tanstack/react-pacer";
import { createFileRoute, Link, redirect, useNavigate, useRouter } from "@tanstack/react-router";
import { ArrowLeft, Plus, RotateCw, SearchX, ShieldAlert, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { z } from "zod";
import { DeskAtmosphere, DeskEyebrow } from "@/components/desk/atmosphere";
import {
  SearchField,
  SectionLabel,
  type StatTile,
  StatTiles,
  type Tone,
} from "@/components/desk/kit";
import { StaffMemberDialog } from "@/components/staff/member-dialog";
import { DemoPasswordActions } from "@/components/staff/demo-password-actions";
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
import { useStaffList } from "@/lib/staff/queries";
import {
  categoryLabel,
  conferenceRoleLabel,
  deskName,
  groupStaffByOrg,
  matchesStaff,
  orgsPresent,
  roleLabel,
  staffCategory,
  type StaffCategory,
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

  const filtered = useMemo(() => {
    let list = people.filter((p) => matchesStaff(p, search.q ?? ""));
    if (typeFilter) list = list.filter((p) => staffCategory(p) === typeFilter);
    if (roleFilter) list = list.filter((p) => p.conference_role === roleFilter);
    return list;
  }, [people, search.q, typeFilter, roleFilter]);

  const groups = useMemo(
    () => groupStaffByOrg(filtered, orgFilter ?? null),
    [filtered, orgFilter],
  );
  const visible = groups.reduce((n, g) => n + g.members.length, 0);
  const orgOptions = orgsPresent(people);

  const adminCount = people.filter(
    (p) => p.is_general_admin || p.orgs.some((o) => o.role?.toLowerCase() === "admin"),
  ).length;

  const tiles: StatTile[] = [
    {
      id: "total",
      label: "People",
      value: people.length,
      tone: "info",
      sub: visible !== people.length ? `${visible} showing` : "In your directory",
    },
    {
      id: "admins",
      label: "Admins",
      value: adminCount,
      tone: "attention",
      sub: "Org or general",
    },
    {
      id: "orgs",
      label: "Desks",
      value: orgOptions.length,
      tone: "success",
      sub: orgOptions.length ? orgOptions.map(deskName).join(" · ") : "None yet",
    },
  ];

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
            <Button type="button" className="rounded-full" onClick={() => setCreating(true)}>
              <Plus data-icon="inline-start" />
              New
            </Button>
          ) : null}
        </div>
      </div>

      {!isPending && !error ? <StatTiles tiles={tiles} /> : null}

      <div className="flex flex-col gap-3">
        <SearchField
          value={query}
          onChange={(value) => {
            setQuery(value);
            writeQuery(value);
          }}
          placeholder="Name, email, phone…"
          label="Search people"
        />

        <FilterRow
          label="Type"
          options={[
            { id: "faculty", label: "Faculty" },
            { id: "student", label: "Student" },
            { id: "industry", label: "Industry" },
            { id: "other", label: "Other" },
          ]}
          selected={typeFilter}
          onSelect={(id) =>
            navigate({
              search: (s) => ({
                ...s,
                type: id === typeFilter ? undefined : (id as StaffCategory),
              }),
              replace: true,
            })
          }
        />

        <FilterRow
          label="Role"
          options={CONFERENCE_ROLES.map((role) => ({
            id: role,
            label: conferenceRoleLabel(role),
          }))}
          selected={roleFilter}
          onSelect={(id) =>
            navigate({
              search: (s) => ({
                ...s,
                role: id === roleFilter ? undefined : (id as ConferenceRole),
              }),
              replace: true,
            })
          }
        />

        {orgOptions.length > 0 ? (
          <FilterRow
            label="Desk"
            options={orgOptions.map((slug) => ({ id: slug, label: deskName(slug) }))}
            selected={orgFilter}
            onSelect={(id) =>
              navigate({
                search: (s) => ({
                  ...s,
                  org: id === orgFilter ? undefined : id,
                }),
                replace: true,
              })
            }
          />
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
            <EmptyMedia variant="icon">{search.q || typeFilter || orgFilter ? <SearchX /> : <Users />}</EmptyMedia>
            <EmptyTitle>
              {search.q || typeFilter || orgFilter ? "No matches" : "No people yet"}
            </EmptyTitle>
            <EmptyDescription>
              {search.q || typeFilter || orgFilter
                ? "Try another search or clear filters."
                : canWrite
                  ? "Add someone when a desk needs a new account."
                  : null}
            </EmptyDescription>
          </EmptyHeader>
          {canWrite && !search.q && !typeFilter && !orgFilter ? (
            <EmptyContent>
              <Button type="button" className="rounded-full" onClick={() => setCreating(true)}>
                New
              </Button>
            </EmptyContent>
          ) : null}
        </Empty>
      ) : (
        <div className="flex flex-col gap-5">
          {groups.map((group) => (
            <section key={group.key} className="flex flex-col gap-2">
              <SectionLabel
                tone={group.kind === "general" ? "danger" : group.kind === "org" ? "info" : "muted"}
                count={group.members.length}
              >
                {group.title}
              </SectionLabel>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {group.members.map((person) => (
                  <PersonCard
                    key={`${group.key}-${person.id}`}
                    person={person}
                    sessionEmail={user.email}
                    canWrite={canWrite}
                    highlightOrg={group.slug}
                    orgFilter={orgFilter}
                    onEdit={() => {
                      setEditing(person);
                      setCreating(true);
                    }}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {canWrite ? (
        <>
          <StaffMemberDialog
            open={creating}
            onOpenChange={(open) => {
              setCreating(open);
              if (!open) setEditing(null);
            }}
            editing={editing}
            onProvisioned={(info) => setProvision(info)}
          />
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setCreating(true);
            }}
            className={cn(
              "fixed right-4 bottom-[calc(var(--desk-nav-h,env(safe-area-inset-bottom))+1.25rem)] z-20 flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg lg:hidden",
            )}
            aria-label="New person"
          >
            <Plus className="size-6" />
          </button>
        </>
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

function PersonCard({
  person,
  sessionEmail,
  canWrite,
  highlightOrg,
  orgFilter,
  onEdit,
}: {
  person: StaffUser;
  sessionEmail: string;
  canWrite: boolean;
  highlightOrg?: OrgSlug;
  orgFilter?: OrgSlug;
  onEdit: () => void;
}) {
  const category = staffCategory(person);
  const memberships = person.orgs
    .map((o) => {
      const slug = o.org_slug.toLowerCase();
      const role = roleLabel(o.role);
      return `${deskName(slug)} · ${role}`;
    })
    .join("  ·  ");
  const label = labelForPerson(person, sessionEmail);

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border bg-card">
      <div className="relative flex min-h-0 flex-1 flex-col">
        {canWrite ? (
          <button
            type="button"
            onClick={onEdit}
            className="absolute top-2.5 right-2.5 z-10 rounded-full border bg-background/90 px-2.5 py-1 text-[0.65rem] font-medium text-muted-foreground shadow-sm backdrop-blur-sm transition-colors hover:bg-muted hover:text-foreground"
          >
            Edit
          </button>
        ) : null}
        <Link
          to="/staff/$userId"
          params={{ userId: person.id }}
          search={orgFilter ? { org: orgFilter } : {}}
          className="flex min-h-0 flex-1 flex-col gap-3 px-4 py-4 transition-colors hover:bg-muted/40"
        >
          <div className="flex items-start gap-3">
            <Initials name={label} tone={person.is_general_admin ? "danger" : "info"} />
            <div className="min-w-0 flex-1 pr-10">
              <p className="truncate font-medium">{label}</p>
              <p className="truncate text-sm text-muted-foreground">{person.email}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-full border px-2 py-0.5 text-[0.65rem] font-medium tracking-wide text-muted-foreground uppercase">
              {categoryLabel(category)}
            </span>
            {person.demo_password ? (
              <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[0.65rem] font-medium tracking-wide text-amber-900 uppercase dark:text-amber-200">
                Demo login
              </span>
            ) : null}
          </div>
          {person.affiliation || person.conference_role ? (
            <p className="truncate text-xs text-muted-foreground/80">
              {[
                person.affiliation,
                person.conference_role ? conferenceRoleLabel(person.conference_role) : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          ) : null}
          <p className="line-clamp-2 text-xs text-muted-foreground/80">
            {person.is_general_admin
              ? memberships
                ? `General admin · ${memberships}`
                : "General admin"
              : memberships || (highlightOrg ? deskName(highlightOrg) : "No org")}
          </p>
        </Link>
      </div>
      {canWrite && person.demo_password ? (
        <div className="border-t border-amber-500/20 bg-amber-500/5 px-4 py-2.5">
          <DemoPasswordActions person={person} compact />
        </div>
      ) : null}
    </div>
  );
}

function Initials({ name, tone }: { name: string; tone: Tone }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
  return (
    <span
      className={cn(
        "flex size-11 shrink-0 items-center justify-center rounded-2xl text-sm font-semibold",
        tone === "danger" && "bg-destructive/10 text-destructive",
        tone === "info" && "bg-sky-500/10 text-sky-700 dark:text-sky-300",
        tone === "muted" && "bg-muted text-muted-foreground",
      )}
    >
      {initials || "?"}
    </span>
  );
}
