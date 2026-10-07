import {
  BadgeCheck,
  BedDouble,
  CarFront,
  ClipboardList,
  IndianRupee,
  LayoutGrid,
  type LucideIcon,
  Megaphone,
} from "lucide-react";
import type { Desk } from "@/lib/access";

export const DESK_META: Record<
  Desk,
  {
    label: string;
    icon: LucideIcon;
    to?: "/staff/work" | "/hub" | "/transport" | "/finance" | "/stay" | "/pr" | "/users";
    /** Soft badge in nav — desk is usable but still being shaped. */
    earlyAccess?: boolean;
  }
> = {
  work: { label: "Work", icon: ClipboardList, to: "/staff/work", earlyAccess: true },
  hub: { label: "Hub", icon: LayoutGrid, to: "/hub", earlyAccess: true },
  transport: { label: "Transport", icon: CarFront, to: "/transport" },
  stay: { label: "Stay", icon: BedDouble, to: "/stay", earlyAccess: true },
  finance: { label: "Finance", icon: IndianRupee, to: "/finance", earlyAccess: true },
  pr: { label: "Design", icon: Megaphone, to: "/pr", earlyAccess: true },
  users: { label: "Registrations", icon: BadgeCheck, to: "/users", earlyAccess: true },
};
