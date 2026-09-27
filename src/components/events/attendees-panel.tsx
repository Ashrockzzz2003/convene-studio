import {
  type ColumnDef,
  columnFilteringFeature,
  createFilteredRowModel,
  createSortedRowModel,
  type FilterFn,
  flexRender,
  rowSortingFeature,
  type SortingState,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import { cn } from "cn";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  DoorOpen,
  MoreHorizontal,
  NotebookPen,
  RotateCw,
  Search,
  Undo2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  GateNoteDialog,
  RegistrationDialog,
  WalkInDialog,
} from "@/components/events/person-dialogs";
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
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Kbd } from "@/components/ui/kbd";
import { Progress } from "@/components/ui/progress";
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
import { useCheckIn, useEntries, useRegistrations, useRemoveEntry } from "@/lib/events/queries";
import { formatTime } from "@/lib/events/timing";
import type { ConveneEvent, Entry } from "@/lib/events/types";

type Status = "expected" | "in" | "walk-in";

interface AttendeeRow {
  id: string;
  name: string;
  email: string | null;
  organization: string | null;
  registrationId: string | null;
  entry: Entry | null;
  status: Status;
}

type Filter = "all" | Status;

const features = tableFeatures({
  columnFilteringFeature,
  rowSortingFeature,
  filteredRowModel: createFilteredRowModel(),
  sortedRowModel: createSortedRowModel(),
});
type Features = typeof features;

const matchesSearch: FilterFn<Features, AttendeeRow> = (row, _columnId, value: string) => {
  const needle = value.trim().toLowerCase();
  if (!needle) return true;
  const { name, email, organization } = row.original;
  return [name, email, organization].some((field) => field?.toLowerCase().includes(needle));
};

const STATUS_ORDER: Record<Status, number> = { expected: 0, in: 1, "walk-in": 2 };

export function AttendeesPanel({
  event,
  canGate,
  canRegister,
  autoFocusSearch,
}: {
  event: ConveneEvent;
  canGate: boolean;
  canRegister: boolean;
  autoFocusSearch: boolean;
}) {
  const registrations = useRegistrations(event.id);
  const entries = useEntries(event.id, canGate);
  const checkIn = useCheckIn(event.id);
  const removeEntry = useRemoveEntry(event.id);

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sorting, setSorting] = useState<SortingState>([{ id: "attendee", desc: false }]);
  const [registering, setRegistering] = useState(false);
  const [walkIn, setWalkIn] = useState<string | null>(null);
  const [noteFor, setNoteFor] = useState<Entry | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const rows = useMemo<AttendeeRow[]>(() => {
    const byRegistration = new Map<string, Entry>();
    for (const entry of entries.data ?? []) {
      if (entry.registration_id) byRegistration.set(entry.registration_id, entry);
    }
    const roster = (registrations.data ?? []).map<AttendeeRow>((r) => {
      const entry = byRegistration.get(r.id) ?? null;
      return {
        id: r.id,
        name: r.name,
        email: r.email,
        organization: r.organization ?? null,
        registrationId: r.id,
        entry,
        status: entry ? "in" : "expected",
      };
    });
    const walkIns = (entries.data ?? [])
      .filter((e) => e.kind === "AD_HOC")
      .map<AttendeeRow>((e) => ({
        id: e.id,
        name: e.attendee_name,
        email: e.email ?? null,
        organization: e.organization ?? null,
        registrationId: null,
        entry: e,
        status: "walk-in",
      }));
    return [...roster, ...walkIns];
  }, [registrations.data, entries.data]);

  const counts = useMemo(() => {
    const c = { all: rows.length, expected: 0, in: 0, "walk-in": 0 };
    for (const row of rows) c[row.status] += 1;
    return c;
  }, [rows]);
  const registered = counts.expected + counts.in;

  const doCheckIn = (row: AttendeeRow) => {
    if (!row.registrationId) return;
    checkIn.mutate([row.registrationId], {
      onSuccess: ([entry]) => {
        setSearch("");
        searchRef.current?.focus();
        toast.success(`${row.name} checked in`, {
          id: `checkin-${row.id}`,
          action: entry
            ? { label: "Undo", onClick: () => removeEntry.mutate(entry.id) }
            : undefined,
        });
      },
      onError: (error) => toast.error(error.message || `Couldn't check in ${row.name}.`),
    });
  };

  const undo = (row: AttendeeRow) => {
    if (!row.entry) return;
    removeEntry.mutate(row.entry.id, {
      onSuccess: () =>
        toast.success(row.status === "walk-in" ? `Removed ${row.name}` : `${row.name} checked out`),
      onError: () => toast.error("Couldn't undo that. Please try again."),
    });
  };

  const columns = useMemo<ColumnDef<Features, AttendeeRow>[]>(
    () => [
      {
        id: "attendee",
        header: "Attendee",
        accessorFn: (row) => row.name,
        sortFn: (a, b) => a.original.name.localeCompare(b.original.name),
        filterFn: matchesSearch,
      },
      {
        id: "status",
        header: "Status",
        accessorFn: (row) => row.status,
        sortFn: (a, b) => STATUS_ORDER[a.original.status] - STATUS_ORDER[b.original.status],
        filterFn: (row, _id, value: Filter) => value === "all" || row.original.status === value,
      },
      {
        id: "time",
        header: "Checked in",
        accessorFn: (row) => row.entry?.entered_at ?? "",
        sortUndefined: "last",
      },
      {
        id: "note",
        header: "Gate note",
        accessorFn: (row) => row.entry?.gate_note ?? "",
        enableSorting: false,
      },
      {
        id: "actions",
        header: "Actions",
        enableSorting: false,
      },
    ],
    [],
  );

  const table = useTable({
    features,
    data: rows,
    columns,
    state: {
      sorting,
      columnFilters: [
        { id: "attendee", value: search },
        { id: "status", value: filter },
      ],
    },
    onSortingChange: setSorting,
    getRowId: (row) => row.id,
  });

  const visible = table.getRowModel().rows.map((r) => r.original);
  const onlyMatch =
    search.trim() && visible.length === 1 && visible[0]?.status === "expected" ? visible[0] : null;
  const pendingId = checkIn.isPending ? checkIn.variables?.[0] : undefined;

  const loading = registrations.isPending || (canGate && entries.isPending);
  const failed = registrations.error ?? entries.error;

  if (loading) {
    return (
      <div className="flex flex-col gap-3">
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-11 rounded-xl" />
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-14 rounded-xl" />
        ))}
      </div>
    );
  }

  if (failed) {
    return (
      <Empty className="rounded-2xl border border-dashed py-12">
        <EmptyHeader>
          <EmptyTitle>Couldn't load attendees</EmptyTitle>
          <EmptyDescription>{failed.message}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button
            variant="outline"
            className="rounded-full"
            onClick={() => {
              registrations.refetch();
              entries.refetch();
            }}
          >
            <RotateCw data-icon="inline-start" />
            Try again
          </Button>
        </EmptyContent>
      </Empty>
    );
  }

  const actions = (
    <div className="flex flex-wrap gap-2">
      {canGate ? (
        <Button variant="outline" className="h-10 rounded-full px-4" onClick={() => setWalkIn("")}>
          <DoorOpen data-icon="inline-start" />
          Walk-in
        </Button>
      ) : null}
      {canRegister ? (
        <Button
          variant="outline"
          className="h-10 rounded-full px-4"
          onClick={() => setRegistering(true)}
        >
          <UserPlus data-icon="inline-start" />
          Register
        </Button>
      ) : null}
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      {canGate ? (
        <div className="flex flex-col gap-3 rounded-2xl border bg-card p-4 sm:flex-row sm:items-center sm:gap-6">
          <div className="flex flex-1 flex-col gap-2">
            <div className="flex items-baseline gap-2">
              <span className="font-heading text-2xl tabular-nums">{counts.in}</span>
              <span className="text-sm text-muted-foreground">
                of {registered} registered checked in
                {counts["walk-in"]
                  ? ` · ${counts["walk-in"]} walk-in${counts["walk-in"] === 1 ? "" : "s"}`
                  : ""}
              </span>
            </div>
            <Progress
              value={registered ? (counts.in / registered) * 100 : 0}
              aria-label="Checked in"
              className="h-2"
            />
          </div>
          {actions}
        </div>
      ) : rows.length ? (
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">{registered} registered</p>
          {actions}
        </div>
      ) : null}

      {rows.length === 0 ? (
        <Empty className="rounded-2xl border border-dashed py-12">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Users />
            </EmptyMedia>
            <EmptyTitle>No one's registered yet</EmptyTitle>
            <EmptyDescription>
              {canRegister
                ? "Register attendees so the gate can check them in. People who turn up anyway can be let in as walk-ins."
                : canGate
                  ? "There's no roster yet. You can still let people in as walk-ins."
                  : "The hall team hasn't added a roster yet."}
            </EmptyDescription>
          </EmptyHeader>
          {canGate || canRegister ? <EmptyContent>{actions}</EmptyContent> : null}
        </Empty>
      ) : (
        <>
          <div className="flex flex-col gap-3">
            <InputGroup className="h-12 rounded-xl bg-surface">
              <InputGroupAddon>
                <Search />
              </InputGroupAddon>
              <InputGroupInput
                ref={searchRef}
                type="search"
                autoFocus={autoFocusSearch}
                aria-label="Search attendees"
                placeholder="Search name, email or organisation"
                enterKeyHint={onlyMatch ? "go" : "search"}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && onlyMatch && canGate) {
                    e.preventDefault();
                    doCheckIn(onlyMatch);
                  }
                  if (e.key === "Escape" && search) {
                    e.preventDefault();
                    setSearch("");
                  }
                }}
                className="text-base [&::-webkit-search-cancel-button]:hidden"
              />
              {search ? (
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    size="icon-xs"
                    aria-label="Clear search"
                    onClick={() => setSearch("")}
                  >
                    <X />
                  </InputGroupButton>
                </InputGroupAddon>
              ) : null}
            </InputGroup>
            <p className="min-h-5 text-sm text-muted-foreground" aria-live="polite">
              {onlyMatch && canGate ? (
                <>
                  Press <Kbd>Enter</Kbd> to check in{" "}
                  <span className="font-medium text-foreground">{onlyMatch.name}</span>
                </>
              ) : search.trim() && visible.length === 0 && canGate ? (
                <>
                  No one called “{search.trim()}” on the list.{" "}
                  <button
                    type="button"
                    className="rounded-sm font-medium text-primary underline-offset-4 hover:underline"
                    onClick={() => setWalkIn(search.trim())}
                  >
                    Let them in as a walk-in
                  </button>
                </>
              ) : null}
            </p>
          </div>

          {canGate ? (
            <fieldset className="-mx-4 -mt-2 flex min-w-0 gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden">
              <legend className="sr-only">Filter attendees</legend>
              {(
                [
                  ["all", "Everyone"],
                  ["expected", "Not yet in"],
                  ["in", "Checked in"],
                  ["walk-in", "Walk-ins"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={filter === value}
                  onClick={() => setFilter(value)}
                  className={cn(
                    "flex h-9 shrink-0 items-center gap-2 rounded-full border px-3.5 text-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                    filter === value
                      ? "border-transparent bg-foreground text-background"
                      : "bg-surface text-foreground/80 hover:bg-muted",
                  )}
                >
                  {label}
                  <span
                    className={cn(
                      "tabular-nums",
                      filter === value ? "text-background/70" : "text-muted-foreground",
                    )}
                  >
                    {counts[value]}
                  </span>
                </button>
              ))}
            </fieldset>
          ) : null}

          {visible.length === 0 ? (
            <p className="rounded-2xl border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">
              {search.trim() ? "No attendees match that search." : "No one here yet."}
            </p>
          ) : (
            <>
              <div className="hidden overflow-hidden rounded-2xl border bg-card md:block">
                <Table>
                  <TableHeader>
                    {table.getHeaderGroups().map((group) => (
                      <TableRow key={group.id} className="hover:bg-transparent">
                        {group.headers
                          .filter(
                            (h) => canGate || !["status", "time", "note"].includes(h.column.id),
                          )
                          .map((header) => {
                            const sorted = header.column.getIsSorted();
                            return (
                              <TableHead
                                key={header.id}
                                aria-sort={
                                  sorted
                                    ? sorted === "asc"
                                      ? "ascending"
                                      : "descending"
                                    : undefined
                                }
                                className={cn(
                                  "h-11 px-4",
                                  header.column.id === "actions" && "w-40 text-right",
                                )}
                              >
                                {header.column.getCanSort() ? (
                                  <button
                                    type="button"
                                    onClick={header.column.getToggleSortingHandler()}
                                    className="-ml-2 inline-flex items-center gap-1 rounded-md px-2 py-1 hover:bg-muted"
                                  >
                                    {flexRender(
                                      header.column.columnDef.header,
                                      header.getContext(),
                                    )}
                                    {sorted === "asc" ? (
                                      <ArrowUp className="size-3.5" />
                                    ) : sorted === "desc" ? (
                                      <ArrowDown className="size-3.5" />
                                    ) : (
                                      <ArrowUpDown className="size-3.5 opacity-40" />
                                    )}
                                  </button>
                                ) : (
                                  <span className={cn(header.column.id === "actions" && "sr-only")}>
                                    {flexRender(
                                      header.column.columnDef.header,
                                      header.getContext(),
                                    )}
                                  </span>
                                )}
                              </TableHead>
                            );
                          })}
                      </TableRow>
                    ))}
                  </TableHeader>
                  <TableBody>
                    {visible.map((row) => (
                      <TableRow
                        key={row.id}
                        className={cn(row.status !== "expected" && "bg-success/30")}
                      >
                        <TableCell className="px-4 py-3">
                          <Person row={row} />
                        </TableCell>
                        {canGate ? (
                          <>
                            <TableCell className="px-4">
                              <StatusPill status={row.status} />
                            </TableCell>
                            <TableCell className="px-4 tabular-nums text-muted-foreground">
                              {row.entry ? formatTime(row.entry.entered_at) : "—"}
                            </TableCell>
                            <TableCell className="max-w-56 truncate px-4 text-muted-foreground">
                              {row.entry?.gate_note || "—"}
                            </TableCell>
                          </>
                        ) : null}
                        <TableCell className="px-4 text-right">
                          {canGate ? (
                            <RowActions
                              row={row}
                              pending={pendingId === row.registrationId}
                              onCheckIn={() => doCheckIn(row)}
                              onUndo={() => undo(row)}
                              onNote={() => row.entry && setNoteFor(row.entry)}
                            />
                          ) : null}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <ul className="flex flex-col divide-y overflow-hidden rounded-2xl border bg-card md:hidden">
                {visible.map((row) => (
                  <li
                    key={row.id}
                    className={cn(
                      "flex items-center gap-3 px-4 py-3",
                      row.status !== "expected" && "bg-success/30",
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <Person row={row} />
                      {canGate && row.entry ? (
                        <p className="mt-1 truncate text-xs text-muted-foreground">
                          {row.status === "walk-in" ? "Walk-in" : "In"} at{" "}
                          {formatTime(row.entry.entered_at)}
                          {row.entry.gate_note ? ` · ${row.entry.gate_note}` : ""}
                        </p>
                      ) : null}
                    </div>
                    {canGate ? (
                      <RowActions
                        row={row}
                        compact
                        pending={pendingId === row.registrationId}
                        onCheckIn={() => doCheckIn(row)}
                        onUndo={() => undo(row)}
                        onNote={() => row.entry && setNoteFor(row.entry)}
                      />
                    ) : null}
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}

      <RegistrationDialog open={registering} onOpenChange={setRegistering} eventId={event.id} />
      <WalkInDialog
        open={walkIn !== null}
        onOpenChange={(open) => !open && setWalkIn(null)}
        eventId={event.id}
        initialName={walkIn ?? ""}
        onAdded={() => {
          setSearch("");
          requestAnimationFrame(() => searchRef.current?.focus());
        }}
      />
      <GateNoteDialog
        open={!!noteFor}
        onOpenChange={(open) => !open && setNoteFor(null)}
        eventId={event.id}
        entry={noteFor ?? undefined}
      />
    </div>
  );
}

function Person({ row }: { row: AttendeeRow }) {
  const detail = [row.organization, row.email].filter(Boolean).join(" · ");
  return (
    <div className="min-w-0">
      <p className="truncate font-medium">{row.name}</p>
      {detail ? <p className="truncate text-sm text-muted-foreground">{detail}</p> : null}
    </div>
  );
}

function StatusPill({ status }: { status: Status }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium",
        status === "expected" && "bg-muted text-muted-foreground",
        status === "in" && "bg-success text-success-foreground",
        status === "walk-in" && "bg-accent text-accent-foreground",
      )}
    >
      {status === "in" ? <Check className="size-3" /> : null}
      {status === "expected" ? "Not yet in" : status === "in" ? "Checked in" : "Walk-in"}
    </span>
  );
}

function RowActions({
  row,
  pending,
  compact,
  onCheckIn,
  onUndo,
  onNote,
}: {
  row: AttendeeRow;
  pending: boolean;
  compact?: boolean;
  onCheckIn: () => void;
  onUndo: () => void;
  onNote: () => void;
}) {
  if (row.status === "expected") {
    return (
      <Button
        size={compact ? "default" : "sm"}
        className={cn("rounded-full", compact ? "h-9 px-4" : "h-8 px-3.5")}
        disabled={pending}
        onClick={onCheckIn}
        aria-label={`Check in ${row.name}`}
      >
        {pending ? <Spinner data-icon="inline-start" /> : <Check data-icon="inline-start" />}
        Check in
      </Button>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            className="rounded-full"
            aria-label={`Actions for ${row.name}`}
          />
        }
      >
        <MoreHorizontal />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem onClick={onNote}>
          <NotebookPen /> {row.entry?.gate_note ? "Edit gate note" : "Add gate note"}
        </DropdownMenuItem>
        <DropdownMenuItem variant="destructive" onClick={onUndo}>
          <Undo2 /> {row.status === "walk-in" ? "Remove walk-in" : "Undo check-in"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
