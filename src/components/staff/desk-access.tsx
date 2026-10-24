import { Switch } from "@/components/ui/switch";
import { ORG_SLUGS, type OrgSlug } from "@/lib/access";
import { deskName, roleLabel } from "@/lib/staff/sections";
import type { StaffMembershipDraft, StaffRole } from "@/lib/staff/types";

/** Desk rows shared by the person panel and new-person registration. */
export function DeskAccessList({
  memberships,
  writable,
  allowOrgAdmin,
  pending,
  onToggle,
  onRole,
}: {
  memberships: StaffMembershipDraft[];
  writable: readonly OrgSlug[];
  allowOrgAdmin: boolean;
  pending?: boolean;
  onToggle: (slug: OrgSlug, on: boolean) => void;
  onRole: (slug: string, role: StaffRole) => void;
}) {
  const desks = ORG_SLUGS.filter((slug) => slug !== "design").filter(
    (slug) => writable.includes(slug) || memberships.some((membership) => membership.orgSlug === slug),
  );

  if (!desks.length) {
    return <p className="text-sm text-destructive">You don’t have staff.write on any org.</p>;
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-foreground/10">
      {desks.map((slug, index) => {
        const membership = memberships.find((item) => item.orgSlug === slug);
        const canEdit = writable.includes(slug);
        return (
          <div
            key={slug}
            className={
              index > 0
                ? "flex items-center gap-3 border-t border-foreground/10 px-3 py-2.5"
                : "flex items-center gap-3 px-3 py-2.5"
            }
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
                    disabled={pending}
                    className={
                      membership.role === role
                        ? "rounded-md bg-background px-2 py-1 text-xs font-medium shadow-sm"
                        : "rounded-md px-2 py-1 text-xs text-muted-foreground"
                    }
                    onClick={() => onRole(slug, role)}
                  >
                    {roleLabel(role)}
                  </button>
                ))}
              </div>
            ) : null}
            <Switch
              checked={Boolean(membership)}
              disabled={!canEdit || pending}
              onCheckedChange={(checked) => onToggle(slug, checked)}
              aria-label={deskName(slug)}
            />
          </div>
        );
      })}
    </div>
  );
}
