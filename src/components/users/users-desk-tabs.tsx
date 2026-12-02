import { Link } from "@tanstack/react-router";
import { cn } from "cn";

/** Switches the registrations desk between the roster and the mentee list. */
export function UsersDeskTabs({ current }: { current: "registered" | "mentees" }) {
  return (
    <div
      role="tablist"
      aria-label="Registrations desk"
      className="inline-flex h-9 w-fit items-center rounded-lg bg-muted p-[3px]"
    >
      <DeskTab to="/users" selected={current === "registered"}>
        Registered
      </DeskTab>
      <DeskTab to="/users/mentees" selected={current === "mentees"}>
        Mentees
      </DeskTab>
    </div>
  );
}

function DeskTab({
  to,
  selected,
  children,
}: {
  to: "/users" | "/users/mentees";
  selected: boolean;
  children: string;
}) {
  return (
    <Link
      to={to}
      role="tab"
      aria-selected={selected}
      className={cn(
        "inline-flex h-full items-center rounded-md px-3 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        selected ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </Link>
  );
}
