import type { Tone } from "@/components/desk/kit";
import { ToneDot } from "@/components/desk/kit";
import { fillRatio, poolStatusLabel, poolTone, roomFillRatio } from "@/lib/stay/sections";
import { availableBeds, type Pool, type Room } from "@/lib/stay/types";
import { cn } from "cn";

export function OccupancyBar({
  ratio,
  tone,
  className,
}: {
  ratio: number;
  tone: Tone;
  className?: string;
}) {
  const color =
    tone === "danger"
      ? "bg-rose-500"
      : tone === "attention"
        ? "bg-amber-500"
        : "bg-teal-600";
  return (
    <div className={cn("h-1.5 overflow-hidden rounded-full bg-muted", className)}>
      <div
        className={cn("h-full rounded-full transition-[width] duration-500 ease-out", color)}
        style={{ width: `${Math.round(Math.min(1, Math.max(0, ratio)) * 100)}%` }}
      />
    </div>
  );
}

export function BedStrip({
  capacity,
  filled,
  className,
  onOpenSlot,
}: {
  capacity: number;
  filled: number;
  className?: string;
  onOpenSlot?: (index: number) => void;
}) {
  const beds = Array.from({ length: Math.max(0, capacity) }, (_, i) => i < filled);
  return (
    <div className={cn("flex flex-wrap gap-2", className)} role="list" aria-label="Beds">
      {beds.map((taken, index) => (
        <button
          key={index}
          type="button"
          role="listitem"
          disabled={taken || !onOpenSlot}
          onClick={() => onOpenSlot?.(index)}
          aria-label={taken ? `Bed ${index + 1} occupied` : `Bed ${index + 1} open`}
          className={cn(
            "size-9 rounded-xl border transition-all duration-300",
            taken
              ? "border-teal-700/30 bg-teal-700/85 shadow-sm"
              : "border-dashed border-foreground/20 bg-background hover:border-teal-600/50 hover:bg-teal-50 dark:hover:bg-teal-950/40",
            !taken && onOpenSlot && "cursor-pointer",
            taken && "cursor-default",
          )}
        />
      ))}
    </div>
  );
}

export function PoolOccupancyRow({
  pool,
  className,
}: {
  pool: Pool;
  className?: string;
}) {
  const tone = poolTone(pool.status);
  const open = Math.max(0, pool.capacity - pool.allotted_count);
  return (
    <div className={cn("flex flex-col gap-2.5", className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-heading text-lg tracking-tight">{pool.name}</p>
          <p className="truncate text-xs text-muted-foreground">{pool.location}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
          <ToneDot tone={tone} />
          <span>{poolStatusLabel(pool.status)}</span>
        </div>
      </div>
      <OccupancyBar ratio={fillRatio(pool)} tone={tone} />
      <p className="text-xs tabular-nums text-muted-foreground">
        {open} open · {pool.allotted_count}/{pool.capacity || 0} beds
      </p>
    </div>
  );
}

export function RoomOccupancyRow({ room }: { room: Room }) {
  const open = availableBeds(room);
  const tone: Tone = open === 0 ? "danger" : open <= 1 && room.capacity > 1 ? "attention" : "success";
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-heading text-base tracking-tight">{room.number}</p>
        <p className="text-xs tabular-nums text-muted-foreground">
          {open} open · {room.allotments.length}/{room.capacity}
        </p>
      </div>
      <OccupancyBar ratio={roomFillRatio(room)} tone={tone} />
    </div>
  );
}
