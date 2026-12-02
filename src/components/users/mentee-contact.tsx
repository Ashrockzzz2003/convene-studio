import { GraduationCap, MapPin, MessageCircle } from "lucide-react";
import { CopyField } from "@/components/users/copy-field";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { Mentee } from "@/lib/users/types";
import { cn } from "cn";

/** Extra mentee-form fields (WhatsApp, place, role, goal) joined onto a registrant. */
export function MenteeContact({ mentee }: { mentee: Mentee }) {
  const location = [mentee.city, mentee.state, mentee.country].filter(Boolean).join(", ");
  const role = mentee.role.trim();
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      {mentee.whatsapp.trim() ? (
        <span className="inline-flex min-w-0 items-center gap-1">
          <MessageCircle className="size-3 shrink-0" aria-hidden />
          <CopyField value={mentee.whatsapp} label="whatsapp" className="flex-1 text-xs text-foreground/75" />
        </span>
      ) : null}
      {location ? (
        <span className="inline-flex min-w-0 items-center gap-1">
          <MapPin className="size-3 shrink-0" aria-hidden />
          <span className="min-w-0 text-pretty">{location}</span>
        </span>
      ) : null}
      {role || mentee.first_time ? (
        <p>
          {role || "Role not set"}
          {mentee.first_time ? " · First time" : ""}
        </p>
      ) : null}
      {mentee.goal.trim() ? <p className="text-pretty text-foreground/85">{mentee.goal.trim()}</p> : null}
    </div>
  );
}

/** Roster mark: extra mentee fields stay behind a button. Others read as not a mentee. */
export function MenteeMark({
  isMentee,
  profile,
  className,
}: {
  isMentee: boolean;
  profile?: Mentee;
  className?: string;
}) {
  if (!isMentee) {
    return (
      <span
        className={cn(
          "inline-flex h-6 items-center rounded-md border border-border/70 px-1.5 text-[0.68rem] font-medium text-muted-foreground",
          className,
        )}
      >
        Not a mentee
      </span>
    );
  }

  return (
    <Popover>
      <PopoverTrigger
        type="button"
        className={cn(
          "inline-flex h-6 items-center gap-1 rounded-md border border-indigo-500/35 bg-indigo-500/12 px-1.5 text-[0.68rem] font-medium text-indigo-950 outline-none hover:bg-indigo-500/20 focus-visible:ring-3 focus-visible:ring-ring/50 dark:text-indigo-100",
          className,
        )}
      >
        <GraduationCap className="size-3 shrink-0" aria-hidden />
        Mentee info
      </PopoverTrigger>
      <PopoverContent align="start" className="min-w-56 max-w-sm space-y-2 p-3">
        <p className="text-[0.7rem] font-medium tracking-wide text-muted-foreground uppercase">Mentee</p>
        {profile ? (
          <div className="text-xs text-foreground/80">
            <MenteeContact mentee={profile} />
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">Mentee details are not on this snapshot yet.</p>
        )}
      </PopoverContent>
    </Popover>
  );
}
