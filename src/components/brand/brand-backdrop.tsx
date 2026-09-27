import { cn } from "cn";

/** Soft gradient + two tinted orbs, as on the Android welcome screen. */
export function BrandBackdrop({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}
    >
      <div className="absolute inset-0 bg-linear-to-b from-background via-accent/70 to-background dark:via-surface" />
      <div className="absolute -top-40 -right-40 size-[36rem] rounded-full bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--brand-blue)_18%,transparent),transparent)]" />
      <div className="absolute -bottom-48 -left-48 size-[40rem] rounded-full bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--brand-yellow)_16%,transparent),transparent)]" />
    </div>
  );
}
