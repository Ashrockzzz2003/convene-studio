import { Check, Percent } from "lucide-react";
import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError } from "@/lib/api/client";
import { formatRupees, taken } from "@/lib/users/money";
import type { Revenue, RevenueReceipt } from "@/lib/users/types";
import { cn } from "cn";

const COLORS = ["#38bdf8", "#a78bfa", "#34d399", "#f472b6", "#fbbf24", "#fb7185"];

const PAYMENT_TYPES = ["registration", "accommodation"] as const;

function purposeLabel(purpose: string) {
  if (purpose === "registration") return "Registration";
  if (purpose === "accommodation") return "Accommodation";
  if (!purpose) return "Other";
  return purpose.charAt(0).toUpperCase() + purpose.slice(1);
}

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
}) {
  if (loading) {
    return <Skeleton className="h-40 rounded-2xl" />;
  }
  if (error || !revenue) {
    return (
      <p className="rounded-2xl border border-dashed px-4 py-5 text-sm text-muted-foreground">
        {error instanceof ApiError ? error.message : "Couldn't load earnings."}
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
    />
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
}: {
  revenue: Revenue;
  withGst: boolean;
  onWithGst: (withGst: boolean) => void;
  purpose?: string;
  onPurpose: (purpose: string | undefined) => void;
  category?: string;
  onCategory: (category: string | undefined) => void;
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
    return [...map.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [revenue.registration_by_category, revenue.receipts, withGst]);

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

  const paymentSlices = paymentTypes
    .map((item, index) => ({
      key: item,
      label: purposeLabel(item),
      value: category ? sumReceipts(item, category) : (purposeAmounts.get(item) ?? 0),
      color: COLORS[index % COLORS.length]!,
    }))
    .filter((slice) => slice.value > 0);

  const userSlices = userTypes
    .map(([name, amount], index) => ({
      key: name,
      label: name,
      value: purpose ? sumReceipts(purpose, name) : amount,
      color: COLORS[(index + 2) % COLORS.length]!,
    }))
    .filter((slice) => slice.value > 0);

  const filtered = Boolean(purpose || category);
  const earned = taken(revenue.earned, withGst);
  const shown = filtered ? sumReceipts(purpose, category) : earned;
  const trend = useMemo(() => cumulativeByDay(revenue.receipts, withGst, purpose, category), [revenue.receipts, withGst, purpose, category]);

  return (
    <section className="flex flex-col gap-4 rounded-3xl border bg-card/80 p-4 shadow-sm backdrop-blur sm:p-5">
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[0.65rem] font-medium tracking-[0.16em] text-muted-foreground uppercase">
            Total earned
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="GST">
            <Button
              type="button"
              size="sm"
              variant={withGst ? "default" : "outline"}
              className="rounded-full"
              aria-pressed={withGst}
              onClick={() => onWithGst(true)}
            >
              <Percent />
              With GST
            </Button>
            <Button
              type="button"
              size="sm"
              variant={withGst ? "outline" : "default"}
              className="rounded-full"
              aria-pressed={!withGst}
              onClick={() => onWithGst(false)}
            >
              Without GST
            </Button>
          </div>
          <p className="mt-2 font-heading text-4xl tracking-tight tabular-nums sm:text-5xl">
            {formatRupees(shown)}
          </p>
          <p className="mt-1 text-sm tabular-nums text-muted-foreground">
            {filtered ? <>Showing this filter · of {formatRupees(earned)} earned · </> : null}
            {revenue.earned.payments} payment{revenue.earned.payments === 1 ? "" : "s"}
            {" · "}
            {withGst ? "amounts include GST" : "amounts exclude GST"}
          </p>
        </div>
        <Sparkline values={trend} />
      </div>

      <FilterRow label="Payment type">
        <FilterPill
          label="All"
          amount={category ? sumReceipts(undefined, category) : earned}
          selected={!purpose}
          onClick={() => onPurpose(undefined)}
        />
        {paymentTypes.map((item) => (
          <FilterPill
            key={item}
            label={purposeLabel(item)}
            amount={category ? sumReceipts(item, category) : (purposeAmounts.get(item) ?? 0)}
            selected={purpose === item}
            onClick={() => onPurpose(purpose === item ? undefined : item)}
          />
        ))}
      </FilterRow>

      <FilterRow label="User type">
        <FilterPill
          label="All"
          amount={purpose ? (purposeAmounts.get(purpose) ?? 0) : earned}
          selected={!category}
          onClick={() => onCategory(undefined)}
        />
        {userTypes.map(([name, amount]) => (
          <FilterPill
            key={name}
            label={name}
            amount={purpose ? sumReceipts(purpose, name) : amount}
            selected={category === name}
            onClick={() => onCategory(category === name ? undefined : name)}
          />
        ))}
      </FilterRow>

      {paymentSlices.length > 0 || userSlices.length > 0 ? (
        <div className="flex flex-col gap-4 border-t pt-4 sm:flex-row sm:items-center">
          <Donut
            slices={paymentSlices}
            active={purpose}
            onSelect={(key) => onPurpose(purpose === key ? undefined : key)}
          />
          <div className="min-w-0 flex-1">
            <p className="mb-2 text-[0.65rem] font-medium tracking-[0.16em] text-muted-foreground uppercase">
              User type split
            </p>
            <StackedBar
              slices={userSlices}
              active={category}
              onSelect={(key) => onCategory(category === key ? undefined : key)}
            />
          </div>
        </div>
      ) : null}
    </section>
  );
}

function FilterRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-[0.65rem] font-medium tracking-[0.16em] text-muted-foreground uppercase">{label}</p>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

function FilterPill({
  label,
  amount,
  selected,
  onClick,
}: {
  label: string;
  amount: number;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      size="sm"
      variant={selected ? "default" : "outline"}
      className="rounded-full"
      aria-pressed={selected}
      onClick={onClick}
    >
      {selected ? <Check /> : null}
      {label}
      <span className={cn("tabular-nums", selected ? "text-primary-foreground/80" : "text-muted-foreground")}>
        {formatRupees(amount)}
      </span>
    </Button>
  );
}

function Donut({
  slices,
  active,
  onSelect,
}: {
  slices: { key: string; label: string; value: number; color: string }[];
  active?: string;
  onSelect: (key: string) => void;
}) {
  const total = slices.reduce((sum, slice) => sum + slice.value, 0) || 1;
  const radius = 16;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  return (
    <div className="flex items-center gap-3">
      <svg viewBox="0 0 42 42" className="size-16 shrink-0 -rotate-90">
        {slices.map((slice) => {
          const length = (slice.value / total) * circumference;
          const dash = `${length} ${circumference - length}`;
          const element = (
            <circle
              key={slice.key}
              cx="21"
              cy="21"
              r={radius}
              fill="none"
              stroke={slice.color}
              strokeWidth="7"
              strokeDasharray={dash}
              strokeDashoffset={-offset}
              className={cn("cursor-pointer", active && active !== slice.key && "opacity-35")}
              onClick={() => onSelect(slice.key)}
            >
              <title>{`${slice.label} ${formatRupees(slice.value)}`}</title>
            </circle>
          );
          offset += length;
          return element;
        })}
      </svg>
      <ul className="flex flex-col gap-1 text-xs">
        {slices.map((slice) => (
          <li key={slice.key}>
            <Button
              type="button"
              size="xs"
              variant={active === slice.key ? "default" : "outline"}
              className="rounded-full"
              aria-pressed={active === slice.key}
              onClick={() => onSelect(slice.key)}
            >
              <span className="size-2 rounded-full" style={{ background: slice.color }} />
              {slice.label}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function StackedBar({
  slices,
  active,
  onSelect,
}: {
  slices: { key: string; label: string; value: number; color: string }[];
  active?: string;
  onSelect: (key: string) => void;
}) {
  const total = slices.reduce((sum, slice) => sum + slice.value, 0) || 1;
  if (slices.length === 0) return null;
  return (
    <div className="flex h-3 overflow-hidden rounded-full bg-muted">
      {slices.map((slice) => (
        <button
          key={slice.key}
          type="button"
          title={`${slice.label} ${formatRupees(slice.value)}`}
          onClick={() => onSelect(slice.key)}
          className={cn("h-full", active && active !== slice.key && "opacity-35")}
          style={{ width: `${(slice.value / total) * 100}%`, background: slice.color }}
        />
      ))}
    </div>
  );
}

function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const width = 148;
  const height = 52;
  const max = Math.max(...values, 1);
  const points = values.map((value, index) => {
    const x = (index / (values.length - 1)) * width;
    const y = height - 4 - (value / max) * (height - 8);
    return `${x},${y}`;
  });
  const line = `M${points.join(" L")}`;
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-14 w-36 shrink-0" aria-hidden>
      <path d={`${line} L${width},${height} L0,${height} Z`} className="fill-sky-400/15" />
      <path d={line} fill="none" stroke="#38bdf8" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

function cumulativeByDay(
  receipts: RevenueReceipt[],
  withGst: boolean,
  purpose?: string,
  category?: string,
) {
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
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, amount]) => {
      running += amount;
      return running;
    });
}
