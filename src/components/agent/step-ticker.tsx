import { ChevronRight, Sparkles } from "lucide-react";
import { useState } from "react";
import { cn } from "cn";

export type RunStep = {
  index: number;
  title: string;
  body: string;
  state: "running" | "done";
};

export function StepTicker({ steps, pending }: { steps: RunStep[]; pending: boolean }) {
  const [open, setOpen] = useState(false);
  if (steps.length === 0 && !pending) return null;

  const latest = steps.at(-1);
  const heading = pending
    ? latest
      ? `${latest.title}…`
      : "Starting…"
    : `${steps.length} ${steps.length === 1 ? "step" : "steps"}`;

  return (
    <div className="text-sm">
      <button
        type="button"
        className="inline-flex h-7 items-center gap-1.5 rounded-full border border-foreground/10 bg-foreground/4 px-2.5 text-xs text-muted-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition-colors duration-micro ease-smooth hover:bg-foreground/8 hover:text-foreground"
        aria-busy={pending}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <Sparkles className="size-3.5 shrink-0" />
        <span>{heading}</span>
        <ChevronRight className={cn("size-3.5 shrink-0 transition-transform duration-micro ease-smooth", open && "rotate-90")} />
      </button>
      <div
        className={cn(
          "grid transition-[grid-template-rows] duration-panel ease-smooth",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <div className={cn("overflow-hidden transition-opacity duration-panel ease-smooth", open ? "opacity-100" : "opacity-0")}>
          <ol className="mt-2 flex flex-col gap-3 border-l border-foreground/15 py-1 pl-3">
            {steps.map((step) => (
              <li key={step.index} className="min-w-0">
                <p className="flex items-center gap-2 leading-5 text-muted-foreground">
                  <span className="text-foreground">{step.title}</span>
                  {step.state === "done" ? <span className="text-success-foreground">✓</span> : null}
                </p>
                {step.body ? (
                  <pre className="mt-1 max-h-64 overflow-auto rounded-lg bg-foreground/5 p-2 font-mono text-xs leading-5 whitespace-pre-wrap text-foreground">
                    {step.body}
                  </pre>
                ) : null}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}
