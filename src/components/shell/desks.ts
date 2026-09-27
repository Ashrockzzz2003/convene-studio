import { BedDouble, CarFront, LayoutGrid, type LucideIcon, Megaphone, Wallet } from "lucide-react";
import type { Desk } from "@/lib/access";

export const DESK_META: Record<
  Desk,
  { label: string; icon: LucideIcon; to?: "/hub" | "/transport" | "/finance" }
> = {
  hub: { label: "Hub", icon: LayoutGrid, to: "/hub" },
  transport: { label: "Transport", icon: CarFront, to: "/transport" },
  stay: { label: "Stay", icon: BedDouble },
  finance: { label: "Finance", icon: Wallet, to: "/finance" },
  pr: { label: "PR", icon: Megaphone },
};
