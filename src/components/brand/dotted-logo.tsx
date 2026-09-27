import { cn } from "cn";
import { Split } from "lucide-react";
import type { CSSProperties } from "react";

const DOTS = 24;
const CYCLE_S = 1.8;
const DOT_RADIUS = 3.75;
const RING_RADIUS = 50 - DOT_RADIUS - 1;
const COLORS = [
  "var(--brand-blue)",
  "var(--brand-red)",
  "var(--brand-yellow)",
  "var(--brand-green)",
];

const dots = Array.from({ length: DOTS }, (_, index) => {
  const fraction = index / DOTS;
  const angle = fraction * 2 * Math.PI - Math.PI / 2;
  return {
    cx: 50 + Math.cos(angle) * RING_RADIUS,
    cy: 50 + Math.sin(angle) * RING_RADIUS,
    color: COLORS[index % COLORS.length],
    delay: -(1 - fraction) * CYCLE_S,
  };
});

/**
 * Web port of android `PulsingDottedLogo`: a highlight sweeps clockwise round the ring.
 * Decorative — always pair it with the visible "Convene" wordmark.
 */
export function DottedLogo({ size = 116, className }: { size?: number; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("relative inline-flex shrink-0 items-center justify-center", className)}
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full overflow-visible">
        {dots.map((dot) => (
          <circle
            key={`${dot.cx}-${dot.cy}`}
            cx={dot.cx}
            cy={dot.cy}
            r={DOT_RADIUS}
            fill={dot.color}
            className="animate-logo-dot"
            style={
              {
                transformBox: "fill-box",
                transformOrigin: "center",
                opacity: "var(--dot-floor)",
                animationDelay: `${dot.delay}s`,
              } as CSSProperties
            }
          />
        ))}
      </svg>
      <Split
        aria-hidden
        className="text-primary"
        style={{ width: size * 0.3, height: size * 0.3 }}
        strokeWidth={2.4}
      />
    </span>
  );
}
