import { useDebouncedCallback } from "@tanstack/react-pacer";
import { createFileRoute, redirect, useNavigate, useRouter } from "@tanstack/react-router";
import { GraduationCap, SearchX } from "lucide-react";
import { useMemo, useState } from "react";
import { z } from "zod";
import { DeskAtmosphere, DeskEyebrow } from "@/components/desk/atmosphere";
import { SearchField, SectionLabel } from "@/components/desk/kit";
import { CopyField } from "@/components/users/copy-field";
import { DeskStatus } from "@/components/users/desk-status";
import { MenteeBadge } from "@/components/users/mentee-badge";
import { MenteeContact } from "@/components/users/mentee-contact";
import { UsersDeskTabs } from "@/components/users/users-desk-tabs";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { needsUsers } from "@/lib/access";
import { ApiError } from "@/lib/api/client";
import { useSession } from "@/lib/auth/session";
import { useUsersMentees } from "@/lib/users/queries";
import { matchesMenteeSearch } from "@/lib/users/sections";
import type { Mentee } from "@/lib/users/types";
import { useDocumentTitle } from "@/lib/use-document-title";

const searchSchema = z.object({
  q: z.string().optional().catch(undefined),
});

export const Route = createFileRoute("/_authenticated/users/mentees")({
  validateSearch: searchSchema,
  beforeLoad: ({ context }) => {
    if (!needsUsers(context.user)) throw redirect({ to: "/home", replace: true });
  },
  component: MenteesPage,
});

function MenteesPage() {
  useDocumentTitle("Mentees");
  const user = useSession();
  if (!user) return null;
  return <MenteesList />;
}

function MenteesList() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const router = useRouter();
  const [query, setQuery] = useState(search.q ?? "");
  const writeQuery = useDebouncedCallback(
    (value: string) => {
      if (!router.state.location.pathname.startsWith("/users/mentees")) return;
      navigate({ search: (s) => ({ ...s, q: value.trim() || undefined }), replace: true });
    },
    { wait: 300 },
  );
  const menteesQuery = useUsersMentees();
  const people = menteesQuery.data ?? [];
  const visible = useMemo(
    () =>
      people
        .filter((person) => matchesMenteeSearch(person, query))
        .toSorted((a, b) => displayName(a.name).localeCompare(displayName(b.name))),
    [people, query],
  );

  return (
    <div className="relative min-h-[100dvh]">
      <DeskAtmosphere accent="users" />
      <div className="relative mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 py-8 pb-28 sm:px-6">
        <header className="flex flex-col gap-3">
          <div>
            <DeskEyebrow accent="users">Desk</DeskEyebrow>
            <h1 className="font-heading text-3xl tracking-tight sm:text-4xl">Mentees</h1>
            <div className="mt-3">
              <UsersDeskTabs current="mentees" />
            </div>
            <p className="mt-3 text-sm text-foreground/75">
              Volunteers from the last registrations sync. WhatsApp and goal come from the mentee form.
            </p>
          </div>
        </header>

        <SearchField
          label="Find mentee"
          value={query}
          onChange={(value) => {
            setQuery(value);
            writeQuery(value);
          }}
          placeholder="Name, email, WhatsApp, city, or goal…"
          className="h-11 w-full text-base"
        />

        <SectionLabel count={menteesQuery.isPending ? undefined : visible.length}>People</SectionLabel>

        {menteesQuery.isPending ? (
          <div className="flex flex-col gap-3">
            <Skeleton className="h-36 rounded-2xl" />
            <Skeleton className="h-36 rounded-2xl" />
          </div>
        ) : menteesQuery.isError ? (
          <Empty className="rounded-2xl border bg-card/80">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <GraduationCap />
              </EmptyMedia>
              <EmptyTitle>Couldn't load mentees</EmptyTitle>
              <EmptyDescription>
                {menteesQuery.error instanceof ApiError
                  ? menteesQuery.error.message
                  : "Try again in a moment."}
              </EmptyDescription>
            </EmptyHeader>
            <Button type="button" className="rounded-full" onClick={() => menteesQuery.refetch()}>
              Try again
            </Button>
          </Empty>
        ) : visible.length === 0 ? (
          <Empty className="rounded-2xl border bg-card/80">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                {query.trim() ? <SearchX /> : <GraduationCap />}
              </EmptyMedia>
              <EmptyTitle>{query.trim() ? "No matches" : "No mentees yet"}</EmptyTitle>
              <EmptyDescription>
                {query.trim()
                  ? "Try another spelling or clear search."
                  : "Sync registrations to pull mentee volunteers from ACM."}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ul className="flex list-none flex-col gap-3 p-0">
            {visible.map((person) => (
              <li key={person.email}>
                <MenteeCard person={person} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function MenteeCard({ person }: { person: Mentee }) {
  return (
    <article className="flex flex-col rounded-2xl border bg-card/80 px-3 py-3 shadow-sm backdrop-blur">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-pretty font-medium leading-snug">{displayName(person.name)}</h2>
          {person.affiliation.trim() ? (
            <p className="mt-0.5 text-xs text-foreground/75">{person.affiliation.trim()}</p>
          ) : null}
        </div>
        <MenteeBadge />
      </div>
      <div className="mt-2 flex min-w-0 flex-col gap-1 text-xs text-foreground/75">
        <CopyField value={person.email} label="email" className="text-xs text-foreground/75" />
        <MenteeContact mentee={person} />
        {person.present || person.kit_issued ? (
          <div className="mt-1">
            <DeskStatus person={person} />
          </div>
        ) : null}
      </div>
    </article>
  );
}

function displayName(name: string) {
  const trimmed = name.trim();
  return trimmed || "Unnamed";
}
