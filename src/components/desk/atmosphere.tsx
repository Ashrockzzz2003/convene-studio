import { cn } from "cn";

/** Soft page wash + eyebrow colors per desk. Uses brand-adjacent hues, not one flat gray. */
export type DeskAccent = "hub" | "transport" | "finance" | "stay" | "pr" | "staff" | "users";

const ACCENT = {
  hub: {
    wash: "rgba(26,115,232,0.10)",
    wash2: null as string | null,
    eyebrow: "text-sky-800/80 dark:text-sky-300/80",
    badge: "bg-sky-900/10 text-sky-900/70 dark:bg-sky-300/15 dark:text-sky-200/80",
  },
  transport: {
    // Blue for “on the move” + a warm amber edge for desk action.
    wash: "rgba(26,115,232,0.14)",
    wash2: "rgba(245,158,11,0.10)",
    eyebrow: "text-blue-800/80 dark:text-blue-300/80",
    badge: "bg-blue-900/10 text-blue-900/70 dark:bg-blue-300/15 dark:text-blue-200/80",
  },
  // Money green — leave amber for “your turn” / attention only.
  finance: {
    wash: "rgba(16,185,129,0.11)",
    wash2: null as string | null,
    eyebrow: "text-emerald-900/80 dark:text-emerald-300/80",
    badge: "bg-emerald-900/10 text-emerald-950/70 dark:bg-emerald-300/15 dark:text-emerald-100/80",
  },
  stay: {
    wash: "rgba(15,118,110,0.12)",
    wash2: null as string | null,
    eyebrow: "text-teal-800/80 dark:text-teal-300/80",
    badge: "bg-teal-900/10 text-teal-900/70 dark:bg-teal-300/15 dark:text-teal-200/80",
  },
  pr: {
    wash: "rgba(15,118,110,0.10)",
    wash2: null as string | null,
    eyebrow: "text-teal-800/80 dark:text-teal-300/80",
    badge: "bg-teal-900/10 text-teal-900/70 dark:bg-teal-300/15 dark:text-teal-200/80",
  },
  staff: {
    wash: "rgba(52,168,83,0.11)",
    wash2: null as string | null,
    eyebrow: "text-emerald-800/80 dark:text-emerald-300/80",
    badge: "bg-emerald-900/10 text-emerald-900/70 dark:bg-emerald-300/15 dark:text-emerald-200/80",
  },
  users: {
    wash: "rgba(79,70,229,0.12)",
    wash2: null as string | null,
    eyebrow: "text-indigo-800/80 dark:text-indigo-300/80",
    badge: "bg-indigo-900/10 text-indigo-900/70 dark:bg-indigo-300/15 dark:text-indigo-200/80",
  },
} as const;

/** Full-bleed soft gradient wash behind a desk page. */
export function DeskAtmosphere({
  accent,
  className,
}: {
  accent: DeskAccent;
  className?: string;
}) {
  const { wash, wash2 } = ACCENT[accent];
  return (
    <div
      aria-hidden
      className={cn("pointer-events-none absolute inset-0", className)}
      style={{
        background: wash2
          ? `radial-gradient(ellipse at top left, ${wash}, transparent 52%), radial-gradient(ellipse at top right, ${wash2}, transparent 48%)`
          : `radial-gradient(ellipse at top, ${wash}, transparent 55%)`,
      }}
    />
  );
}

/** Small “Desk” (or custom) label above the page title. */
export function DeskEyebrow({
  accent,
  earlyAccess,
  children = "Desk",
  className,
}: {
  accent: DeskAccent;
  earlyAccess?: boolean;
  children?: React.ReactNode;
  className?: string;
}) {
  const { eyebrow, badge } = ACCENT[accent];
  return (
    <p
      className={cn(
        "flex items-center gap-2 text-[0.65rem] font-medium tracking-[0.18em] uppercase",
        eyebrow,
        className,
      )}
    >
      {children}
      {earlyAccess ? (
        <span
          className={cn(
            "rounded-full px-1.5 py-0.5 tracking-wide normal-case",
            badge,
          )}
        >
          Early access
        </span>
      ) : null}
    </p>
  );
}

/** Soft tinted surface for cards / tiles that should feel on-brand. */
export function accentSurface(accent: DeskAccent): string {
  switch (accent) {
    case "hub":
      return "border-sky-500/15 bg-sky-500/[0.04]";
    case "transport":
      return "border-blue-500/15 bg-blue-500/[0.04]";
    case "finance":
      return "border-emerald-500/20 bg-emerald-500/[0.05]";
    case "stay":
    case "pr":
      return "border-teal-500/15 bg-teal-500/[0.04]";
    case "staff":
      return "border-emerald-500/15 bg-emerald-500/[0.04]";
    case "users":
      return "border-indigo-500/15 bg-indigo-500/[0.04]";
  }
}
