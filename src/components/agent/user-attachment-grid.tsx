import { cn } from "cn";
import { fileKey } from "@/lib/agent/history";
import type { AgentImage } from "@/lib/agent/images";
import { AgentVisualAttachment } from "@/components/agent/visual-attachment";

export function UserAttachmentGrid({
  images,
  className,
}: {
  images: AgentImage[];
  className?: string;
}) {
  if (images.length === 0) return null;
  const overflow = images.length > 4;
  const visible = overflow ? images.slice(0, 3) : images;
  const extra = images.length - visible.length;

  return (
    <span className={cn("mt-2 grid gap-1", images.length === 1 ? "grid-cols-1" : "grid-cols-2", className)}>
      {visible.map((image) => (
        <AgentVisualAttachment
          key={fileKey(image)}
          image={image}
          className={images.length === 1 ? "max-h-48 w-full" : "aspect-[4/3] w-full max-h-28"}
          imgClassName={images.length === 1 ? "max-h-48 w-full" : "aspect-[4/3] w-full max-h-28"}
        />
      ))}
      {overflow ? (
        <span className="relative flex aspect-[4/3] max-h-28 items-center justify-center overflow-hidden rounded-lg border border-foreground/10 bg-foreground/8">
          {images[3] ? (
            <AgentVisualAttachment
              image={images[3]}
              className="absolute inset-0 size-full opacity-45"
              imgClassName="absolute inset-0 size-full object-cover"
            />
          ) : null}
          <span className="relative text-sm font-medium text-foreground">+{extra}</span>
        </span>
      ) : null}
    </span>
  );
}