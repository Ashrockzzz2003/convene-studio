import { History } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formatRelative } from "@/lib/format";
import {
  amendmentActorLabel,
  amendmentDateChange,
  amendmentFilterLabel,
  amendmentHistory,
  amendmentRoomTransition,
  amendmentTypeLabel,
  formatStayAmount,
} from "@/lib/stay/sections";
import {
  AMENDMENT_FILTERS,
  type AmendmentFilter,
  type AmendmentType,
  type BedAllotment,
} from "@/lib/stay/types";
import { cn } from "cn";

const badgeTone: Record<AmendmentType, string> = {
  EXTENDED: "bg-teal-500/15 text-teal-800 dark:text-teal-200",
  UPGRADED: "bg-violet-500/15 text-violet-800 dark:text-violet-200",
  EXTENDED_AND_UPGRADED: "bg-violet-500/15 text-violet-800 dark:text-violet-200",
  MOVED: "bg-sky-500/15 text-sky-800 dark:text-sky-200",
  SHORTENED: "bg-amber-500/15 text-amber-900 dark:text-amber-200",
  UPDATED: "bg-muted text-muted-foreground",
};

export function AmendmentBadge({ type }: { type: AmendmentType }) {
  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2 py-0.5 text-[0.65rem] font-medium tracking-wide",
        badgeTone[type],
      )}
    >
      {amendmentTypeLabel(type)}
    </span>
  );
}

export function AmendmentFilterPills({
  value,
  onChange,
}: {
  value?: AmendmentFilter | null;
  onChange: (next: AmendmentFilter) => void;
}) {
  const selected = value && value !== "all" ? value : "all";
  return (
    <div className="flex gap-1 overflow-x-auto" role="radiogroup" aria-label="Amendment filters">
      {AMENDMENT_FILTERS.map((filter) => {
        const on = selected === filter;
        return (
          <button
            key={filter}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(filter)}
            className={cn(
              "shrink-0 rounded-full px-3 py-1 text-xs transition-colors",
              on
                ? "bg-foreground text-background"
                : "bg-muted/70 text-muted-foreground hover:text-foreground",
            )}
          >
            {amendmentFilterLabel(filter)}
          </button>
        );
      })}
    </div>
  );
}

export function AmendmentMarks({ allotment }: { allotment: BedAllotment }) {
  const latest = allotment.latest_amendment;
  const history = amendmentHistory(allotment);
  if (!latest && history.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      {latest ? <AmendmentBadge type={latest.type} /> : null}
      {latest ? (
        <span className="text-xs text-muted-foreground">{amendmentActorLabel(latest)}</span>
      ) : null}
      {history.length > 0 ? <AmendmentHistoryButton allotment={allotment} /> : null}
    </div>
  );
}

function AmendmentHistoryButton({ allotment }: { allotment: BedAllotment }) {
  const history = amendmentHistory(allotment);
  return (
    <Popover>
      <PopoverTrigger
        type="button"
        className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
      >
        <History className="size-3" />
        History
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 space-y-3 p-3">
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Amendments
        </p>
        <ol className="flex flex-col gap-3">
          {history.map((item) => {
            const room = amendmentRoomTransition(item);
            const dates = amendmentDateChange(item);
            const payment = [
              item.amount != null ? formatStayAmount(item.amount) : null,
              item.transaction_id?.trim() || null,
            ]
              .filter(Boolean)
              .join(" · ");
            return (
              <li key={item.id} className="space-y-1 border-l-2 border-border pl-3">
                <div className="flex flex-wrap items-center gap-2">
                  <AmendmentBadge type={item.type} />
                  <span className="text-xs text-muted-foreground">
                    {formatRelative(item.created_at)}
                  </span>
                </div>
                {room ? <p className="text-sm">{room}</p> : null}
                {dates ? (
                  <p className="text-xs tabular-nums text-muted-foreground">{dates}</p>
                ) : null}
                {item.reason ? <p className="text-sm text-pretty">{item.reason}</p> : null}
                {payment ? (
                  <p className="text-xs tabular-nums text-muted-foreground">{payment}</p>
                ) : null}
                <p className="text-xs text-muted-foreground">{amendmentActorLabel(item)}</p>
              </li>
            );
          })}
        </ol>
      </PopoverContent>
    </Popover>
  );
}
