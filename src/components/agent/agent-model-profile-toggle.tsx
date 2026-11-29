import { cn } from "cn";
import { Rabbit, Sparkles } from "lucide-react";
import {
  MODEL_PROFILE_COPY,
  type AgentModelProfile,
  storeModelProfile,
} from "@/lib/agent/model-profile";

export function AgentModelProfileToggle({
  value,
  onChange,
  locked,
  compact,
  className,
}: {
  value: AgentModelProfile;
  onChange: (profile: AgentModelProfile) => void;
  /** Chat already bound to a Cursor agent — model cannot change mid-thread. */
  locked?: boolean;
  compact?: boolean;
  className?: string;
}) {
  const items: { id: AgentModelProfile; icon: typeof Rabbit }[] = [
    { id: "fast", icon: Rabbit },
    { id: "thorough", icon: Sparkles },
  ];

  return (
    <div
      className={cn("flex flex-col gap-1", className)}
      title={locked ? "Model is fixed for this chat. Start a new chat to switch." : undefined}
    >
      <div
        className={cn(
          "inline-flex items-center gap-0.5 rounded-full border border-foreground/10 bg-muted/30 p-0.5",
          locked && "opacity-60",
        )}
        role="group"
        aria-label="Quick or Complex model"
      >
        {items.map(({ id, icon: Icon }) => {
          const copy = MODEL_PROFILE_COPY[id];
          const active = value === id;
          return (
            <button
              key={id}
              type="button"
              disabled={locked}
              aria-pressed={active}
              title={locked ? copy.detail : `${copy.label} — ${copy.detail}`}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors",
                compact && "px-2 py-0.5",
                active
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
                locked && "cursor-not-allowed",
              )}
              onClick={() => {
                if (locked || active) return;
                storeModelProfile(id);
                onChange(id);
              }}
            >
              <Icon className={cn("size-3.5 shrink-0", compact && "size-3")} />
              <span>{copy.label}</span>
            </button>
          );
        })}
      </div>
      {!compact ? (
        <p className="text-[10px] text-muted-foreground">
          {locked ? "New chat to change model." : MODEL_PROFILE_COPY[value].hint}
        </p>
      ) : null}
    </div>
  );
}