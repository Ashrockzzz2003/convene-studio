import { Copy, Mail } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  copyText,
  credentialsMailtoHref,
  formatLoginCredentials,
  STAFF_DEMO_PASSWORD,
  type StaffLoginCreds,
} from "@/lib/staff/credentials";

/** One-time (or demo) password after staff/guest create — copy + optional email. */
export function ProvisionalPasswordDialog({
  open,
  onOpenChange,
  guestName,
  password,
  email,
  demo = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  guestName: string;
  password: string;
  email?: string;
  demo?: boolean;
}) {
  const creds: StaffLoginCreds | null = email
    ? { name: guestName, email, password }
    : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-3xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-heading text-xl tracking-tight">
            Account created for {guestName}
          </DialogTitle>
          <DialogDescription>
            {demo
              ? `Demo login — shared password is ${STAFF_DEMO_PASSWORD}. Copy or email it now.`
              : "Share this temporary password now — it won't be shown again."}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          {email ? (
            <div className="flex flex-col gap-1.5">
              <p className="text-xs font-medium text-muted-foreground">Email</p>
              <Input readOnly value={email} className="font-mono text-sm" />
            </div>
          ) : null}
          <div className="flex flex-col gap-1.5">
            <p className="text-xs font-medium text-muted-foreground">Password</p>
            {creds ? (
              <Input readOnly value={password} className="font-mono" />
            ) : (
              <div className="flex gap-2">
                <Input readOnly value={password} className="font-mono" />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="shrink-0 rounded-xl"
                  onClick={async () => {
                    if (await copyText(password)) toast.success("Password copied");
                    else toast.error("Couldn't copy");
                  }}
                  aria-label="Copy password"
                >
                  <Copy />
                </Button>
              </div>
            )}
          </div>
        </div>
        <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-between">
          <div className="flex flex-wrap gap-2">
            {creds ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  className="rounded-full"
                  onClick={async () => {
                    if (await copyText(formatLoginCredentials(creds))) {
                      toast.success("Login copied");
                    } else toast.error("Couldn't copy");
                  }}
                >
                  <Copy data-icon="inline-start" />
                  Copy login
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="rounded-full"
                  render={<a href={credentialsMailtoHref(creds)} />}
                >
                  <Mail data-icon="inline-start" />
                  Mail
                </Button>
              </>
            ) : null}
          </div>
          <Button type="button" className="rounded-full" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
