import { Link } from "@tanstack/react-router";
import { WifiOff } from "lucide-react";
import type { ReactNode } from "react";
import { BrandBackdrop } from "@/components/brand/brand-backdrop";
import { DottedLogo } from "@/components/brand/dotted-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { useOnline } from "@/lib/use-online";

const DESKS = [
  { name: "Transport", detail: "Cab requests, pickups and drops", color: "bg-brand-blue" },
  { name: "Stay", detail: "Hostel pools and rooms", color: "bg-brand-green" },
  { name: "Finance", detail: "Spend, bills and approvals", color: "bg-brand-yellow" },
  { name: "Design", detail: "Posters and their review", color: "bg-brand-red" },
  { name: "Hub", detail: "Venues, and the way into everything else", color: "bg-muted-foreground" },
];

/**
 * Sign-in and recovery frame: brand panel on the left from `lg`, form on the right.
 * Below `lg` the panel collapses and the form carries a compact logo instead.
 */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <aside className="relative hidden overflow-hidden border-r lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16">
        <BrandBackdrop />
        <Link to="/welcome" className="relative flex w-fit items-center gap-3 rounded-lg">
          <DottedLogo size={36} />
          <span className="font-heading text-xl tracking-tight">Convene</span>
        </Link>

        <div className="relative flex max-w-md flex-col gap-8">
          <div className="flex flex-col gap-3">
            <h2 className="font-heading text-4xl leading-tight tracking-tight xl:text-5xl">
              Event ops, in one place.
            </h2>
            <p className="text-lg text-muted-foreground">
              One sign-in routes you to the desks you work on — or, as a guest, to your own cab
              bookings.
            </p>
          </div>
          <ul className="flex flex-col gap-3">
            {DESKS.map((desk) => (
              <li key={desk.name} className="flex items-center gap-3">
                <span className={`size-2.5 shrink-0 rounded-full ${desk.color}`} />
                <span className="font-medium">{desk.name}</span>
                <span className="truncate text-muted-foreground">{desk.detail}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-sm text-muted-foreground">Conference operations · Amrita</p>
      </aside>

      <main className="relative flex flex-col">
        <div className="absolute inset-0 lg:hidden">
          <BrandBackdrop />
        </div>
        <header className="relative flex items-center justify-between px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-4 sm:p-6">
          <Link to="/welcome" className="flex items-center gap-2 rounded-lg lg:invisible">
            <DottedLogo size={28} />
            <span className="font-heading text-lg tracking-tight">Convene</span>
          </Link>
          <ThemeToggle />
        </header>
        <OfflineBanner />
        <div className="relative flex flex-1 items-start justify-center px-4 pt-4 pb-[max(2.5rem,env(safe-area-inset-bottom))] sm:items-center sm:px-6 sm:pt-0">
          <div className="w-full max-w-[400px] animate-rise-in">{children}</div>
        </div>
      </main>
    </div>
  );
}

function OfflineBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <div className="relative mx-4 flex animate-in items-center gap-2 self-center rounded-full bg-foreground px-4 py-2 text-sm text-background duration-surface ease-smooth fade-in slide-in-from-top-2 sm:mx-6">
      <WifiOff className="size-4 shrink-0" />
      You're offline. We'll reconnect when you're back online.
    </div>
  );
}

export function AuthHeading({
  title,
  description,
  icon,
}: {
  title: string;
  description: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      {icon}
      <h1 className="font-heading text-[1.75rem] leading-tight tracking-tight">{title}</h1>
      <p className="text-muted-foreground">{description}</p>
    </div>
  );
}
