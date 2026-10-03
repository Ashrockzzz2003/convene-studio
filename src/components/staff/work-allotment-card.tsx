import { Link } from "@tanstack/react-router";
import { Activity, Pencil } from "lucide-react";
import { StatusRail, ToneDot, toneText } from "@/components/desk/kit";
import { Button } from "@/components/ui/button";
import {
  allotmentTone,
  allotmentWindowLabel,
  linkedStatusTarget,
  statusLabel,
  targetLabel,
} from "@/lib/staff-allotment/sections";
import type { StaffAllotment } from "@/lib/staff-allotment/types";
import { cn } from "cn";

/** List card for a staff allotment — opens the Work detail route. */
export function WorkAllotmentCard({
  item,
  canEdit,
  onEdit,
  back,
}: {
  item: StaffAllotment;
  canEdit?: boolean;
  onEdit?: () => void;
  /** Preserve place / person context so detail Back returns in order. */
  back?: {
    venueId?: string;
    eventId?: string;
    org?: string;
    userId?: string;
  };
}) {
  const windowLabel = allotmentWindowLabel(item.start_at, item.end_at);
  const tone = allotmentTone(item.status);
  const linked = linkedStatusTarget(item);

  return (
    <div className="relative overflow-hidden rounded-2xl border bg-card transition-colors hover:bg-muted/30">
      <StatusRail tone={tone} className="inset-y-0 w-1 rounded-none" />
      <Link
        to="/staff/allotments/$allotmentId"
        params={{ allotmentId: item.id }}
        search={back}
        className="flex flex-col gap-2 py-3.5 pr-4 pl-5"
      >
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          <span className={cn("inline-flex items-center gap-1.5 font-medium", toneText[tone])}>
            <ToneDot tone={tone} />
            {statusLabel(item.status)}
          </span>
          <span className="text-muted-foreground" aria-hidden>
            ·
          </span>
          <span className="text-muted-foreground">{targetLabel(item.target_type)}</span>
          {linked ? (
            <>
              <span className="text-muted-foreground" aria-hidden>
                ·
              </span>
              <span className="inline-flex items-center gap-1 text-muted-foreground">
                <Activity className="size-3" />
                Status
              </span>
            </>
          ) : null}
        </div>
        <p className="font-medium text-balance">{item.title}</p>
        {item.description ? (
          <p className="line-clamp-2 text-sm text-muted-foreground">{item.description}</p>
        ) : null}
        {windowLabel ? <p className="text-xs text-muted-foreground">{windowLabel}</p> : null}
      </Link>
      {canEdit && onEdit ? (
        <div className="flex justify-end border-t border-border/60 px-4 py-2 pl-5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 rounded-full"
            onClick={(event) => {
              event.preventDefault();
              onEdit();
            }}
          >
            <Pencil data-icon="inline-start" />
            Edit
          </Button>
        </div>
      ) : null}
    </div>
  );
}
