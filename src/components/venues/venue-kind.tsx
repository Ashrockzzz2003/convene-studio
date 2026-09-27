import { cn } from "cn";
import {
  Building2,
  HandCoins,
  type LucideIcon,
  Megaphone,
  Palette,
  UtensilsCrossed,
} from "lucide-react";
import type { VenueOrg } from "@/lib/access";

export const VENUE_KIND: Record<
  VenueOrg,
  { label: string; blurb: string; icon: LucideIcon; tile: string; dot: string }
> = {
  hall: {
    label: "Hall",
    blurb: "Auditoriums and seminar rooms that host events",
    icon: Building2,
    tile: "bg-brand-blue/12 text-brand-blue",
    dot: "bg-brand-blue",
  },
  food: {
    label: "Food",
    blurb: "Food courts, counters and menus",
    icon: UtensilsCrossed,
    tile: "bg-brand-green/14 text-brand-green",
    dot: "bg-brand-green",
  },
  pr: {
    label: "PR",
    blurb: "Registration, media and outreach spots",
    icon: Megaphone,
    tile: "bg-brand-red/12 text-brand-red",
    dot: "bg-brand-red",
  },
  design: {
    label: "Design",
    blurb: "Studios, print rooms and install spaces",
    icon: Palette,
    tile: "bg-brand-purple/14 text-brand-purple",
    dot: "bg-brand-purple",
  },
  sponsor: {
    label: "Sponsor",
    blurb: "Sponsor booths and lounges",
    icon: HandCoins,
    tile: "bg-brand-yellow/18 text-[color-mix(in_srgb,var(--brand-yellow),var(--foreground)_35%)]",
    dot: "bg-brand-yellow",
  },
};

export function VenueKindTile({
  kind,
  size = "md",
  className,
}: {
  kind: VenueOrg;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const { icon: Icon, tile } = VENUE_KIND[kind];
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex shrink-0 items-center justify-center",
        size === "sm" && "size-8 rounded-lg [&_svg]:size-4",
        size === "md" && "size-11 rounded-xl [&_svg]:size-5",
        size === "lg" && "size-14 rounded-2xl [&_svg]:size-7",
        tile,
        className,
      )}
    >
      <Icon />
    </span>
  );
}
