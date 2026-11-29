import { Copy } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";

export function CopyField({
  value,
  label,
  className,
}: {
  value: string;
  label: string;
  className?: string;
}) {
  if (!value.trim()) return null;
  return (
    <button
      type="button"
      title={`Copy ${label}`}
      className={cn(
        "group/copy inline-flex max-w-full min-w-0 items-center gap-1 rounded-md px-0.5 py-0.5 text-left outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring/40",
        className,
      )}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        void navigator.clipboard.writeText(value).then(
          () => toast.success(`Copied ${label}`),
          () => toast.error(`Couldn't copy ${label}`),
        );
      }}
    >
      <span className="min-w-0 truncate">{value}</span>
      <Copy className="size-3 shrink-0 opacity-0 transition-opacity group-hover/copy:opacity-60 group-focus-visible/copy:opacity-60" />
    </button>
  );
}