import { useMemo } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError } from "@/lib/api/client";
import { formatRupees, taken } from "@/lib/users/money";
import type { Revenue, RevenueReceipt } from "@/lib/users/types";
import { cn } from "cn";

const COLORS = ["#38bdf8", "#a78bfa", "#34d399", "#f472b6", "#fbbf24", "#fb7185"];

const PAYMENT_TYPES = ["registration", "accommodation"] as const;
const FEATURED_TYPES = 4;

function purposeLabel(purpose: string) {
  if (purpose === "registration") return "Registration";
  if (purpose === "accommodation") return "Accommodation";
  if (!purpose) return "Other";
  return purpose.charAt(0).toUpperCase() + purpose.slice(1);
}

export type CategoryCounts = {
  total: number;
  byCategory: Map<string, number>;
};

type Slice = { key: string; label: string; value: number; color: string };

export function EarningsPanel({
  revenue,
  loading,
  error,
  withGst,
  onWithGst,
  purpose,
  onPurpose,
  category,
  onCategory,
  counts,
}: {
  revenue?: Revenue;
  loading: boolean;
  error: unknown;
  withGst: boolean;
  onWithGst: (withGst: boolean) => void;
  purpose?: string;
  onPurpose: (purpose: string | undefined) => void;
  category?: string;
  onCategory: (category: string | undefined) => void;
  counts: CategoryCounts;
}) {
  if (loading) {
    return (
      <div className="grid gap-3 md:grid-cols-3">
        <Skeleton className="h-44 rounded-2xl" />
        <Skeleton className="h-44 rounded-2xl" />
        <Skeleton className="h-44 rounded-2xl" />
      </div>
    );
  }
  if (error || !revenue) {
    const message =
      error instanceof ApiError
        ? error.failure === "unavailable"
          ? error.message || "Registrations have not been synced."
          : error.message
        : "Couldn't load earnings.";
    return (
      <p className="rounded-2xl border border-dashed px-4 py-5 text-sm text-muted-foreground">
        {message}
      </p>
    );
  }
  return (
    <EarningsBody
      revenue={revenue}
      withGst={withGst}
      onWithGst={onWithGst}
      purpose={purpose}
      onPurpose={onPurpose}
      category={category}
      onCategory={onCategory}
      counts={counts}
    />
  );
}

/** Headcount split for registration members (no revenue / finance). */
export function RosterCountsPanel({
  loading,
  error,
  counts,
  done,
  pending,
  category,
  onCategory,
}: {
  loading: boolean;
  error: unknown;
  counts: CategoryCounts;
  done: number;
  pending: number;
  category?: string;
  onCategory: (category: string | undefined) => void;
}) {
  if (loading) {
    return (
      <div className="grid gap-3 md:grid-cols-2">
        <Skeleton className="h-44 rounded-2xl" />
        <Skeleton className="h-44 rounded-2xl" />
      </div>
    );
  }
  if (error) {
    const snapshotMissing = error instanceof ApiError && error.failure === "unavailable";
    return (
      <p className="rounded-2xl border border-dashed px-4 py-5 text-sm text-muted-foreground">
        {error instanceof ApiError
          ? error.message ||
            (snapshotMissing ? "Registrations have not been synced." : "Couldn't load registrations.")
          : "Couldn't load registrations."}
      </p>
    );
  }

  const statusRows: Slice[] = [
    { key: "done", label: "Done", value: done, color: COLORS[2]! },
    { key: "pending", label: "Pending", value: pending, color: COLORS[4]! },
  ];
  const categoryRows = [...counts.byCategory.entries()]
    .toSorted((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([name, count], index) => ({
      key: name,
      label: name,
      value: count,
      count,
      color: COLORS[index % COLORS.length]!,
    }));

  return (
    <div className="grid items-stretch gap-3 md:grid-cols-2">
      <article className="flex flex-col rounded-2xl border bg-card/80 p-4 shadow-sm backdrop-blur">
        <p className="text-[0.65rem] font-medium tracking-[0.16em] text-muted-foreground uppercase">
          Registrations
        </p>
        <p className="mt-3 font-heading text-4xl tracking-tight tabular-nums">{counts.total}</p>
        <p className="mt-1 text-sm tabular-nums text-muted-foreground">
          {done} done · {pending} pending
        </p>
        <div className="mt-4">
          <ShareBar slices={statusRows.filter((row) => row.value > 0)} unit="count" />
        </div>
        <ul className="mt-3 flex flex-col gap-0.5">
          {statusRows.map((row) => (
            <ShareRow
              key={row.key}
              row={row}
              total={counts.total}
              unit="count"
              selected={false}
              onClick={() => {}}
              interactive={false}
            />
          ))}
        </ul>
      </article>

      <article className="flex flex-col rounded-2xl border bg-card/80 p-4 shadow-sm backdrop-blur">
        <p className="text-[0.65rem] font-medium tracking-[0.16em] text-muted-foreground uppercase">
          User type split
        </p>
        <div className="mt-4">
          <ShareBar slices={categoryRows.filter((row) => row.value > 0)} unit="count" />
        </div>
        <UserTypeList
          rows={categoryRows}
          category={category}
          onCategory={onCategory}
          unit="count"
        />
      </article>
    </div>
  );
}

function EarningsBody({
  revenue,
  withGst,
  onWithGst,
  purpose,
  onPurpose,
  category,
  onCategory,
  counts,
}: {
  revenue: Revenue;
  withGst: boolean;
  onWithGst: (withGst: boolean) => void;
  purpose?: string;
  onPurpose: (purpose: string | undefined) => void;
  category?: string;
  onCategory: (category: string | undefined) => void;
  counts: CategoryCounts;
}) {
  const purposeAmounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of revenue.by_purpose) {
      map.set(item.purpose, (map.get(item.purpose) ?? 0) + taken(item, withGst));
    }
    return map;
  }, [revenue.by_purpose, withGst]);

  const userTypes = useMemo(() => {
    const map = new Map<string, number>();
    for (const receipt of revenue.receipts) {
      const key = receipt.category || "Unknown";
      map.set(key, (map.get(key) ?? 0) + taken(receipt, withGst));
    }
    for (const item of revenue.registration_by_category) {
      const key = item.category || "Unknown";
      if (!map.has(key)) map.set(key, taken(item, withGst));
    }
    for (const name of counts.byCategory.keys()) {
      if (!map.has(name)) map.set(name, 0);
    }
    return [...map.entries()].toSorted((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [counts.byCategory, revenue.registration_by_category, revenue.receipts, withGst]);

  const paymentTypes = useMemo(() => {
    const extras = revenue.by_purpose
      .map((item) => item.purpose)
      .filter((item) => item && !PAYMENT_TYPES.includes(item as (typeof PAYMENT_TYPES)[number]));
    return [...PAYMENT_TYPES, ...extras];
  }, [revenue.by_purpose]);

  const sumReceipts = (nextPurpose?: string, nextCategory?: string) =>
    revenue.receipts.reduce((total, receipt) => {
      if (nextPurpose && receipt.purpose !== nextPurpose) return total;
      if (nextCategory && (receipt.category || "Unknown") !== nextCategory) return total;
      return total + taken(receipt, withGst);
    }, 0);

  const paymentRows: Slice[] = paymentTypes.map((item, index) => ({
    key: item,
    label: purposeLabel(item),
    value: category ? sumReceipts(item, category) : (purposeAmounts.get(item) ?? 0),
    color: COLORS[index % COLORS.length]!,
  }));

  const userRows = userTypes.map(([name, amount], index) => ({
    key: name,
    label: name,
    value: purpose ? sumReceipts(purpose, name) : amount,
    count: counts.byCategory.get(name) ?? 0,
    color: COLORS[index % COLORS.length]!,
  }));

  const filtered = Boolean(purpose || category);
  const earned = taken(revenue.earned, withGst);
  const shown = filtered ? sumReceipts(purpose, category) : earned;
  const trend = useMemo(
    () => cumulativeByDay(revenue.receipts, withGst, purpose, category),
    [revenue.receipts, withGst, purpose, category],
  );

  return (
    <div className="grid items-stretch gap-3 md:grid-cols-3">
      <article className="flex flex-col rounded-2xl border bg-card/80 p-4 shadow-sm backdrop-blur">
        <div className="flex items-start justify-between gap-3">
          <p className="text-[0.65rem] font-medium tracking-[0.16em] text-muted-foreground uppercase">
            Total earned
          </p>
          <Segmented
            label="GST"
            value={withGst ? "with" : "without"}
            options={[
              { id: "with", label: "Incl. GST" },
              { id: "without", label: "Excl. GST" },
            ]}
            onChange={(id) => onWithGst(id === "with")}
          />
        </div>
        <p className="mt-3 font-heading text-4xl tracking-tight tabular-nums">{formatRupees(shown)}</p>
        <p className="mt-1 text-sm tabular-nums text-muted-foreground">
          {filtered ? <>of {formatRupees(earned)} · </> : null}
          {revenue.earned.payments} payment{revenue.earned.payments === 1 ? "" : "s"}
        </p>
        <div className="mt-auto pt-3">
          <Sparkline values={trend} />
        </div>
      </article>

      <article className="flex flex-col rounded-2xl border bg-card/80 p-4 shadow-sm backdrop-blur">
        <p className="text-[0.65rem] font-medium tracking-[0.16em] text-muted-foreground uppercase">
          Payment split
        </p>
        <div className="mt-4">
          <ShareBar slices={paymentRows.filter((row) => row.value > 0)} />
        </div>
        <ul className="mt-3 flex flex-col gap-0.5">
          {paymentRows.map((row) => (
            <ShareRow
              key={row.key}
              row={row}
              total={paymentRows.reduce((sum, item) => sum + item.value, 0)}
              selected={purpose === row.key}
              onClick={() => onPurpose(purpose === row.key ? undefined : row.key)}
            />
          ))}
        </ul>
      </article>

      <article className="flex flex-col rounded-2xl border bg-card/80 p-4 shadow-sm backdrop-blur">
        <p className="text-[0.65rem] font-medium tracking-[0.16em] text-muted-foreground uppercase">
          User type split
        </p>
        <div className="mt-4">
          <ShareBar slices={userRows.filter((row) => row.value > 0)} />
        </div>
        <UserTypeList rows={userRows} category={category} onCategory={onCategory} />
      </article>
    </div>
  );
}

function UserTypeList({
  rows,
  category,
  onCategory,
  unit = "money",
}: {
  rows: (Slice & { count: number })[];
  category?: string;
  onCategory: (category: string | undefined) => void;
  unit?: "money" | "count";
}) {
  let shown = rows.slice(0, FEATURED_TYPES);
  let more = rows.slice(FEATURED_TYPES);
  const selected = category ? rows.find((row) => row.key === category) : undefined;
  if (selected && !shown.some((row) => row.key === selected.key) && shown.length > 0) {
    const displaced = shown[shown.length - 1]!;
    shown = [...shown.slice(0, -1), selected];
    more = [displaced, ...more.filter((row) => row.key !== selected.key)];
  }
  if (rows.length === 0) {
    return <p className="mt-3 text-sm text-muted-foreground">No user types yet.</p>;
  }
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  return (
    <div className="mt-3 flex flex-col gap-0.5">
      <ul className="flex flex-col gap-0.5">
        {shown.map((row) => (
          <ShareRow
            key={row.key}
            row={row}
            total={unit === "count" ? total : undefined}
            count={unit === "money" ? row.count : undefined}
            unit={unit}
            selected={category === row.key}
            onClick={() => onCategory(category === row.key ? undefined : row.key)}
          />
        ))}
      </ul>
      {more.length > 0 ? (
        <DropdownMenu>
          <DropdownMenuTrigger className="mt-1 self-start rounded-md px-1.5 py-1 text-xs text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50">
            +{more.length} more
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="max-h-72 w-72">
            {more.map((row) => (
              <DropdownMenuItem key={row.key} onClick={() => onCategory(category === row.key ? undefined : row.key)}>
                <span className="size-2 shrink-0 rounded-full" style={{ background: row.color }} />
                <span className="min-w-0 flex-1 truncate">{row.label}</span>
                <span className="tabular-nums text-muted-foreground">
                  {unit === "count" ? row.value : row.count}
                </span>
                {unit === "money" ? (
                  <span className="tabular-nums text-muted-foreground">{formatRupees(row.value)}</span>
                ) : null}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </div>
  );
}

function ShareBar({ slices, unit = "money" }: { slices: Slice[]; unit?: "money" | "count" }) {
  const total = slices.reduce((sum, slice) => sum + slice.value, 0) || 1;
  if (slices.length === 0) {
    return <div className="h-2 rounded-full bg-muted" />;
  }
  return (
    <div className="flex h-2 overflow-hidden rounded-full bg-muted">
      {slices.map((slice) => (
        <span
          key={slice.key}
          className="h-full"
          style={{ width: `${(slice.value / total) * 100}%`, background: slice.color }}
          title={
            unit === "count"
              ? `${slice.label} ${slice.value}`
              : `${slice.label} ${formatRupees(slice.value)}`
          }
        />
      ))}
    </div>
  );
}

function ShareRow({
  row,
  total,
  count,
  selected,
  onClick,
  unit = "money",
  interactive = true,
}: {
  row: Slice;
  total?: number;
  count?: number;
  selected: boolean;
  onClick: () => void;
  unit?: "money" | "count";
  interactive?: boolean;
}) {
  const percent = total && total > 0 ? Math.round((row.value / total) * 100) : null;
  const className = cn(
    "flex w-full items-center gap-2 rounded-lg px-1.5 py-1 text-left text-sm",
    interactive ? (selected ? "bg-muted" : "hover:bg-muted/60") : "cursor-default",
  );
  const body = (
    <>
      <span className="size-2 shrink-0 rounded-full" style={{ background: row.color }} />
      <span className="min-w-0 flex-1 truncate">{row.label}</span>
      {count != null ? <span className="tabular-nums text-muted-foreground">{count}</span> : null}
      <span className="tabular-nums text-muted-foreground">
        {unit === "count" ? row.value : formatRupees(row.value)}
      </span>
      {percent != null ? (
        <span className="w-9 shrink-0 text-right text-xs tabular-nums text-muted-foreground">{percent}%</span>
      ) : null}
    </>
  );
  return (
    <li>
      {interactive ? (
        <button type="button" aria-pressed={selected} onClick={onClick} className={className}>
          {body}
        </button>
      ) : (
        <div className={className}>{body}</div>
      )}
    </li>
  );
}

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { id: T; label: string }[];
  onChange: (id: T) => void;
}) {
  return (
    <div aria-label={label} className="inline-flex shrink-0 rounded-lg bg-muted p-0.5">
      {options.map((option) => {
        const selected = value === option.id;
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={selected}
            className={cn(
              "rounded-md px-2 py-1 text-xs font-medium",
              selected ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
            onClick={() => onChange(option.id)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return <div className="h-10" />;
  const width = 280;
  const height = 40;
  const max = Math.max(...values, 1);
  const points = values.map((value, index) => {
    const x = (index / (values.length - 1)) * width;
    const y = height - 3 - (value / max) * (height - 6);
    return `${x},${y}`;
  });
  const line = `M${points.join(" L")}`;
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-10 w-full" aria-hidden>
      <path d={`${line} L${width},${height} L0,${height} Z`} className="fill-sky-400/15" />
      <path d={line} fill="none" stroke="#38bdf8" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

function cumulativeByDay(receipts: RevenueReceipt[], withGst: boolean, purpose?: string, category?: string) {
  const byDay = new Map<string, number>();
  for (const receipt of receipts) {
    if (purpose && receipt.purpose !== purpose) continue;
    if (category && (receipt.category || "Unknown") !== category) continue;
    const day = receipt.paid_at.slice(0, 10);
    if (!day) continue;
    byDay.set(day, (byDay.get(day) ?? 0) + taken(receipt, withGst));
  }
  let running = 0;
  return [...byDay.entries()]
    .toSorted(([a], [b]) => a.localeCompare(b))
    .map(([, amount]) => {
      running += amount;
      return running;
    });
}
