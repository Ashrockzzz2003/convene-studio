import { Copy, KeyRound, Mail } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  copyText,
  credentialsMailtoHref,
  demoCredsFor,
  formatLoginCredentials,
  STAFF_DEMO_PASSWORD,
} from "@/lib/staff/credentials";
import type { StaffUser } from "@/lib/staff/types";
import { cn } from "cn";

/** Actions for accounts marked `demo_password` — copy login or email it. */
export function DemoPasswordActions({
  person,
  compact = false,
  className,
}: {
  person: StaffUser;
  /** Tighter row for directory cards. */
  compact?: boolean;
  className?: string;
}) {
  if (!person.demo_password) return null;
  const creds = demoCredsFor(person);

  const copyLogin = async (event?: { preventDefault(): void; stopPropagation(): void }) => {
    event?.preventDefault();
    event?.stopPropagation();
    if (await copyText(formatLoginCredentials(creds))) toast.success("Login copied");
    else toast.error("Couldn't copy");
  };

  const buttons = (
    <div className={cn("flex flex-wrap gap-1.5", compact && "gap-1")}>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-8 rounded-full"
        onClick={copyLogin}
      >
        <Copy data-icon="inline-start" />
        Copy login
      </Button>
      <Button
        type="button"
        size="sm"
        className="h-8 rounded-full"
        render={<a href={credentialsMailtoHref(creds)} onClick={(e) => e.stopPropagation()} />}
      >
        <Mail data-icon="inline-start" />
        Mail
      </Button>
    </div>
  );

  if (compact) {
    return <div className={cn("min-w-0", className)}>{buttons}</div>;
  }

  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-2xl border border-amber-500/25 bg-amber-500/5 px-4 py-3.5",
        className,
      )}
    >
      <div className="flex items-start gap-2.5">
        <KeyRound className="mt-0.5 size-4 shrink-0 text-amber-800 dark:text-amber-300" />
        <div className="min-w-0">
          <p className="text-sm font-medium text-amber-950 dark:text-amber-100">Demo login</p>
          <p className="text-xs text-muted-foreground">
            Shared password is{" "}
            <span className="font-mono text-foreground">{STAFF_DEMO_PASSWORD}</span>
            . Copy or email credentials to them.
          </p>
        </div>
      </div>
      {buttons}
    </div>
  );
}
