import {
  BedDouble,
  CarFront,
  ClipboardList,
  LayoutGrid,
  type LucideIcon,
  Megaphone,
  Wallet,
} from "lucide-react";
import type { Desk } from "@/lib/access";

export const DESK_META: Record<
  Desk,
  {
    label: string;
    icon: LucideIcon;
    to?: "/staff/work" | "/hub" | "/transport" | "/finance" | "/stay" | "/pr";
    /** Soft badge in nav — desk is usable but still being shaped. */
    earlyAccess?: boolean;
  }
> = {
  work: { label: "Work", icon: ClipboardList, to: "/staff/work", earlyAccess: true },
  hub: { label: "Hub", icon: LayoutGrid, to: "/hub", earlyAccess: true },
  transport: { label: "Transport", icon: CarFront, to: "/transport" },
  stay: { label: "Stay", icon: BedDouble, to: "/stay", earlyAccess: true },
  finance: { label: "Finance", icon: Wallet, to: "/finance", earlyAccess: true },
  pr: { label: "PR", icon: Megaphone, to: "/pr", earlyAccess: true },
};
