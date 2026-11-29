import { Search, SkipForward, X } from "lucide-react";
import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Kbd } from "@/components/ui/kbd";
import { cn } from "cn";

export type Tone = "attention" | "info" | "success" | "danger" | "muted";

export const toneBg: Record<Tone, string> = {
  attention: "bg-amber-500",
  info: "bg-sky-500",
  success: "bg-emerald-500",
  danger: "bg-destructive",
  muted: "bg-muted-foreground/35",
};

export const toneText: Record<Tone, string> = {
  attention: "text-amber-700 dark:text-amber-300",
  info: "text-sky-700 dark:text-sky-300",
  success: "text-emerald-700 dark:text-emerald-300",
  danger: "text-destructive",
  muted: "text-muted-foreground",
};

/** Left edge color bar; parent must be `relative overflow-hidden`. */
export function StatusRail({ tone, className }: { tone: Tone; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("absolute inset-y-3 left-0 w-1 rounded-full", toneBg[tone], className)}
    />
  );
}

export function ToneDot({ tone, pulse }: { tone: Tone; pulse?: boolean }) {
  return (
    <span
      aria-hidden
      className={cn("size-1.5 shrink-0 rounded-full", toneBg[tone], pulse && "animate-pulse")}
    />
  );
}

export function SectionLabel({
  children,
  count,
  tone,
  id,
  className,
}: {
  children: React.ReactNode;
  count?: number;
  tone?: Tone;
  id?: string;
  className?: string;
}) {
  return (
    <h2
      id={id}
      className={cn(
        "flex scroll-mt-24 items-center gap-2 px-1 text-xs font-medium tracking-wide text-muted-foreground uppercase",
        className,
      )}
    >
      {tone ? <ToneDot tone={tone} /> : null}
      {children}
      {count != null ? <span className="tabular-nums opacity-70">{count}</span> : null}
    </h2>
  );
}

export type StatTile = {
  id: string;
  label: string;
  value: React.ReactNode;
  tone: Tone;
  sub?: React.ReactNode;
  href?: string;
  active?: boolean;
  onClick?: () => void;
};

/** Soft fill + border for status-tinted cards and tiles. */
export const toneSurface: Record<Tone, string> = {
  attention: "border-amber-500/30 bg-amber-500/[0.07]",
  info: "border-sky-500/30 bg-sky-500/[0.07]",
  success: "border-emerald-500/30 bg-emerald-500/[0.07]",
  danger: "border-destructive/30 bg-destructive/[0.07]",
  muted: "border-border/80 bg-card",
};

const tileSurface = toneSurface;

/** At-a-glance counters that double as jump links to their section. */
export function StatTiles({ tiles, columns }: { tiles: StatTile[]; columns?: 2 | 3 | 4 }) {
  if (!tiles.length) return null;
  const grid =
    columns === 4
      ? "grid-cols-2 lg:grid-cols-4"
      : columns === 2
        ? "grid-cols-2"
        : columns === 3
          ? "grid-cols-3"
          : tiles.length >= 3
            ? "grid-cols-3"
            : tiles.length === 2
              ? "grid-cols-2"
              : "grid-cols-1";
  return (
    <div className={cn("grid gap-2", grid)}>
      {tiles.map((tile) => {
        const body = (
          <>
            <span
              className={cn(
                "flex items-center gap-1.5 text-[0.7rem] font-medium tracking-wide uppercase",
                toneText[tile.tone],
              )}
            >
              <ToneDot tone={tile.tone} />
              <span className="truncate">{tile.label}</span>
            </span>
            <span className="font-heading text-2xl tracking-tight tabular-nums">{tile.value}</span>
            {tile.sub ? (
              <span className="truncate text-xs text-muted-foreground tabular-nums">
                {tile.sub}
              </span>
            ) : null}
          </>
        );
        const className = cn(
          "flex min-w-0 flex-col gap-1 rounded-2xl border px-3.5 py-3 text-left transition-colors",
          tileSurface[tile.tone],
        );
        if (tile.onClick) {
          return (
            <button
              key={tile.id}
              type="button"
              aria-pressed={tile.active}
              onClick={tile.onClick}
              className={cn(
                className,
                "cursor-pointer hover:brightness-[0.98]",
                tile.active && "ring-2 ring-foreground/25",
              )}
            >
              {body}
            </button>
          );
        }
        return tile.href ? (
          <a key={tile.id} href={tile.href} className={cn(className, "hover:brightness-[0.98]")}>
            {body}
          </a>
        ) : (
          <div key={tile.id} className={className}>
            {body}
          </div>
        );
      })}
    </div>
  );
}

/** Search box with a `/` shortcut to focus it from anywhere on the page. */
export const SearchField = forwardRef<
  HTMLInputElement,
  {
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    label: string;
    className?: string;
  }
>(function SearchField({ value, onChange, placeholder = "Search…", label, className }, ref) {
  const inner = useRef<HTMLInputElement>(null);
  useImperativeHandle(ref, () => inner.current!);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target;
      const typing =
        target instanceof Element &&
        target.closest("input, textarea, select, [contenteditable=true]");
      if (event.key === "/" && !typing && !event.metaKey && !event.ctrlKey) {
        event.preventDefault();
        inner.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <InputGroup className={cn("rounded-2xl", className)}>
      <InputGroupAddon>
        <Search />
      </InputGroupAddon>
      <InputGroupInput
        ref={inner}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={label}
      />
      <InputGroupAddon align="inline-end">
        {value ? (
          <InputGroupButton aria-label="Clear search" onClick={() => onChange("")}>
            <X />
          </InputGroupButton>
        ) : (
          <Kbd>/</Kbd>
        )}
      </InputGroupAddon>
    </InputGroup>
  );
});

/**
 * Bottom-pinned action bar. Renders an in-flow spacer so page content (notes,
 * etc.) can scroll clear of the bar. Sits above the mobile desk bar via
 * `--desk-nav-h` and beside the 248px sidebar on desktop.
 */
export function StickyActions({ children }: { children: React.ReactNode }) {
  return (
    <>
      {/* Matches the fixed bar’s typical height so Activity / composers stay reachable. */}
      <div
        aria-hidden
        className="h-[calc(4.5rem+var(--desk-nav-h,0px))] shrink-0 sm:h-[calc(4rem+var(--desk-nav-h,0px))]"
      />
      <div
        data-sticky-actions=""
        className="fixed inset-x-0 bottom-(--desk-nav-h,0px) z-20 border-t bg-background/90 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md lg:left-[var(--sidebar-w,248px)]"
      >
        <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center gap-2 px-4 sm:px-6">
          {children}
        </div>
      </div>
    </>
  );
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel = "Keep",
  destructive = true,
  pending,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  confirmLabel: string;
  cancelLabel?: string;
  /** When false, confirm uses the primary button style (e.g. Sync). Default destructive. */
  destructive?: boolean;
  pending?: boolean;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <AlertDialogContent className="rounded-2xl">
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {description ? <AlertDialogDescription>{description}</AlertDialogDescription> : null}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>{cancelLabel}</AlertDialogCancel>
          <AlertDialogAction
            variant={destructive ? "destructive" : "default"}
            disabled={pending}
            onClick={onConfirm}
          >
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Labeled chip row for desk filters (transport, PR, AI actions, …). */
export function FilterRow({
  label,
  options,
  selected,
  onSelect,
  toggle = true,
}: {
  label: string;
  options: Array<{ id: string; label: string; activeClass?: string }>;
  selected?: string;
  onSelect: (id: string) => void;
  /** When false, clicking the active chip keeps it selected (radio-style). */
  toggle?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={label}>
      <span className="mr-1 text-[0.65rem] font-medium tracking-wide text-muted-foreground uppercase">
        {label}
      </span>
      {options.map((option) => {
        const active = selected === option.id;
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={active}
            onClick={() => onSelect(toggle && active ? "" : option.id)}
            className={cn(
              "rounded-full border border-border/80 bg-card/60 px-3 py-1 text-xs font-medium transition-colors",
              active
                ? (option.activeClass ?? "border-foreground bg-foreground text-background")
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export type StepState = "done" | "current" | "upcoming" | "failed" | "skipped";

/** Node for a horizontal step indicator. */
export function StepNode({ state, icon }: { state: StepState; icon?: React.ReactNode }) {
  return (
    <span
      className={cn(
        "flex size-7 shrink-0 items-center justify-center rounded-full [&_svg]:size-3.5",
        state === "done" && "bg-emerald-500 text-white",
        state === "failed" && "bg-destructive text-white",
        state === "current" &&
          "border-2 border-amber-500 bg-amber-500/15 text-amber-600 dark:text-amber-300",
        state === "upcoming" && "border border-border bg-muted/40 text-muted-foreground/50",
        state === "skipped" &&
          "border border-dashed border-muted-foreground/40 text-muted-foreground/60",
      )}
    >
      {icon ??
        (state === "current" ? (
          <span className="size-2 animate-pulse rounded-full bg-amber-500" />
        ) : state === "skipped" ? (
          <SkipForward />
        ) : null)}
    </span>
  );
}

export type Step = {
  id: string;
  label: string;
  state: StepState;
  icon?: React.ReactNode;
  hint?: string;
};

export function Stepper({
  steps,
  label,
  className,
}: {
  steps: Step[];
  label?: string;
  className?: string;
}) {
  return (
    <ol aria-label={label} className={cn("flex items-start", className)}>
      {steps.map((step, i) => (
        <li key={step.id} className="flex min-w-0 flex-1 items-start">
          <div className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
            <StepNode state={step.state} icon={step.icon} />
            <span
              className={cn(
                "max-w-full truncate text-[0.65rem] font-medium tracking-wide uppercase",
                step.state === "current"
                  ? "text-amber-700 dark:text-amber-200"
                  : step.state === "upcoming"
                    ? "text-muted-foreground/60"
                    : step.state === "failed"
                      ? "text-destructive"
                      : step.state === "skipped"
                        ? "text-muted-foreground/60 line-through decoration-muted-foreground/40"
                        : "text-muted-foreground",
              )}
            >
              {step.label}
            </span>
            {step.hint ? (
              <span className="line-clamp-1 max-w-full text-center text-[0.65rem] text-muted-foreground">
                {step.hint}
              </span>
            ) : null}
          </div>
          {i < steps.length - 1 ? (
            <span
              aria-hidden
              className={cn(
                "mt-3.5 h-0.5 w-4 shrink-0 rounded-full sm:w-10",
                step.state === "done"
                  ? "bg-emerald-500/70"
                  : step.state === "skipped"
                    ? "h-0 border-t border-dashed border-muted-foreground/40 bg-transparent"
                    : "bg-border",
              )}
            />
          ) : null}
        </li>
      ))}
    </ol>
  );
}
