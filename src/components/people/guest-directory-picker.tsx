import { useMemo, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { labelForPerson } from "@/lib/auth/types";
import {
  categoryLabel,
  conferenceRoleLabel,
  staffCategory,
} from "@/lib/staff/sections";
import { useStaffList } from "@/lib/staff/queries";
import type { StaffUser } from "@/lib/staff/types";
import { cn } from "cn";

/**
 * Directory guests only — no desk memberships, and not general / platform admin.
 */
export function isDirectoryGuest(user: StaffUser): boolean {
  if (user.is_general_admin || user.is_platform_administrator) return false;
  return user.orgs.length === 0;
}

export function guestCategoryLabel(guest: StaffUser): string {
  if (guest.conference_role) return conferenceRoleLabel(guest.conference_role);
  return categoryLabel(staffCategory(guest));
}

/**
 * Searchable guest directory list. Pair with a “enter manually” affordance
 * in the parent (events registration, transport desk create, …).
 */
export function GuestDirectoryPicker({
  selectedId,
  onSelect,
  excludeEmails,
  autoFocus = true,
  emptyFiltered = "No matching guests.",
  emptyAll = "No guests in the directory yet.",
}: {
  selectedId: string | null;
  onSelect: (guest: StaffUser) => void;
  excludeEmails?: Iterable<string>;
  autoFocus?: boolean;
  emptyFiltered?: string;
  emptyAll?: string;
}) {
  const staffQuery = useStaffList(undefined, true);
  const [filter, setFilter] = useState("");

  const excluded = useMemo(() => {
    const set = new Set<string>();
    if (excludeEmails) {
      for (const email of excludeEmails) {
        const normalized = email.trim().toLowerCase();
        if (normalized) set.add(normalized);
      }
    }
    return set;
  }, [excludeEmails]);

  const availableGuests = useMemo(() => {
    const people = (staffQuery.data ?? []).filter(isDirectoryGuest);
    const open = people.filter((p) => !excluded.has(p.email.trim().toLowerCase()));
    const q = filter.trim().toLowerCase();
    const filtered = q
      ? open.filter((p) => {
          const category = guestCategoryLabel(p).toLowerCase();
          return (
            p.name.toLowerCase().includes(q) ||
            p.email.toLowerCase().includes(q) ||
            category.includes(q) ||
            (p.affiliation?.toLowerCase().includes(q) ?? false)
          );
        })
      : open;
    return filtered.toSorted((a, b) => a.name.localeCompare(b.name));
  }, [staffQuery.data, excluded, filter]);

  return (
    <div className="flex flex-col gap-4">
      <Field>
        <FieldLabel htmlFor="guest-directory-filter">Guests</FieldLabel>
        <Input
          id="guest-directory-filter"
          autoFocus={autoFocus}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Search name, email, or category"
          className="h-11 rounded-xl bg-surface text-base md:text-sm"
        />
      </Field>

      {staffQuery.isPending ? (
        <div className="flex flex-col gap-2">
          <Skeleton className="h-14 rounded-2xl" />
          <Skeleton className="h-14 rounded-2xl" />
        </div>
      ) : availableGuests.length === 0 ? (
        <p className="rounded-2xl border border-dashed px-4 py-5 text-center text-sm text-muted-foreground">
          {filter.trim() ? emptyFiltered : emptyAll}
        </p>
      ) : (
        <ul className="max-h-64 overflow-y-auto rounded-2xl border">
          {availableGuests.map((guest) => {
            const category = guestCategoryLabel(guest);
            const selected = selectedId === guest.id;
            return (
              <li key={guest.id} className="border-b last:border-b-0">
                <button
                  type="button"
                  onClick={() => onSelect(guest)}
                  className={cn(
                    "flex w-full items-start gap-3 px-3.5 py-3 text-left transition-colors",
                    selected ? "bg-foreground text-background" : "hover:bg-muted/60",
                  )}
                >
                  <span
                    className={cn(
                      "mt-1 size-3.5 shrink-0 rounded-full border",
                      selected
                        ? "border-background bg-background"
                        : "border-muted-foreground/40",
                    )}
                    aria-hidden
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <span className="truncate font-medium">{labelForPerson(guest)}</span>
                      <span
                        className={cn(
                          "text-[0.65rem] font-medium tracking-wide uppercase",
                          selected ? "text-background/70" : "text-muted-foreground",
                        )}
                      >
                        {category}
                      </span>
                    </span>
                    <span
                      className={cn(
                        "mt-0.5 block truncate text-sm",
                        selected ? "text-background/75" : "text-muted-foreground",
                      )}
                    >
                      {[guest.email, guest.affiliation].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
