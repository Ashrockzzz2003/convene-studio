import { cn } from "cn";

const ROLE_STYLES: { match: (category: string) => boolean; className: string }[] = [
  {
    match: (c) => /organiz/i.test(c),
    className: "border-emerald-500/35 bg-emerald-500/12 text-emerald-900 dark:text-emerald-100",
  },
  {
    match: (c) => /keynote/i.test(c),
    className: "border-violet-500/35 bg-violet-500/12 text-violet-900 dark:text-violet-100",
  },
  {
    match: (c) => /sponsor/i.test(c),
    className: "border-fuchsia-500/35 bg-fuchsia-500/12 text-fuchsia-900 dark:text-fuchsia-100",
  },
  {
    match: (c) => /paper author/i.test(c),
    className: "border-sky-500/35 bg-sky-500/12 text-sky-900 dark:text-sky-100",
  },
  {
    match: (c) => /working group/i.test(c),
    className: "border-amber-500/35 bg-amber-500/12 text-amber-950 dark:text-amber-100",
  },
  {
    match: (c) => /student/i.test(c),
    className: "border-cyan-500/35 bg-cyan-500/12 text-cyan-950 dark:text-cyan-100",
  },
  {
    match: (c) => /group/i.test(c),
    className: "border-indigo-500/35 bg-indigo-500/12 text-indigo-900 dark:text-indigo-100",
  },
];

export function RoleBadge({ category }: { category: string }) {
  const label = category.trim();
  if (!label) return null;
  const style =
    ROLE_STYLES.find((entry) => entry.match(label))?.className ??
    "border-border/80 bg-muted/40 text-foreground/80";
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center rounded-md border px-2 py-0.5 text-[0.68rem] font-semibold leading-snug",
        style,
      )}
    >
      <span className="line-clamp-2 text-pretty">{label}</span>
    </span>
  );
}