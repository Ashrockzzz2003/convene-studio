import { CircleAlert } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";

/** `attempt` changes on every failed submit so a repeated error still visibly nudges. */
export function FormAlert({ message, attempt = 0 }: { message: string | null; attempt?: number }) {
  if (!message) return null;
  return (
    <Alert
      key={attempt}
      variant="destructive"
      className="animate-nudge rounded-xl border-destructive/30 bg-destructive/5"
    >
      <CircleAlert />
      <AlertDescription className="text-destructive">{message}</AlertDescription>
    </Alert>
  );
}
