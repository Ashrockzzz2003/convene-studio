import { KeyRound, Mail, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  canAssignOrgAdmin,
  ORG_IDS,
  ORG_SLUGS,
  type OrgSlug,
  staffWritableOrgSlugs,
} from "@/lib/access";
import type { User } from "@/lib/auth/types";
import { labelForPerson } from "@/lib/auth/types";
import {
  copyText,
  credentialsMailtoHref,
  demoCredsFor,
  formatLoginCredentials,
} from "@/lib/staff/credentials";
import { useUpdateStaff } from "@/lib/staff/queries";
import { categoryLabel, conferenceRoleLabel, deskName, membershipsOf, roleLabel, staffCategory } from "@/lib/staff/sections";
import {
  CONFERENCE_ROLES,
  type ConferenceRole,
  type StaffMembershipDraft,
  type StaffRole,
  type StaffUser,
} from "@/lib/staff/types";

function snapshot(person: StaffUser) {
  return { memberships: membershipsOf(person), role: person.conference_role };
}

function membershipKey(memberships: StaffMembershipDraft[]) {
  return memberships
    .map((membership) => `${membership.orgSlug}:${membership.role}`)
    .toSorted()
    .join("|");
}

export function PersonInspector({
  person,
  user,
  onClose,
  onEditDetails,
}: {
  person: StaffUser;
  user: User;
  onClose: () => void;
  onEditDetails: () => void;
}) {
  const update = useUpdateStaff(person.id);
  const writable = staffWritableOrgSlugs(user);
  const allowOrgAdmin = canAssignOrgAdmin(user);
  const [personId, setPersonId] = useState(person.id);
  const [memberships, setMemberships] = useState<StaffMembershipDraft[]>(() => membershipsOf(person));
  const [conferenceRole, setConferenceRole] = useState<ConferenceRole | null>(person.conference_role);
  const [baseline, setBaseline] = useState(() => snapshot(person));
  if (personId !== person.id) {
    setPersonId(person.id);
    const next = snapshot(person);
    setMemberships(next.memberships);
    setConferenceRole(next.role);
    setBaseline(next);
  }
  const label = labelForPerson(person, user.email);
  const desks = ORG_SLUGS.filter((slug) => slug !== "design").filter(
    (slug) => writable.includes(slug) || memberships.some((membership) => membership.orgSlug === slug),
  );
  const dirty =
    conferenceRole !== baseline.role || membershipKey(memberships) !== membershipKey(baseline.memberships);

  const confirm = async () => {
    try {
      const saved = await update.mutateAsync({
        name: person.name,
        phone: person.phone,
        type: staffCategory(person),
        conferenceRole,
        affiliation: person.affiliation,
        memberships,
      });
      const next = snapshot(saved);
      setMemberships(next.memberships);
      setConferenceRole(next.role);
      setBaseline(next);
      toast.success("Saved");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't update");
    }
  };

  const setDesk = (slug: OrgSlug, on: boolean) => {
    setMemberships((current) =>
      on
        ? [...current, { orgSlug: slug, orgId: ORG_IDS[slug], role: "member" }]
        : current.filter((membership) => membership.orgSlug !== slug),
    );
  };

  const setDeskRole = (slug: string, role: StaffRole) => {
    setMemberships((current) =>
      current.map((membership) => (membership.orgSlug === slug ? { ...membership, role } : membership)),
    );
  };

  return (
    <aside className="fixed inset-y-0 right-0 z-40 flex w-full max-w-[28rem] flex-col border-l border-white/10 bg-background/80 shadow-2xl backdrop-blur-[20px]">
      <div className="flex items-start justify-between gap-3 border-b border-foreground/10 px-5 py-4">
        <div className="min-w-0">
          <p className="truncate font-heading text-2xl tracking-tight">{label}</p>
          <p className="truncate text-sm text-muted-foreground">{person.email}</p>
        </div>
        <Button type="button" variant="ghost" size="icon" className="rounded-full" onClick={onClose} aria-label="Close">
          <X />
        </Button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-5 py-5">
        <div className="flex flex-wrap gap-2">
          {person.demo_password ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-full"
              onClick={() => {
                void copyText(formatLoginCredentials(demoCredsFor(person))).then((ok) => {
                  toast[ok ? "success" : "error"](ok ? "Login copied" : "Couldn't copy");
                });
              }}
            >
              <KeyRound />
              Copy login
            </Button>
          ) : null}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-full"
            render={
              <a
                aria-label={person.demo_password ? "Mail login" : "Mail"}
                href={
                  person.demo_password
                    ? credentialsMailtoHref(demoCredsFor(person))
                    : `mailto:${person.email}`
                }
              />
            }
          >
            <Mail />
            {person.demo_password ? "Mail login" : "Mail"}
          </Button>
        </div>

        <section className="flex flex-col gap-2">
          <h2 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Desks</h2>
          <div className="overflow-hidden rounded-2xl border border-foreground/10">
            {desks.map((slug, index) => {
              const membership = memberships.find((item) => item.orgSlug === slug);
              const canEdit = writable.includes(slug);
              return (
                <div
                  key={slug}
                  className={index > 0 ? "flex items-center gap-3 border-t border-foreground/10 px-3 py-2.5" : "flex items-center gap-3 px-3 py-2.5"}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm">{deskName(slug)}</p>
                    {membership ? (
                      <p className="text-xs text-muted-foreground">{roleLabel(membership.role)}</p>
                    ) : null}
                  </div>
                  {membership && canEdit && allowOrgAdmin ? (
                    <div className="inline-flex rounded-lg bg-muted p-0.5">
                      {(["member", "admin"] as const).map((role) => (
                        <button
                          key={role}
                          type="button"
                          aria-pressed={membership.role === role}
                          disabled={update.isPending}
                          className={
                            membership.role === role
                              ? "rounded-md bg-background px-2 py-1 text-xs font-medium shadow-sm"
                              : "rounded-md px-2 py-1 text-xs text-muted-foreground"
                          }
                          onClick={() => setDeskRole(slug, role)}
                        >
                          {roleLabel(role)}
                        </button>
                      ))}
                    </div>
                  ) : null}
                  <Switch
                    checked={Boolean(membership)}
                    disabled={!canEdit || update.isPending}
                    onCheckedChange={(checked) => setDesk(slug, checked)}
                    aria-label={deskName(slug)}
                  />
                </div>
              );
            })}
          </div>
        </section>

        <label className="flex flex-col gap-1.5 text-sm">
          <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Conference role</span>
          <select
            className="h-9 rounded-lg border bg-background/60 px-2"
            value={conferenceRole ?? ""}
            disabled={update.isPending}
            onChange={(event) => {
              const value = event.target.value;
              setConferenceRole(value ? (value as ConferenceRole) : null);
            }}
          >
            <option value="">None</option>
            {CONFERENCE_ROLES.map((role) => (
              <option key={role} value={role}>
                {conferenceRoleLabel(role)}
              </option>
            ))}
          </select>
        </label>

        <p className="text-sm text-muted-foreground">
          {categoryLabel(staffCategory(person))}
          {person.affiliation ? ` · ${person.affiliation}` : ""}
          {person.phone ? ` · ${person.phone}` : ""}
        </p>
      </div>
      <div className="flex gap-2 border-t border-foreground/10 px-5 py-4">
        <Button type="button" variant="outline" className="rounded-full" onClick={onEditDetails}>
          Edit details
        </Button>
        <Button
          type="button"
          className="flex-1 rounded-full"
          disabled={!dirty || update.isPending}
          onClick={() => void confirm()}
        >
          {update.isPending ? "Saving…" : "Confirm"}
        </Button>
      </div>
    </aside>
  );
}
