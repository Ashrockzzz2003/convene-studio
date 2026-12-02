import { useQuery } from "@tanstack/react-query";
import { useDebouncedCallback } from "@tanstack/react-pacer";
import { createFileRoute, Link, redirect, useNavigate, useRouter } from "@tanstack/react-router";
import {
  AlertTriangle,
  BadgeCheck,
  Building2,
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  LayoutGrid,
  Mail,
  Phone,
  RotateCw,
  SearchX,
  ShieldAlert,
  Table2,
  UserCheck,
  Users,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { DeskAtmosphere, DeskEyebrow } from "@/components/desk/atmosphere";
import { ConfirmDialog, SearchField, SectionLabel } from "@/components/desk/kit";
import { CopyField } from "@/components/users/copy-field";
import { DeskStatus } from "@/components/users/desk-status";
import { MenteeMark } from "@/components/users/mentee-contact";
import { UsersDeskTabs } from "@/components/users/users-desk-tabs";
import { EarningsPanel, RosterCountsPanel } from "@/components/users/earnings-panel";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  canRegistrationDesk,
  canRegistrationDeskWrite,
  canRegistrationDetail,
  canRegistrationSync,
  needsStay,
  needsUsers,
} from "@/lib/access";
import { ApiError } from "@/lib/api/client";
import { useSession } from "@/lib/auth/session";
import { stayPoolsQuery } from "@/lib/stay/queries";
import { allotmentStatusLabel, flattenPoolRooms, stayWindowLabel } from "@/lib/stay/sections";
import {
  downloadEarningsCsv,
  formatRupees,
  groupRegistrationReceipts,
  matchesPaymentPurpose,
  paidForEmail,
  receiptsForEmail,
  taken,
} from "@/lib/users/money";
import {
  useSyncRegistrations,
  useUsersMentees,
  useUsersRegistrations,
  useUsersRevenue,
} from "@/lib/users/queries";
import {
  categoryList,
  doneCategorySplit,
  findPaidZeroFeeRegistrations,
  formatDoneSplit,
  GROUP_FILTER_ANY,
  GROUP_FILTER_COORDINATORS,
  GROUP_FILTER_INDIVIDUAL,
  groupMembersById,
  type GroupRegistrationOption,
  groupRegistrationOptions,
  hasStay,
  inSelectedCategories,
  isOrgTeamCategory,
  matchesGroupFilter,
  matchesMenteeSearch,
  matchesRegistrationSearch,
  type PaidZeroFeeFlag,
  toggleCategory,
} from "@/lib/users/sections";
import type {
  Mentee,
  Registration,
  RegistrationGroup,
  RegistrationPaper,
  RegistrationStatus,
  RevenueReceipt,
} from "@/lib/users/types";
import { useDocumentTitle } from "@/lib/use-document-title";
import { cn } from "cn";

type RoomRef = { poolId: string; poolName: string; number: string };

const EMPTY_PEOPLE: Registration[] = [];
const EMPTY_RECEIPTS: RevenueReceipt[] = [];

const SORTS = ["name", "status", "category", "affiliation", "paid", "stay"] as const;
type SortKey = (typeof SORTS)[number];

const searchSchema = z.object({
  q: z.string().optional().catch(undefined),
  status: z.enum(["pending", "done", "all"]).optional().catch(undefined),
  stay: z.enum(["with", "without"]).optional().catch(undefined),
  view: z.enum(["grid", "table"]).optional().catch(undefined),
  purpose: z.string().optional().catch(undefined),
  category: z
    .union([z.string(), z.array(z.string())])
    .optional()
    .catch(undefined)
    .transform((value) => {
      const list = categoryList(value);
      return list.length ? list : undefined;
    }),
  paper: z.string().optional().catch(undefined),
  group: z.string().optional().catch(undefined),
  present: z.enum(["yes", "no"]).optional().catch(undefined),
  kit: z.enum(["yes", "no"]).optional().catch(undefined),
  mentee: z.enum(["yes", "no"]).optional().catch(undefined),
  paid: z.enum(["unpaid"]).optional().catch(undefined),
  sort: z.enum(SORTS).optional().catch(undefined),
  dir: z.enum(["asc", "desc"]).optional().catch(undefined),
});

export const Route = createFileRoute("/_authenticated/users/")({
  validateSearch: searchSchema,
  beforeLoad: ({ context }) => {
    if (!needsUsers(context.user)) throw redirect({ to: "/home", replace: true });
  },
  component: UsersPage,
});

function UsersPage() {
  useDocumentTitle("Registrations");
  const user = useSession();
  return user ? <RegistrationsList /> : null;
}

function RegistrationsList() {
  const user = useSession();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const router = useRouter();
  const canSync = user ? canRegistrationSync(user) : false;
  const canDesk = user ? canRegistrationDesk(user) : false;
  const canDeskWrite = user ? canRegistrationDeskWrite(user) : false;
  const showDetail = user ? canRegistrationDetail(user) : false;
  const showStayLinks = showDetail && user ? needsStay(user) : false;
  const [syncOpen, setSyncOpen] = useState(false);
  const [withGst, setWithGst] = useState(true);
  const [query, setQuery] = useState(search.q ?? "");
  const writeQuery = useDebouncedCallback(
    (value: string) => {
      if (!router.state.location.pathname.startsWith("/users")) return;
      navigate({ search: (s) => ({ ...s, q: value.trim() || undefined }), replace: true });
    },
    { wait: 300 },
  );
  const listStatus: "done" | "pending" | "all" =
    search.status === "all" || search.status === "pending" ? search.status : "done";
  const regsQuery = useUsersRegistrations();
  const menteesQuery = useUsersMentees();
  const earningsQuery = useUsersRevenue(showDetail);
  const poolsQuery = useQuery({ ...stayPoolsQuery(), enabled: showStayLinks });
  const sync = useSyncRegistrations();
  const roomsById = useMemo(() => {
    const map = new Map<string, RoomRef>();
    for (const item of flattenPoolRooms(poolsQuery.data ?? [])) {
      map.set(item.room.id, {
        poolId: item.pool.id,
        poolName: item.pool.name,
        number: item.room.number,
      });
    }
    return map;
  }, [poolsQuery.data]);

  const people = regsQuery.data ?? EMPTY_PEOPLE;
  const menteeByEmail = useMemo(() => {
    const map = new Map<string, Mentee>();
    for (const mentee of menteesQuery.data ?? []) {
      map.set(mentee.email.trim().toLowerCase(), mentee);
    }
    return map;
  }, [menteesQuery.data]);
  const receipts = showDetail ? (earningsQuery.data?.receipts ?? EMPTY_RECEIPTS) : EMPTY_RECEIPTS;
  const groupById = useMemo(
    () => (showDetail ? groupMembersById(people) : new Map<string, Registration[]>()),
    [people, showDetail],
  );
  const selectedCategories = categoryList(search.category);
  const roster = useMemo(() => {
    const allByCategory = new Map<string, number>();
    const byCategory = new Map<string, number>();
    const listed: Registration[] = [];
    const searchNeedle = query.trim();
    for (const person of people) {
      const menteeProfile = menteeByEmail.get(person.email.trim().toLowerCase());
      if (
        searchNeedle &&
        !matchesRegistrationSearch(person, searchNeedle) &&
        !(menteeProfile && matchesMenteeSearch(menteeProfile, searchNeedle))
      ) {
        continue;
      }
      if (showDetail && search.stay === "with" && !hasStay(person)) continue;
      if (showDetail && search.stay === "without" && hasStay(person)) continue;
      if (canDesk && search.present === "yes" && !person.present) continue;
      if (canDesk && search.present === "no" && person.present) continue;
      if (canDesk && search.kit === "yes" && !person.kit_issued) continue;
      if (canDesk && search.kit === "no" && person.kit_issued) continue;
      if (search.mentee === "yes" && !person.mentee) continue;
      if (search.mentee === "no" && person.mentee) continue;
      if (
        showDetail &&
        search.purpose &&
        earningsQuery.data &&
        !matchesPaymentPurpose(person, receipts, search.purpose)
      ) {
        continue;
      }
      if (
        showDetail &&
        search.paper &&
        !(person.papers ?? []).some((paper) => paper.paper_id === search.paper)
      ) {
        continue;
      }
      if (showDetail && search.group && !matchesGroupFilter(person, search.group)) {
        continue;
      }
      if (showDetail && search.paid === "unpaid") {
        const paid = paidForEmail(receipts, person.email, withGst, search.purpose);
        if (paid != null && paid > 0) continue;
      }
      const key = person.category || "Unknown";
      if (!allByCategory.has(key)) allByCategory.set(key, 0);
      if (person.status === "done") {
        allByCategory.set(key, (allByCategory.get(key) ?? 0) + 1);
      }
      if (!inSelectedCategories(key, selectedCategories)) continue;
      listed.push(person);
    }
    const donePeople = listed.filter((person) => person.status === "done");
    const visible =
      listStatus === "all"
        ? listed
        : listStatus === "pending"
          ? listed.filter((person) => person.status === "pending")
          : donePeople;
    for (const person of donePeople) {
      const key = person.category || "Unknown";
      byCategory.set(key, (byCategory.get(key) ?? 0) + 1);
    }
    return {
      allByCategory,
      counts: { total: donePeople.length, byCategory },
      donePeople,
      visible,
      doneSplit: doneCategorySplit(donePeople),
      done: donePeople.length,
    };
  }, [
    people,
    menteeByEmail,
    receipts,
    earningsQuery.data,
    showDetail,
    canDesk,
    query,
    search.stay,
    search.present,
    search.kit,
    search.purpose,
    selectedCategories,
    search.paper,
    search.group,
    search.paid,
    listStatus,
    withGst,
  ]);
  const { allByCategory, counts: categoryCounts, donePeople, visible, doneSplit, done } = roster;
  const doneSplitLabel = done > 0 ? formatDoneSplit(doneSplit, selectedCategories.length === 0) : "";
  const paidZeroFeeFlags = useMemo(
    () =>
      showDetail && earningsQuery.data
        ? findPaidZeroFeeRegistrations(people, receipts, withGst)
        : [],
    [showDetail, earningsQuery.data, people, receipts, withGst],
  );
  const flaggedByEmail = useMemo(
    () => new Map(paidZeroFeeFlags.map((flag) => [flag.person.email.trim().toLowerCase(), flag])),
    [paidZeroFeeFlags],
  );
  const visibleFlags = useMemo(
    () =>
      visible
        .map((person) => flaggedByEmail.get(person.email.trim().toLowerCase()))
        .filter((flag): flag is PaidZeroFeeFlag => Boolean(flag)),
    [visible, flaggedByEmail],
  );
  const [dismissedFlaggedEmails, setDismissedFlaggedEmails] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [manualAlertOpen, setManualAlertOpen] = useState(false);
  const hasUnseenFlagged = paidZeroFeeFlags.some(
    (flag) => !dismissedFlaggedEmails.has(flag.person.email.trim().toLowerCase()),
  );
  const paidZeroFeeAlertOpen =
    paidZeroFeeFlags.length > 0 && (manualAlertOpen || hasUnseenFlagged);
  const dismissPaidZeroFeeAlert = () => {
    setManualAlertOpen(false);
    setDismissedFlaggedEmails((prev) => {
      const next = new Set(prev);
      for (const flag of paidZeroFeeFlags) {
        next.add(flag.person.email.trim().toLowerCase());
      }
      return next;
    });
  };
  const categoryOptions = useMemo(() => {
    const names = new Set(allByCategory.keys());
    if (showDetail) {
      for (const item of earningsQuery.data?.registration_by_category ?? []) {
        names.add(item.category || "Unknown");
      }
    }
    for (const name of selectedCategories) names.add(name);
    return [...names].toSorted(
      (a, b) => (allByCategory.get(b) ?? 0) - (allByCategory.get(a) ?? 0) || a.localeCompare(b),
    );
  }, [allByCategory, earningsQuery.data?.registration_by_category, selectedCategories, showDetail]);
  const paperOptions = useMemo(() => {
    if (!showDetail) return [] as RegistrationPaper[];
    const byId = new Map<string, RegistrationPaper>();
    for (const person of people) {
      for (const paper of person.papers ?? []) {
        const id = paper.paper_id.trim();
        if (!id || byId.has(id)) continue;
        byId.set(id, { paper_id: id, title: paper.title.trim() });
      }
    }
    if (search.paper && !byId.has(search.paper)) {
      byId.set(search.paper, { paper_id: search.paper, title: "" });
    }
    return [...byId.values()].toSorted(
      (a, b) =>
        a.title.localeCompare(b.title, undefined, { sensitivity: "base" }) ||
        a.paper_id.localeCompare(b.paper_id, undefined, { numeric: true }),
    );
  }, [people, search.paper, showDetail]);
  const selectedPaper = showDetail
    ? paperOptions.find((paper) => paper.paper_id === search.paper)
    : undefined;
  const groupOptions = useMemo(
    () => (showDetail ? groupRegistrationOptions(groupById, search.group) : []),
    [groupById, search.group, showDetail],
  );
  const selectedGroup = showDetail
    ? groupOptions.find((option) => option.id === search.group)
    : undefined;
  const statusFilterActive = search.status === "pending" || search.status === "all";
  const hasListFilters = Boolean(
    query.trim() ||
      statusFilterActive ||
      (showDetail && search.stay) ||
      (canDesk && search.present) ||
      (canDesk && search.kit) ||
      search.mentee ||
      (showDetail && search.purpose) ||
      (showDetail && search.paper) ||
      (showDetail && search.group) ||
      (showDetail && search.paid) ||
      selectedCategories.length > 0,
  );
  const categoryFilterActive =
    selectedCategories.length > 0 &&
    !(
      categoryOptions.length > 0 &&
      selectedCategories.length === categoryOptions.length &&
      categoryOptions.every((name) => selectedCategories.includes(name))
    );
  const clearAllFilters = () => {
    setQuery("");
    navigate({
      search: (s) => ({
        ...s,
        q: undefined,
        status: undefined,
        stay: undefined,
        present: undefined,
        kit: undefined,
        mentee: undefined,
        purpose: undefined,
        category: undefined,
        paper: undefined,
        group: undefined,
        paid: undefined,
      }),
      replace: true,
    });
  };
  const selectGroup = (groupId: string) => {
    setQuery("");
    navigate({
      search: (s) => ({
        ...s,
        q: undefined,
        group: s.group === groupId ? undefined : groupId,
      }),
      replace: true,
    });
  };
  const view =
    search.view === "grid"
      ? "grid"
      : search.view === "table" || canDesk
        ? "table"
        : "grid";
  const sort = search.sort ?? "name";
  const dir = search.dir ?? "asc";
  const effectiveSort = !showDetail && (sort === "paid" || sort === "stay") ? "name" : sort;
  const listedPeople = useMemo(() => {
    const factor = dir === "asc" ? 1 : -1;
    const paidFor = (email: string) =>
      showDetail ? paidForEmail(receipts, email, withGst, search.purpose) : null;
    return visible.toSorted((a, b) => {
      const aFlag = flaggedByEmail.has(a.email.trim().toLowerCase()) ? 0 : 1;
      const bFlag = flaggedByEmail.has(b.email.trim().toLowerCase()) ? 0 : 1;
      if (aFlag !== bFlag) return aFlag - bFlag;
      return comparePeople(a, b, effectiveSort, factor, roomsById, paidFor);
    });
  }, [visible, flaggedByEmail, effectiveSort, dir, roomsById, receipts, withGst, search.purpose, showDetail]);
  const writeSort = (column: SortKey, nextDir: "asc" | "desc") => {
    if (!showDetail && (column === "paid" || column === "stay")) return;
    navigate({
      search: (s) => ({
        ...s,
        sort: column === "name" && nextDir === "asc" ? undefined : column,
        dir: nextDir === "asc" ? undefined : nextDir,
      }),
      replace: true,
    });
  };
  const scopedRevenue = useMemo(() => {
    if (!earningsQuery.data) return undefined;
    const emails = new Set(donePeople.map((person) => person.email.trim().toLowerCase()));
    return {
      ...earningsQuery.data,
      receipts: earningsQuery.data.receipts.filter((receipt) =>
        emails.has(receipt.email.trim().toLowerCase()),
      ),
    };
  }, [earningsQuery.data, donePeople]);
  const forbidden = regsQuery.error instanceof ApiError && regsQuery.error.failure === "forbidden";
  const snapshotMissing =
    regsQuery.error instanceof ApiError && regsQuery.error.failure === "unavailable";

  return (
    <div className="relative min-h-[100dvh]">
      <DeskAtmosphere accent="users" />
      <div className="relative mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-8 pb-28 sm:px-6 lg:py-10">
        <header className="flex flex-col gap-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <DeskEyebrow accent="users">Desk</DeskEyebrow>
              <h1 className="font-heading text-4xl tracking-tight sm:text-5xl">Registrations</h1>
              <div className="mt-3">
                <UsersDeskTabs current="registered" />
              </div>
              {!regsQuery.isPending ? (
                <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5">
                  <div className="flex items-baseline gap-2">
                    <p className="font-heading text-4xl leading-none tracking-tight tabular-nums text-emerald-600 sm:text-5xl dark:text-emerald-400">
                      {done}
                    </p>
                    <span className="text-sm font-medium text-muted-foreground">done</span>
                  </div>
                  {doneSplitLabel ? (
                    <p className="border-l pl-4 text-xs tabular-nums text-muted-foreground">
                      {doneSplitLabel}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
            <div className="flex shrink-0 items-center gap-3">
              {regsQuery.dataUpdatedAt ? <UpdatedAgo at={regsQuery.dataUpdatedAt} /> : null}
              {canSync ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setSyncOpen(true)}
                >
                  {sync.isPending ? <Spinner data-icon="inline-start" /> : <RotateCw data-icon="inline-start" />}
                  Sync
                </Button>
              ) : null}
            </div>
          </div>
        </header>

        {showDetail ? (
          <EarningsPanel
            revenue={scopedRevenue}
            loading={earningsQuery.isPending}
            error={earningsQuery.error}
            withGst={withGst}
            onWithGst={setWithGst}
            purpose={search.purpose}
            categories={selectedCategories}
            onPurpose={(purpose) =>
              navigate({ search: (s) => ({ ...s, purpose }), replace: true })
            }
            onToggleCategory={(name) =>
              navigate({
                search: (s) => ({ ...s, category: toggleCategory(categoryList(s.category), name) }),
                replace: true,
              })
            }
            counts={categoryCounts}
          />
        ) : (
          <RosterCountsPanel
            loading={regsQuery.isPending}
            error={regsQuery.error}
            counts={categoryCounts}
            done={done}
            split={doneSplit}
            categories={selectedCategories}
            onToggleCategory={(name) =>
              navigate({
                search: (s) => ({ ...s, category: toggleCategory(categoryList(s.category), name) }),
                replace: true,
              })
            }
          />
        )}

        {canDeskWrite ? (
          <Button
            type="button"
            size="lg"
            className="h-14 w-full rounded-2xl text-base font-semibold shadow-sm"
            nativeButton={false}
            render={<Link to="/users/check-in" />}
          >
            <UserCheck className="size-5" />
            Open check-in desk
          </Button>
        ) : null}

        <section className="flex flex-col gap-3">
          <SectionLabel count={regsQuery.isPending ? undefined : visible.length}>People</SectionLabel>
          <SearchField
            label="Search registrations"
            value={query}
            onChange={(value) => {
              setQuery(value);
              writeQuery(value);
            }}
            placeholder={
              showDetail
                ? "Search name, email, phone, affiliation, transaction id, or paper…"
                : "Search name, email, phone, affiliation, or category…"
            }
            className="h-9 w-full"
          />
          <div className="flex w-full flex-wrap items-center gap-2">
              <FilterMenu
                label="Status"
                value={listStatus === "pending" ? "Pending" : listStatus === "all" ? "All" : "Done"}
                current={listStatus}
                active={statusFilterActive}
                options={[
                  { id: "done", label: "Done" },
                  { id: "pending", label: "Pending" },
                  { id: "all", label: "All" },
                ]}
                onChange={(value) =>
                  navigate({
                    search: (s) => ({
                      ...s,
                      status: value === "pending" || value === "all" ? value : undefined,
                    }),
                    replace: true,
                  })
                }
              />
              {showDetail ? (
                <FilterMenu
                  label="Stay"
                  value={
                    search.stay === "with" ? "With stay" : search.stay === "without" ? "No stay" : "Any"
                  }
                  current={search.stay ?? ""}
                  active={Boolean(search.stay)}
                  options={[
                    { id: "", label: "Any" },
                    { id: "with", label: "With stay" },
                    { id: "without", label: "No stay" },
                  ]}
                  onChange={(value) =>
                    navigate({
                      search: (s) => ({
                        ...s,
                        stay: value === "with" || value === "without" ? value : undefined,
                      }),
                      replace: true,
                    })
                  }
                />
              ) : null}
              {canDesk ? (
                <FilterMenu
                  label="Present"
                  value={
                    search.present === "yes" ? "Present" : search.present === "no" ? "Not present" : "Any"
                  }
                  current={search.present ?? ""}
                  active={Boolean(search.present)}
                  options={[
                    { id: "", label: "Any" },
                    { id: "yes", label: "Present" },
                    { id: "no", label: "Not present" },
                  ]}
                  onChange={(value) =>
                    navigate({
                      search: (s) => ({
                        ...s,
                        present: value === "yes" || value === "no" ? value : undefined,
                      }),
                      replace: true,
                    })
                  }
                />
              ) : null}
              <FilterMenu
                label="Mentee"
                value={
                  search.mentee === "yes" ? "Mentees" : search.mentee === "no" ? "Not mentees" : "Any"
                }
                current={search.mentee ?? ""}
                active={Boolean(search.mentee)}
                options={[
                  { id: "", label: "Any" },
                  { id: "yes", label: "Mentees" },
                  { id: "no", label: "Not mentees" },
                ]}
                onChange={(value) =>
                  navigate({
                    search: (s) => ({
                      ...s,
                      mentee: value === "yes" || value === "no" ? value : undefined,
                    }),
                    replace: true,
                  })
                }
              />
              {canDesk ? (
                <FilterMenu
                  label="Kit"
                  value={
                    search.kit === "yes" ? "Kit issued" : search.kit === "no" ? "No kit" : "Any"
                  }
                  current={search.kit ?? ""}
                  active={Boolean(search.kit)}
                  options={[
                    { id: "", label: "Any" },
                    { id: "yes", label: "Kit issued" },
                    { id: "no", label: "No kit" },
                  ]}
                  onChange={(value) =>
                    navigate({
                      search: (s) => ({
                        ...s,
                        kit: value === "yes" || value === "no" ? value : undefined,
                      }),
                      replace: true,
                    })
                  }
                />
              ) : null}
              <FilterMultiMenu
                label="User type"
                active={categoryFilterActive}
                value={
                  selectedCategories.length === 0
                    ? "All"
                    : selectedCategories.length === categoryOptions.length && categoryOptions.length > 0
                      ? "All"
                      : selectedCategories.length === 1
                        ? selectedCategories[0]!
                        : `${selectedCategories.length} selected`
                }
                selected={selectedCategories}
                options={categoryOptions.map((name) => ({ id: name, label: name }))}
                onToggle={(name) =>
                  navigate({
                    search: (s) => ({ ...s, category: toggleCategory(categoryList(s.category), name) }),
                    replace: true,
                  })
                }
                onSelectAll={() =>
                  navigate({
                    search: (s) => ({
                      ...s,
                      category: categoryOptions.length ? categoryOptions : undefined,
                    }),
                    replace: true,
                  })
                }
                onClear={() =>
                  navigate({ search: (s) => ({ ...s, category: undefined }), replace: true })
                }
                grow
              />
              {showDetail ? (
                <GroupFilterMenu
                  current={search.group ?? ""}
                  selected={selectedGroup}
                  options={groupOptions}
                  onChange={(value) =>
                    navigate({
                      search: (s) => ({ ...s, group: value || undefined }),
                      replace: true,
                    })
                  }
                />
              ) : null}
              {showDetail ? (
                <FilterMenu
                  label="Paper"
                  value={selectedPaper ? paperMenuLabel(selectedPaper) : "All"}
                  current={search.paper ?? ""}
                  active={Boolean(search.paper)}
                  wide
                  options={[
                    { id: "", label: "All" },
                    ...paperOptions.map((paper) => ({
                      id: paper.paper_id,
                      label: paperMenuLabel(paper),
                    })),
                  ]}
                  onChange={(value) =>
                    navigate({
                      search: (s) => ({ ...s, paper: value || undefined }),
                      replace: true,
                    })
                  }
                />
              ) : null}
            {hasListFilters ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-9 shrink-0 rounded-lg px-2.5 text-xs text-muted-foreground hover:text-foreground"
                onClick={clearAllFilters}
              >
                Clear all
              </Button>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
              {view === "grid" ? (
                <SortMenu
                  sort={effectiveSort}
                  dir={dir}
                  showPaid={showDetail}
                  onSort={(column) => writeSort(column, "asc")}
                  onToggleDir={() => writeSort(effectiveSort, dir === "asc" ? "desc" : "asc")}
                />
              ) : null}
              {showDetail ? (
                <Button
                  type="button"
                  size="lg"
                  variant="outline"
                  className="rounded-lg px-2.5 text-xs [&_svg:not([class*='size-'])]:size-3.5"
                  disabled={!earningsQuery.data}
                  onClick={() =>
                    downloadEarningsCsv(
                      (earningsQuery.data?.receipts ?? []).filter((receipt) => {
                        if (search.purpose && receipt.purpose !== search.purpose) return false;
                        if (
                          selectedCategories.length > 0 &&
                          !inSelectedCategories(receipt.category || "Unknown", selectedCategories)
                        )
                          return false;
                        return visible.some(
                          (person) =>
                            person.email.trim().toLowerCase() === receipt.email.trim().toLowerCase(),
                        );
                      }),
                      affiliationByEmail(people),
                    )
                  }
                >
                  <Download />
                  Export CSV
                </Button>
              ) : null}
              <div aria-label="View" className="inline-flex rounded-lg bg-muted p-0.5">
                {(
                  [
                    { id: "grid" as const, label: "Grid", icon: LayoutGrid },
                    { id: "table" as const, label: "Table", icon: Table2 },
                  ] as const
                ).map((opt) => {
                  const selected = view === opt.id;
                  const Icon = opt.icon;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={selected}
                      className={cn(
                        "inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium",
                        selected
                          ? "bg-background text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                      onClick={() =>
                        navigate({
                          search: (s) => ({
                            ...s,
                            view: opt.id,
                          }),
                          replace: true,
                        })
                      }
                    >
                      <Icon className="size-3.5" />
                      <span className="hidden sm:inline">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
          </div>
          {visibleFlags.length > 0 ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-sm text-red-800 dark:text-red-200"
            >
              <div className="flex min-w-0 items-center gap-2">
                <AlertTriangle className="size-4 shrink-0 text-red-600 dark:text-red-400" />
                <p className="min-w-0 text-pretty">
                  <span className="font-medium">
                    {visibleFlags.length} zero-fee{" "}
                    {visibleFlags.length === 1 ? "registration has" : "registrations have"} paid &gt; ₹0
                  </span>{" "}
                  <span className="text-red-700/80 dark:text-red-200/80">
                    — highlighted at the top of the list.
                  </span>
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 rounded-full border-red-500/40 bg-background/80 text-red-700 hover:bg-red-500/15 dark:text-red-200"
                onClick={() => setManualAlertOpen(true)}
              >
                View alert
              </Button>
            </div>
          ) : null}

        {regsQuery.isPending ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Skeleton className="h-36 rounded-2xl" />
            <Skeleton className="h-36 rounded-2xl" />
          </div>
        ) : regsQuery.error ? (
          <Empty className="rounded-3xl border bg-card/80 backdrop-blur">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                {forbidden ? <ShieldAlert /> : <Users />}
              </EmptyMedia>
              <EmptyTitle>
                {forbidden
                  ? "No access"
                  : snapshotMissing
                    ? "Snapshot not ready"
                    : "Couldn't load registrations"}
              </EmptyTitle>
              <EmptyDescription>
                {regsQuery.error instanceof ApiError
                  ? regsQuery.error.message
                  : "Try again in a moment."}
              </EmptyDescription>
            </EmptyHeader>
            {!forbidden ? (
              <EmptyContent>
                {snapshotMissing && canSync ? (
                  <Button type="button" className="rounded-full" onClick={() => setSyncOpen(true)}>
                    Sync now
                  </Button>
                ) : (
                  <Button type="button" className="rounded-full" onClick={() => regsQuery.refetch()}>
                    Try again
                  </Button>
                )}
              </EmptyContent>
            ) : null}
          </Empty>
        ) : visible.length === 0 ? (
          <Empty className="rounded-3xl border bg-card/80 backdrop-blur">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                {hasListFilters ? <SearchX /> : <BadgeCheck />}
              </EmptyMedia>
              <EmptyTitle>{hasListFilters ? "No matches" : "No registrations"}</EmptyTitle>
              <EmptyDescription>
                {hasListFilters
                  ? "Try another search or clear the filters."
                  : canSync
                    ? "Run Sync to refresh the conference snapshot from ACM."
                    : "A Registrations admin syncs the roster."}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : view === "table" ? (
              <RegistrationsTable
                people={listedPeople}
                roomsById={roomsById}
                flaggedByEmail={flaggedByEmail}
                groupById={groupById}
                showDetail={showDetail}
                showStayLink={showStayLinks}
                canDesk={canDesk}
                menteeByEmail={menteeByEmail}
                receipts={receipts}
                withGst={withGst}
                purpose={search.purpose}
                onSelectGroup={selectGroup}
                paidFor={(email) =>
                  showDetail ? paidForEmail(receipts, email, withGst, search.purpose) : null
                }
                sort={sort}
                dir={dir}
                onSort={(column) => {
                  const nextDir = sort === column && dir === "asc" ? "desc" : "asc";
                  writeSort(column, nextDir);
                }}
              />
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3">
                {listedPeople.map((person) => (
                  <RegistrationCard
                    key={person.email}
                    person={person}
                    flagged={flaggedByEmail.get(person.email.trim().toLowerCase())}
                    room={showDetail && person.stay ? roomsById.get(person.stay.room_id) : undefined}
                    groupMembers={person.group ? groupById.get(person.group.id) : undefined}
                    showDetail={showDetail}
                    showStayLink={showStayLinks}
                    canDesk={canDesk}
                    mentee={menteeByEmail.get(person.email.trim().toLowerCase())}
                    receipts={receipts}
                    withGst={withGst}
                    purpose={search.purpose}
                    onSelectGroup={selectGroup}
                    paid={
                      showDetail
                        ? paidForEmail(receipts, person.email, withGst, search.purpose)
                        : null
                    }
                  />
                ))}
              </div>
        )}
        </section>
      </div>

      <ConfirmDialog
        open={syncOpen}
        onOpenChange={setSyncOpen}
        title="Refresh the registrations snapshot?"
        description="Pulls the latest ACM Compute roster and revenue into Convene. List and earnings keep showing the previous snapshot if this fails."
        confirmLabel="Sync now"
        cancelLabel="Cancel"
        destructive={false}
        pending={sync.isPending}
        onConfirm={() => {
          void sync
            .mutateAsync()
            .then((report) => {
              setSyncOpen(false);
              toast.success(
                `Synced ${report.done} done registration${report.done === 1 ? "" : "s"}`,
              );
            })
            .catch((err: unknown) => {
              toast.error(err instanceof ApiError ? err.message : "Sync failed");
            });
        }}
      />

      <AlertDialog
        open={paidZeroFeeAlertOpen}
        onOpenChange={(open) => {
          if (!open) dismissPaidZeroFeeAlert();
          else setManualAlertOpen(true);
        }}
      >
        <AlertDialogContent className="data-[size=default]:max-w-md data-[size=default]:sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-red-500/15 text-red-600 dark:text-red-400">
              <AlertTriangle />
            </AlertDialogMedia>
            <AlertDialogTitle>Payment on zero-fee registration</AlertDialogTitle>
            <AlertDialogDescription>
              Organiser, Keynote Speaker, and Sponsor have ₹0 registration fee, but{" "}
              {paidZeroFeeFlags.length === 1
                ? "this registration has"
                : `${paidZeroFeeFlags.length} registrations have`}{" "}
              paid &gt; ₹0. They are pinned and highlighted at the top of the list.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <ul className="flex max-h-60 list-none flex-col gap-2 overflow-y-auto p-0">
            {paidZeroFeeFlags.map((flag) => (
              <li
                key={flag.person.email}
                className="flex items-start justify-between gap-3 rounded-xl border border-red-500/30 bg-red-500/[0.06] px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-foreground">
                    {displayName(flag.person.name)}
                  </p>
                  <p className="truncate text-muted-foreground">{flag.person.email}</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {flag.person.category}
                    {flag.purposes.length > 0
                      ? ` · ${flag.purposes.map(paymentLabel).join(", ")}`
                      : ""}
                  </p>
                </div>
                <span className="shrink-0 font-mono text-sm font-semibold tabular-nums text-red-700 dark:text-red-300">
                  {formatRupees(flag.amount)}
                </span>
              </li>
            ))}
          </ul>
          <AlertDialogFooter>
            <AlertDialogAction onClick={dismissPaidZeroFeeAlert}>
              Got it
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function statusLabel(status: RegistrationStatus) {
  return status === "done" ? "Done" : "Pending";
}

function StatusBadge({ status }: { status: RegistrationStatus }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 rounded-full px-2 py-0.5 text-[0.65rem] font-medium tracking-wide uppercase",
        status === "done"
          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
          : "bg-amber-500/15 text-amber-800 dark:text-amber-300",
      )}
    >
      {statusLabel(status)}
    </span>
  );
}

function StayButton({
  person,
  room,
  showStayLink,
}: {
  person: Registration;
  room?: RoomRef;
  showStayLink: boolean;
}) {
  const stay = person.stay;
  if (!stay) {
    const complimentary = person.complimentary_stay;
    if (complimentary?.check_in_at && complimentary.check_out_at) {
      const windowLabel = stayWindowLabel(complimentary.check_in_at, complimentary.check_out_at);
      const isOrganizer = isOrgTeamCategory(person.category);
      const triggerLabel = isOrganizer
        ? "Organizer room not allocated yet (complimentary)"
        : "Room not allocated yet (complimentary)";
      return (
        <Tooltip>
          <TooltipTrigger
            type="button"
            delay={0}
            title={triggerLabel}
            className={cn(
              "inline-flex h-8 max-w-full min-w-0 items-center rounded-full border px-2.5 text-xs font-medium shadow-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              isOrganizer
                ? "border-red-500/30 bg-red-500/10 text-red-700 hover:bg-red-500/15 dark:text-red-300"
                : "border-violet-500/30 bg-violet-500/10 text-violet-800 hover:bg-violet-500/15 dark:text-violet-200",
            )}
          >
            <span className="min-w-0 truncate">{triggerLabel}</span>
          </TooltipTrigger>
          <TooltipContent side="top" align="start" className="max-w-xs whitespace-normal text-pretty">
            <div className="flex flex-col gap-0.5 text-left">
              <p className="font-medium">Complimentary</p>
              {windowLabel ? <p>{windowLabel}</p> : null}
              <p className="opacity-80">Room not allocated yet</p>
            </div>
          </TooltipContent>
        </Tooltip>
      );
    }
    return (
      <span className="inline-flex max-w-full items-center rounded-md border border-border/60 bg-muted/30 px-2 py-1 text-foreground/70">
        No stay booked
      </span>
    );
  }
  const windowLabel = stayWindowLabel(stay.check_in_at, stay.check_out_at);
  const isLink = Boolean(showStayLink && room);
  const hostelName = room?.poolName.trim() || "";
  const roomNumber = room?.number.trim() || "";
  const triggerLabel =
    hostelName && roomNumber
      ? `${hostelName} · ${roomNumber}`
      : hostelName || roomNumber || allotmentStatusLabel(stay.status);
  const isOrganizer = isOrgTeamCategory(person.category);
  const triggerClass = cn(
    "inline-flex h-8 max-w-full min-w-0 items-center rounded-full border px-2.5 text-xs font-medium shadow-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
    isOrganizer
      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-300"
      : isLink
        ? "border-indigo-500/30 bg-indigo-500/10 text-indigo-700 hover:bg-indigo-500/15 dark:text-indigo-300"
        : "bg-card/80 text-muted-foreground hover:bg-muted hover:text-foreground",
  );
  const detail = (
    <div className="flex flex-col gap-0.5 text-left">
      <p className="font-medium">{allotmentStatusLabel(stay.status)}</p>
      {windowLabel ? <p>{windowLabel}</p> : null}
      {room ? (
        <p>
          {room.poolName} · {room.number}
        </p>
      ) : null}
      {isLink ? <p className="opacity-80">Click to open room</p> : null}
    </div>
  );
  const label = <span className="min-w-0 truncate">{triggerLabel}</span>;
  return (
    <Tooltip>
      {isLink ? (
        <TooltipTrigger
          delay={0}
          render={
            <Link
              to="/stay/pools/$poolId/rooms/$roomId"
              params={{ poolId: room!.poolId, roomId: stay.room_id }}
              className={triggerClass}
              title={triggerLabel}
            />
          }
        >
          {label}
        </TooltipTrigger>
      ) : (
        <TooltipTrigger type="button" delay={0} className={triggerClass} title={triggerLabel}>
          {label}
        </TooltipTrigger>
      )}
      <TooltipContent side="top" align="start" className="max-w-xs whitespace-normal text-pretty">
        {detail}
      </TooltipContent>
    </Tooltip>
  );
}

function affiliationByEmail(people: Registration[]) {
  const map = new Map<string, string>();
  for (const person of people) {
    const affiliation = person.affiliation.trim();
    if (!affiliation) continue;
    map.set(person.email.trim().toLowerCase(), affiliation);
  }
  return map;
}

function comparePeople(
  a: Registration,
  b: Registration,
  sort: SortKey,
  factor: number,
  roomsById: Map<string, RoomRef>,
  paidFor: (email: string) => number | null,
) {
  let primary = 0;
  if (sort === "name") {
    primary = a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
  } else if (sort === "status") {
    primary = a.status.localeCompare(b.status);
  } else if (sort === "category") {
    primary = (a.category || "Unknown").localeCompare(b.category || "Unknown", undefined, {
      sensitivity: "base",
    });
  } else if (sort === "paid") {
    const ap = paidFor(a.email);
    const bp = paidFor(b.email);
    if (ap == null && bp == null) primary = 0;
    else if (ap == null) return 1;
    else if (bp == null) return -1;
    else primary = ap - bp;
  } else if (sort === "affiliation") {
    const aa = a.affiliation.trim();
    const bb = b.affiliation.trim();
    if (!aa && !bb) primary = 0;
    else if (!aa) return 1;
    else if (!bb) return -1;
    else primary = aa.localeCompare(bb, undefined, { sensitivity: "base" });
  } else {
    const aStay = hasStay(a) ? 0 : 1;
    const bStay = hasStay(b) ? 0 : 1;
    primary = aStay - bStay;
    if (primary === 0) primary = staySortLabel(a, roomsById).localeCompare(staySortLabel(b, roomsById), undefined, {
      sensitivity: "base",
      numeric: true,
    });
  }
  if (primary !== 0) return primary * factor;
  return a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
    || a.email.localeCompare(b.email, undefined, { sensitivity: "base" });
}

function staySortLabel(person: Registration, roomsById: Map<string, RoomRef>) {
  if (person.stay) {
    const room = roomsById.get(person.stay.room_id);
    if (room) return `${room.poolName} · ${room.number}`;
    return allotmentStatusLabel(person.stay.status);
  }
  const complimentary = person.complimentary_stay;
  if (complimentary?.check_in_at && complimentary.check_out_at) {
    return stayWindowLabel(complimentary.check_in_at, complimentary.check_out_at) ?? "complimentary";
  }
  return "";
}

function SortHead({
  label,
  column,
  sort,
  dir,
  onSort,
}: {
  label: string;
  column: SortKey;
  sort: SortKey;
  dir: "asc" | "desc";
  onSort: (column: SortKey) => void;
}) {
  const active = sort === column;
  const Icon = dir === "asc" ? ChevronUp : ChevronDown;
  return (
    <TableHead aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : "none"}>
      <button type="button" className="inline-flex items-center gap-0.5 text-left" onClick={() => onSort(column)}>
        {label}
        {active ? <Icon className="size-3.5 shrink-0 opacity-60" aria-hidden /> : null}
      </button>
    </TableHead>
  );
}

function RegistrationsTable({
  people,
  roomsById,
  flaggedByEmail,
  groupById,
  showDetail,
  showStayLink,
  canDesk,
  menteeByEmail,
  receipts,
  withGst,
  purpose,
  onSelectGroup,
  paidFor,
  sort,
  dir,
  onSort,
}: {
  people: Registration[];
  roomsById: Map<string, RoomRef>;
  flaggedByEmail: Map<string, PaidZeroFeeFlag>;
  groupById: Map<string, Registration[]>;
  showDetail: boolean;
  showStayLink: boolean;
  canDesk: boolean;
  menteeByEmail: Map<string, Mentee>;
  receipts: RevenueReceipt[];
  withGst: boolean;
  purpose?: string;
  onSelectGroup: (groupId: string) => void;
  paidFor: (email: string) => number | null;
  sort: SortKey;
  dir: "asc" | "desc";
  onSort: (column: SortKey) => void;
}) {
  return (
    <div className="overflow-hidden rounded-2xl border bg-card/80 backdrop-blur">
      <Table>
        <TableHeader>
          <TableRow>
            <SortHead label="Person" column="name" sort={sort} dir={dir} onSort={onSort} />
            {canDesk ? <TableHead>On-site</TableHead> : null}
            <SortHead label="Status" column="status" sort={sort} dir={dir} onSort={onSort} />
            <SortHead label="Role" column="category" sort={sort} dir={dir} onSort={onSort} />
            <SortHead label="Affiliation" column="affiliation" sort={sort} dir={dir} onSort={onSort} />
            {showDetail ? (
              <>
                <SortHead label="Paid" column="paid" sort={sort} dir={dir} onSort={onSort} />
                <SortHead label="Stay" column="stay" sort={sort} dir={dir} onSort={onSort} />
              </>
            ) : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {people.map((person) => {
            const paid = paidFor(person.email);
            const flagged = flaggedByEmail.get(person.email.trim().toLowerCase());
            const groupMembers = person.group ? groupById.get(person.group.id) : undefined;
            return (
            <TableRow
              key={person.email}
              className={
                flagged
                  ? "bg-red-500/[0.06] hover:bg-red-500/[0.1] dark:bg-red-500/10"
                  : undefined
              }
            >
              <TableCell className="whitespace-normal">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-medium">{displayName(person.name)}</span>
                    <MenteeMark
                      isMentee={person.mentee}
                      profile={menteeByEmail.get(person.email.trim().toLowerCase())}
                    />
                    {flagged ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-red-500/15 px-2 py-0.5 text-[0.65rem] font-medium text-red-700 dark:text-red-300">
                        <AlertTriangle className="size-3 shrink-0" />
                        Zero-fee role paid {formatRupees(flagged.amount)}
                      </span>
                    ) : null}
                  </div>
                  <CopyField value={person.email} label="email" className="text-xs text-foreground/75" />
                  {person.phone ? (
                    <CopyField value={person.phone} label="phone" className="text-xs text-foreground/75" />
                  ) : null}
                </div>
              </TableCell>
              {canDesk ? (
                <TableCell>
                  <DeskStatus person={person} layout="stack" />
                </TableCell>
              ) : null}
              <TableCell>
                <StatusBadge status={person.status} />
              </TableCell>
              <TableCell className="max-w-[16rem] whitespace-normal">
                <div className="flex min-w-0 flex-col items-start gap-1">
                  <RoleWithPapersButton
                    category={person.category}
                    papers={showDetail ? person.papers : undefined}
                  />
                  {showDetail && person.group ? (
                    <GroupAffiliationTag
                      group={person.group}
                      memberCount={groupMembers?.length}
                      onSelect={onSelectGroup}
                    />
                  ) : null}
                </div>
              </TableCell>
              <TableCell className="max-w-[14rem] whitespace-normal">
                {person.affiliation.trim() ? (
                  person.affiliation.trim()
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </TableCell>
              {showDetail ? (
                <>
                  <TableCell>
                    <PaidAmountButton
                      paid={paid}
                      ids={person.registration_transaction_ids}
                      receipts={receiptsForEmail(receipts, person.email, purpose)}
                      group={person.group}
                      groupMembers={groupMembers}
                      groupReceipts={groupRegistrationReceipts(receipts, person.group)}
                      purpose={purpose}
                      onSelectGroup={onSelectGroup}
                      withGst={withGst}
                    />
                  </TableCell>
                  <TableCell>
                    <StayButton
                      person={person}
                      room={person.stay ? roomsById.get(person.stay.room_id) : undefined}
                      showStayLink={showStayLink}
                    />
                  </TableCell>
                </>
              ) : null}
            </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

function RegistrationCard({
  person,
  flagged,
  room,
  groupMembers,
  showDetail,
  showStayLink,
  canDesk,
  mentee,
  receipts,
  withGst,
  purpose,
  onSelectGroup,
  paid,
}: {
  person: Registration;
  flagged?: PaidZeroFeeFlag;
  room?: RoomRef;
  groupMembers?: Registration[];
  showDetail: boolean;
  showStayLink: boolean;
  canDesk: boolean;
  mentee?: Mentee;
  receipts: RevenueReceipt[];
  withGst: boolean;
  purpose?: string;
  onSelectGroup: (groupId: string) => void;
  paid: number | null;
}) {
  return (
    <article
      className={cn(
        "flex flex-col rounded-2xl border bg-card/80 shadow-sm backdrop-blur",
        flagged && "border-red-500/60 bg-red-500/[0.06] ring-1 ring-red-500/25 dark:bg-red-500/10",
      )}
    >
      {flagged ? (
        <div className="flex items-center gap-1.5 rounded-t-[15px] border-b border-red-500/25 bg-red-500/12 px-3 py-1.5 text-[11px] font-medium text-red-700 dark:text-red-300">
          <AlertTriangle className="size-3.5 shrink-0" />
          <span className="truncate">Zero-fee role paid {formatRupees(flagged.amount)}</span>
        </div>
      ) : null}
      <div className="flex items-start justify-between gap-2 px-3 pt-2.5">
        <div className="min-w-0">
          <h2 className="line-clamp-2 text-pretty font-medium leading-snug">{displayName(person.name)}</h2>
          {person.affiliation.trim() ? (
            <Tooltip>
              <TooltipTrigger
                delay={0}
                render={
                  <p
                    tabIndex={0}
                    className="mt-0.5 mb-2.5 flex min-w-0 cursor-default items-start gap-1 rounded-sm text-xs text-foreground/75 outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                  />
                }
              >
                <Building2 className="mt-0.5 size-3 shrink-0" />
                <span className="line-clamp-2 text-pretty">{person.affiliation.trim()}</span>
              </TooltipTrigger>
              <TooltipContent side="top" align="start" className="max-w-xs whitespace-normal text-pretty">
                {person.affiliation.trim()}
              </TooltipContent>
            </Tooltip>
          ) : null}
        </div>
        <StatusBadge status={person.status} />
      </div>
      <div className="flex min-w-0 flex-col gap-0.5 px-3 py-2 text-xs text-foreground/75">
        <span className="inline-flex min-w-0 items-center gap-1">
          <Mail className="size-3 shrink-0" />
          <CopyField value={person.email} label="email" className="flex-1 text-xs text-foreground/75" />
        </span>
        {person.phone ? (
          <span className="inline-flex min-w-0 items-center gap-1">
            <Phone className="size-3 shrink-0" />
            <CopyField value={person.phone} label="phone" className="flex-1 text-xs text-foreground/75" />
          </span>
        ) : null}
        <div className="flex flex-wrap items-center gap-1.5">
          <RoleWithPapersButton
            category={person.category}
            papers={showDetail ? person.papers : undefined}
            withIcon
          />
          <MenteeMark isMentee={person.mentee} profile={mentee} />
        </div>
        {showDetail && person.group ? (
          <div className="mt-1">
            <GroupAffiliationTag
              group={person.group}
              memberCount={groupMembers?.length}
              onSelect={onSelectGroup}
            />
          </div>
        ) : null}
        {canDesk ? (
          <div className="mt-1.5">
            <DeskStatus person={person} />
          </div>
        ) : null}
      </div>
      {showDetail ? (
        <div className="mt-auto flex items-center justify-between gap-2 border-t px-3 py-2 text-xs">
          <div className="min-w-0 flex-1">
            <StayButton person={person} room={room} showStayLink={showStayLink} />
          </div>
          <PaidAmountButton
            paid={paid}
            ids={person.registration_transaction_ids}
            receipts={receiptsForEmail(receipts, person.email, purpose)}
            group={person.group}
            groupMembers={groupMembers}
            groupReceipts={groupRegistrationReceipts(receipts, person.group)}
            purpose={purpose}
            onSelectGroup={onSelectGroup}
            withGst={withGst}
          />
        </div>
      ) : null}
    </article>
  );
}

function RoleWithPapersButton({
  category,
  papers,
  withIcon = false,
}: {
  category: string;
  papers?: RegistrationPaper[] | null;
  withIcon?: boolean;
}) {
  const label = category.trim();
  const list = (papers ?? []).filter((paper) => paper.paper_id.trim() || paper.title.trim());
  if (withIcon && !label && !list.length) return null;
  const roleText = label || "—";
  return (
    <div
      className={cn(
        "inline-flex min-w-0 max-w-full items-center gap-1",
        withIcon ? "text-xs text-muted-foreground" : "text-sm",
      )}
    >
      {withIcon ? <Users className="size-3 shrink-0" /> : null}
      <span className="min-w-0 truncate leading-snug">{roleText}</span>
      {list.length ? (
        <Popover>
          <PopoverTrigger
            type="button"
            aria-label={`Show ${list.length} paper${list.length === 1 ? "" : "s"}`}
            title="View submitted paper"
            className="inline-flex h-6 shrink-0 items-center gap-1 rounded-full border border-sky-500/30 bg-sky-500/10 px-2 text-[0.65rem] font-medium text-sky-800 outline-none hover:bg-sky-500/15 focus-visible:ring-3 focus-visible:ring-ring/50 dark:text-sky-200"
          >
            <FileText className="size-3 shrink-0" />
            {list.length === 1 ? "Paper" : `${list.length} papers`}
          </PopoverTrigger>
          <PopoverContent align="start" className="min-w-56 max-w-sm space-y-2 p-3">
            <p className="text-[0.7rem] font-medium tracking-wide text-muted-foreground uppercase">
              Paper{list.length === 1 ? "" : "s"}
            </p>
            <ul className="flex list-none flex-col gap-1.5 p-0">
              {list.map((paper) => {
                const title = paper.title.trim();
                const id = paper.paper_id.trim();
                return (
                  <li key={id || title} className="rounded-lg bg-muted/60 px-2.5 py-2">
                    {title ? (
                      <p className="text-pretty text-xs leading-snug break-words">{title}</p>
                    ) : null}
                    {id ? (
                      <p
                        className={cn(
                          "font-mono text-[0.65rem] tabular-nums text-muted-foreground",
                          title && "mt-0.5",
                        )}
                      >
                        {id}
                      </p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </PopoverContent>
        </Popover>
      ) : null}
    </div>
  );
}

function GroupAffiliationTag({
  group,
  memberCount,
  onSelect,
}: {
  group: RegistrationGroup;
  memberCount?: number;
  onSelect: (groupId: string) => void;
}) {
  const lead = displayName(group.coordinator_name || group.coordinator_email);
  const count = memberCount ?? 0;
  const label = group.is_coordinator
    ? count > 1
      ? `Registered group · ${count}`
      : "Group coordinator"
    : `Registered by ${lead}`;
  return (
    <button
      type="button"
      onClick={() => onSelect(group.id)}
      title={
        group.is_coordinator
          ? `Filter to all ${count || ""} people registered by ${lead}`.trim()
          : `Filter to ${lead}'s group`
      }
      className={cn(
        "inline-flex max-w-full items-center gap-1 rounded-full border px-2 py-0.5 text-[0.7rem] font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
        group.is_coordinator
          ? "border-sky-500/30 bg-sky-500/10 text-sky-800 hover:bg-sky-500/15 dark:text-sky-200"
          : "border-border/80 bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground",
      )}
    >
      <Users className="size-3 shrink-0" />
      <span className="min-w-0 truncate">{label}</span>
    </button>
  );
}

function PaidAmountButton({
  paid,
  ids,
  receipts,
  group,
  groupMembers,
  groupReceipts,
  purpose,
  onSelectGroup,
  withGst,
}: {
  paid: number | null;
  ids: string[] | null | undefined;
  receipts: RevenueReceipt[];
  group?: RegistrationGroup | null;
  groupMembers?: Registration[];
  groupReceipts?: RevenueReceipt[];
  purpose?: string;
  onSelectGroup?: (groupId: string) => void;
  withGst: boolean;
}) {
  const label = paid == null ? "—" : formatRupees(paid);
  // Rows come from the same receipts that compose `paid` (reg + stay, or purpose filter).
  // Fall back to registration txn ids when revenue has nothing for this email yet.
  const amountByTxn = new Map<string, number>();
  const purposeByTxn = new Map<string, string>();
  for (const receipt of receipts) {
    const key = receipt.transaction_id.trim();
    if (!key) continue;
    amountByTxn.set(key, (amountByTxn.get(key) ?? 0) + taken(receipt, withGst));
    if (!purposeByTxn.has(key) && receipt.purpose) {
      purposeByTxn.set(key, receipt.purpose);
    }
  }
  const fromReceipts = [...amountByTxn.keys()];
  const fromIds = (ids ?? []).map((id) => id.trim()).filter(Boolean);
  const list = fromReceipts.length > 0 ? fromReceipts : fromIds;

  const isMember = Boolean(group && !group.is_coordinator);
  const isCoordinator = Boolean(group?.is_coordinator);
  const sharedReceipts = !purpose || purpose === "registration" ? (groupReceipts ?? []) : [];
  const showGroupCoverage = isMember && (!purpose || purpose === "registration");
  const otherMembers = isCoordinator
    ? (groupMembers ?? []).filter(
        (member) =>
          member.email.trim().toLowerCase() !== group?.coordinator_email.trim().toLowerCase(),
      )
    : [];
  const groupCount = groupMembers?.length ?? 0;
  const leadName = group ? displayName(group.coordinator_name || group.coordinator_email) : "";

  if (!list.length && !showGroupCoverage) {
    const txnIds = fromIds;
    if (paid === 0 || txnIds.length > 0) {
      return (
        <Popover>
          <PopoverTrigger
            type="button"
            className={cn(
              "inline-flex h-8 shrink-0 items-center gap-1 rounded-full border px-2.5 text-sm font-medium tabular-nums shadow-sm outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
              paid === 0
                ? "border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200"
                : "border-border bg-card/80 text-foreground/70",
            )}
          >
            {paid === 0 ? "₹0 · unpaid" : label}
          </PopoverTrigger>
          <PopoverContent align="end" className="min-w-56 max-w-xs space-y-2 p-3">
            {txnIds.length > 0 ? (
              <>
                <p className="text-[0.7rem] font-medium tracking-wide text-muted-foreground uppercase">
                  Registration id{txnIds.length === 1 ? "" : "s"}
                </p>
                <ul className="flex list-none flex-col gap-1 p-0">
                  {txnIds.map((id) => (
                    <li key={id} className="rounded-lg bg-muted/60 px-2.5 py-1.5 font-mono text-xs break-all">
                      {id}
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="text-xs text-foreground/80">No payment recorded for this registration yet.</p>
            )}
          </PopoverContent>
        </Popover>
      );
    }
    return (
      <span className={cn("font-medium tabular-nums text-foreground/70", paid == null && "text-muted-foreground")}>
        {label}
      </span>
    );
  }

  const groupOnly = list.length === 0 && showGroupCoverage;
  const groupPlusOwn = list.length > 0 && showGroupCoverage;

  return (
    <Popover>
      <PopoverTrigger
        type="button"
        className={cn(
          "inline-flex shrink-0 items-center gap-1 rounded-full border bg-card/80 px-2.5 h-8 text-sm font-medium tabular-nums shadow-sm outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
          groupOnly
            ? "border-sky-500/30 bg-sky-500/10 text-xs text-sky-800 hover:bg-sky-500/15 dark:text-sky-200"
            : paid == null && "text-muted-foreground",
        )}
      >
        {groupOnly ? (
          <>
            <Users className="size-3.5 shrink-0" />
            <span>Via group</span>
          </>
        ) : (
          <>
            <span>{label}</span>
            {groupPlusOwn ? (
              <span className="text-[0.65rem] font-normal text-muted-foreground">+ group</span>
            ) : null}
          </>
        )}
      </PopoverTrigger>
      <PopoverContent align="end" className="min-w-64 max-w-xs space-y-2.5 p-3">
        {list.length > 0 ? (
          <div className="space-y-2">
            <p className="text-[0.7rem] font-medium tracking-wide text-muted-foreground uppercase">
              Transaction{list.length === 1 ? "" : "s"}
            </p>
            <ul className="flex list-none flex-col gap-1.5 p-0">
              {list.map((id) => {
                const amount = amountByTxn.get(id);
                const txnPurpose = purposeByTxn.get(id);
                return (
                  <li key={id} className="rounded-lg bg-muted/60 px-2.5 py-2">
                    <div className="flex items-start justify-between gap-3">
                      <p className="min-w-0 font-mono text-xs break-all tabular-nums">{id}</p>
                      {amount != null ? (
                        <p className="shrink-0 text-xs font-medium tabular-nums">{formatRupees(amount)}</p>
                      ) : null}
                    </div>
                    {txnPurpose ? (
                      <p className="mt-0.5 text-[0.65rem] text-muted-foreground">
                        {paymentLabel(txnPurpose)}
                        {isCoordinator && txnPurpose === "registration" && groupCount > 1
                          ? ` · covers ${groupCount} people`
                          : ""}
                      </p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}

        {showGroupCoverage && group ? (
          <div className={cn("space-y-1.5", list.length > 0 && "border-t pt-2.5")}>
            <p className="text-[0.7rem] font-medium tracking-wide text-muted-foreground uppercase">
              Group registration
            </p>
            <div className="rounded-lg border border-sky-500/20 bg-sky-500/[0.06] px-2.5 py-2 text-xs">
              <p className="font-medium text-foreground">Paid by {leadName}</p>
              {group.coordinator_email ? (
                <p className="truncate text-[0.7rem] text-muted-foreground">
                  {group.coordinator_email}
                </p>
              ) : null}
              {sharedReceipts.length > 0 ? (
                <div className="mt-1.5 space-y-1 border-t border-sky-500/15 pt-1.5">
                  {sharedReceipts.map((receipt) => (
                    <div key={receipt.transaction_id} className="flex items-start justify-between gap-2">
                      <span className="min-w-0 font-mono text-[0.68rem] break-all tabular-nums text-muted-foreground">
                        {receipt.transaction_id}
                      </span>
                      <span className="shrink-0 text-xs font-medium tabular-nums">
                        {formatRupees(taken(receipt, withGst))}
                      </span>
                    </div>
                  ))}
                  {groupCount > 1 ? (
                    <p className="text-[0.65rem] text-muted-foreground">
                      Combined payment for {groupCount} people
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
            {onSelectGroup ? (
              <button
                type="button"
                onClick={() => onSelectGroup(group.id)}
                className="text-xs font-medium text-sky-700 hover:underline dark:text-sky-300"
              >
                View all {groupCount > 1 ? `${groupCount} ` : ""}in group
              </button>
            ) : null}
          </div>
        ) : null}

        {isCoordinator && group && otherMembers.length > 0 ? (
          <div className="space-y-1.5 border-t pt-2.5">
            <p className="text-[0.7rem] font-medium tracking-wide text-muted-foreground uppercase">
              Also registered ({otherMembers.length})
            </p>
            <ul className="flex list-none flex-col gap-1 p-0 text-xs">
              {otherMembers.map((member) => (
                <li key={member.email} className="truncate text-muted-foreground">
                  {displayName(member.name)}
                </li>
              ))}
            </ul>
            {onSelectGroup ? (
              <button
                type="button"
                onClick={() => onSelectGroup(group.id)}
                className="text-xs font-medium text-sky-700 hover:underline dark:text-sky-300"
              >
                View all {groupCount} in group
              </button>
            ) : null}
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

function groupMenuValue(current: string, selected?: GroupRegistrationOption) {
  if (!current) return "All";
  if (current === GROUP_FILTER_ANY) return "Group registrations";
  if (current === GROUP_FILTER_COORDINATORS) return "Group coordinators";
  if (current === GROUP_FILTER_INDIVIDUAL) return "Individual";
  if (!selected) return current.slice(0, 8);
  const lead = displayName(selected.coordinatorName);
  return selected.affiliation ? `${lead} · ${selected.affiliation}` : lead;
}

function paperMenuLabel(paper: RegistrationPaper) {
  const title = paper.title.trim();
  const id = paper.paper_id.trim();
  if (title && id) return `${title} · ${id}`;
  return title || id;
}

function displayName(name: string) {
  return name
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase()
    .replace(/(^|[\s\-'])(\p{L})/gu, (_, boundary: string, letter: string) => {
      return boundary + letter.toLocaleUpperCase();
    });
}

function paymentLabel(purpose: string) {
  if (purpose === "registration") return "Registration";
  if (purpose === "accommodation") return "Accommodation";
  if (!purpose) return "Other";
  return purpose.charAt(0).toUpperCase() + purpose.slice(1);
}

function formatAgo(at: number) {
  const minutes = Math.max(0, Math.round((Date.now() - at) / 60_000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return `${days}d ago`;
}

function UpdatedAgo({ at }: { at: number }) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setTick((tick) => tick + 1), 30_000);
    return () => window.clearInterval(id);
  }, []);
  return <span className="text-xs tabular-nums text-muted-foreground">Updated {formatAgo(at)}</span>;
}

function filterMenuTriggerClass(active?: boolean) {
  return cn(
    "inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-sm shadow-sm outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 data-popup-open:bg-muted",
    active ? "border-sky-500/50 bg-sky-500/10 text-foreground" : "border-border bg-card/80",
  );
}

function FilterMultiMenu({
  label,
  value,
  selected,
  options,
  onToggle,
  onSelectAll,
  onClear,
  active,
  grow = false,
}: {
  label: string;
  value: string;
  selected: string[];
  options: { id: string; label: string }[];
  onToggle: (id: string) => void;
  onSelectAll: () => void;
  onClear: () => void;
  active?: boolean;
  grow?: boolean;
}) {
  const picked = new Set(selected);
  const allSelected = options.length > 0 && options.every((option) => picked.has(option.id));
  const menu = (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          filterMenuTriggerClass(active),
          grow && "w-full min-w-0 justify-between",
        )}
      >
        <span className="shrink-0 text-muted-foreground">{label}</span>
        <span className={cn("min-w-0 truncate", grow ? "flex-1 px-2 text-left" : "max-w-36")}>
          {value}
        </span>
        <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-72 min-w-56 p-1">
        <label className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent">
          <input
            type="checkbox"
            className="size-4 rounded accent-primary"
            checked={allSelected}
            onChange={() => {
              if (allSelected) onClear();
              else onSelectAll();
            }}
          />
          All
        </label>
        {options.map((option) => (
          <label
            key={option.id}
            className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent"
          >
            <input
              type="checkbox"
              className="size-4 rounded accent-primary"
              checked={picked.has(option.id)}
              onChange={() => onToggle(option.id)}
            />
            <span className="min-w-0 flex-1 whitespace-normal">{option.label}</span>
          </label>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
  if (!grow) return menu;
  return <div className="min-w-[9rem] flex-1">{menu}</div>;
}

const SORT_LABELS: Record<SortKey, string> = {
  name: "Name",
  status: "Status",
  category: "Role",
  affiliation: "Affiliation",
  paid: "Paid",
  stay: "Stay",
};

function SortMenu({
  sort,
  dir,
  showPaid,
  onSort,
  onToggleDir,
}: {
  sort: SortKey;
  dir: "asc" | "desc";
  showPaid: boolean;
  onSort: (column: SortKey) => void;
  onToggleDir: () => void;
}) {
  const options = (Object.keys(SORT_LABELS) as SortKey[]).filter(
    (key) => showPaid || (key !== "paid" && key !== "stay"),
  );
  const ascending = dir === "asc";
  return (
    <div className="inline-flex h-9 items-stretch overflow-hidden rounded-lg border bg-card/80 shadow-sm">
      <DropdownMenu>
        <DropdownMenuTrigger className="inline-flex items-center gap-1.5 px-2.5 text-xs outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 data-popup-open:bg-muted">
          <span className="text-muted-foreground">Sort</span>
          <span>{SORT_LABELS[sort]}</span>
          <ChevronDown className="size-3.5 text-muted-foreground" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-36">
          <DropdownMenuRadioGroup value={sort} onValueChange={(value) => onSort(value as SortKey)}>
            {options.map((option) => (
              <DropdownMenuRadioItem key={option} value={option}>
                {SORT_LABELS[option]}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <button
        type="button"
        aria-label={ascending ? "Ascending. Switch to descending" : "Descending. Switch to ascending"}
        title={ascending ? "Ascending" : "Descending"}
        className="inline-flex items-center border-l px-2 text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
        onClick={onToggleDir}
      >
        {ascending ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
      </button>
    </div>
  );
}

function GroupFilterMenu({
  current,
  selected,
  options,
  onChange,
}: {
  current: string;
  selected?: GroupRegistrationOption;
  options: GroupRegistrationOption[];
  onChange: (value: string) => void;
}) {
  const groupActive = Boolean(current);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={cn(filterMenuTriggerClass(groupActive), "shrink-0")}>
        <span className="text-muted-foreground">Group</span>
        <span className="max-w-48 truncate">{groupMenuValue(current, selected)}</span>
        <ChevronDown className="size-3.5 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="max-h-80 w-[min(24rem,calc(100vw-2rem))]"
      >
        <DropdownMenuRadioGroup value={current} onValueChange={onChange}>
          <DropdownMenuRadioItem value="">All</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value={GROUP_FILTER_ANY}>Group registrations</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value={GROUP_FILTER_COORDINATORS}>
            Group coordinators
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value={GROUP_FILTER_INDIVIDUAL}>Individual</DropdownMenuRadioItem>
          {options.length > 0 ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuLabel>Registered by</DropdownMenuLabel>
                {options.map((option) => (
                  <DropdownMenuRadioItem
                    key={option.id}
                    value={option.id}
                    className="items-start py-1.5 whitespace-normal"
                  >
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="truncate font-medium">
                          {displayName(option.coordinatorName)}
                        </span>
                        {option.memberCount > 0 ? (
                          <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                            {option.memberCount}
                          </span>
                        ) : null}
                      </div>
                      {option.affiliation ? (
                        <span className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
                          <Building2 className="size-3 shrink-0" />
                          <span className="line-clamp-2 text-pretty">{option.affiliation}</span>
                        </span>
                      ) : option.coordinatorEmail ? (
                        <span className="truncate text-xs text-muted-foreground">
                          {option.coordinatorEmail}
                        </span>
                      ) : null}
                    </div>
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuGroup>
            </>
          ) : null}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function FilterMenu({
  label,
  value,
  current,
  options,
  onChange,
  wide = false,
  active,
}: {
  label: string;
  value: string;
  current: string;
  options: { id: string; label: string }[];
  onChange: (value: string) => void;
  wide?: boolean;
  active?: boolean;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={cn(filterMenuTriggerClass(active), "shrink-0")}>
        <span className="text-muted-foreground">{label}</span>
        <span className={cn("truncate", wide ? "max-w-48" : "max-w-36")}>{value}</span>
        <ChevronDown className="size-3.5 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className={cn("max-h-72 min-w-44", wide && "w-[min(24rem,calc(100vw-2rem))]")}
      >
        <DropdownMenuRadioGroup value={current} onValueChange={onChange}>
          {options.map((option) => (
            <DropdownMenuRadioItem
              key={option.id || "all"}
              value={option.id}
              className={wide ? "items-start whitespace-normal" : undefined}
            >
              {option.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
