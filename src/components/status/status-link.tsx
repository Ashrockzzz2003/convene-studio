import { Link } from "@tanstack/react-router";
import { Activity } from "lucide-react";
import { Button } from "@/components/ui/button";
import { can } from "@/lib/access";
import type { User } from "@/lib/auth/types";
import type { StatusTargetType } from "@/lib/status/types";
import { cn } from "cn";

/** Outline chip linking to the status timeline for an entity. */
export function StatusLinkButton({
  user,
  orgId,
  targetType,
  targetId,
  title,
  className,
  compact,
}: {
  user: User;
  orgId: string;
  targetType: StatusTargetType;
  targetId: string;
  title?: string;
  className?: string;
  compact?: boolean;
}) {
  if (!can(user, "status.read", orgId)) return null;

  return (
    <Button
      variant={compact ? "ghost" : "outline"}
      size={compact ? "icon" : "default"}
      className={cn(compact ? "size-10 rounded-full" : "h-10 rounded-full px-4", className)}
      aria-label={compact ? "Status updates" : undefined}
      render={
        <Link
          to="/status/$targetType/$targetId"
          params={{ targetType, targetId }}
          search={{ orgId, title: title || undefined }}
        />
      }
    >
      <Activity data-icon={compact ? undefined : "inline-start"} />
      {compact ? null : "Status"}
    </Button>
  );
}
