import { Copy } from "lucide-react";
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

/** One-time password returned when desk create provisions a new guest account. */
export function ProvisionalPasswordDialog({
  open,
  onOpenChange,
  guestName,
  password,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  guestName: string;
  password: string;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-3xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-heading text-xl tracking-tight">
            Account created for {guestName}
          </DialogTitle>
          <DialogDescription>
            Share this one-time password now — it won't be shown again.
          </DialogDescription>
        </DialogHeader>
        <div className="flex gap-2">
          <Input readOnly value={password} className="font-mono" />
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="shrink-0 rounded-xl"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(password);
                toast.success("Copied");
              } catch {
                toast.error("Couldn't copy");
              }
            }}
            aria-label="Copy password"
          >
            <Copy />
          </Button>
        </div>
        <DialogFooter>
          <Button type="button" className="rounded-full" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
