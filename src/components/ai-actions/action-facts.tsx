import { humanActionFacts } from "@/lib/ai-actions/present";
import { cn } from "cn";

export function ActionFacts({
  toolName,
  body,
  query,
  compact,
}: {
  toolName: string;
  body: unknown;
  query?: Record<string, unknown> | null;
  compact?: boolean;
}) {
  const rows = humanActionFacts(toolName, body, query);
  if (rows.length === 0) return null;
  return (
    <dl className={cn("grid", compact ? "gap-1.5" : "gap-2")}>
      {rows.map((row) => (
        <div
          key={row.label}
          className={cn(
            "grid gap-2 text-sm",
            compact ? "grid-cols-[5.25rem_1fr] gap-x-2.5" : "grid-cols-[6.5rem_1fr] gap-3 sm:grid-cols-[7.5rem_1fr]",
          )}
        >
          <dt className="text-muted-foreground">{row.label}</dt>
          <dd className={cn("min-w-0 text-foreground", row.missing && "text-muted-foreground italic")}>{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}
