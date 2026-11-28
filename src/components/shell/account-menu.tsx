import { useNavigate } from "@tanstack/react-router";
import { cn } from "cn";
import { ChevronsUpDown, LogOut, Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/theme-provider";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { usePromptBar } from "@/lib/agent/prompt-bar";
import { canUseAgent } from "@/lib/access";
import { useSignOut } from "@/lib/auth/session";
import { displayName, roleSummary, type User } from "@/lib/auth/types";

function initials(user: User) {
  const name = displayName(user);
  const parts = name.split(/[\s._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}

export function UserAvatar({ user, className }: { user: User; className?: string }) {
  return (
    <Avatar className={cn("size-8", className)}>
      <AvatarFallback className="bg-accent text-xs font-semibold text-accent-foreground">
        {initials(user)}
      </AvatarFallback>
    </Avatar>
  );
}

/** `variant="sidebar"` shows name + role beside the avatar; `compact` is avatar-only. */
export function AccountMenu({ user, variant }: { user: User; variant: "sidebar" | "compact" }) {
  const { theme, setTheme } = useTheme();
  const signOut = useSignOut();
  const navigate = useNavigate();
  const agentEnabled = canUseAgent(user);
  const [promptBar, setPromptBar] = usePromptBar();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Account: ${displayName(user)}`}
        className={cn(
          "flex items-center outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 data-popup-open:bg-muted",
          variant === "sidebar"
            ? "w-full gap-3 rounded-xl p-2 text-left"
            : "size-10 justify-center rounded-xl",
        )}
      >
        <UserAvatar user={user} />
        {variant === "sidebar" ? (
          <>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm font-medium">{displayName(user)}</span>
              <span className="truncate text-xs text-muted-foreground">{roleSummary(user)}</span>
            </span>
            <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
          </>
        ) : null}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={variant === "sidebar" ? "start" : "end"}
        side={variant === "sidebar" ? "top" : "bottom"}
        className="w-64"
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex flex-col gap-0.5 py-2">
            <span className="truncate text-sm font-medium text-foreground">
              {displayName(user)}
            </span>
            <span className="truncate text-xs font-normal">{user.email}</span>
            <span className="truncate text-xs font-normal">{roleSummary(user)}</span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>Theme</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={theme} onValueChange={setTheme}>
            <DropdownMenuRadioItem value="light">
              <Sun /> Light
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="dark">
              <Moon /> Dark
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="system">
              <Monitor /> System
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        {agentEnabled ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuLabel>Prompt bar</DropdownMenuLabel>
              <DropdownMenuCheckboxItem
                checked={promptBar}
                onCheckedChange={(checked) => setPromptBar(checked === true)}
              >
                Show on every desk
              </DropdownMenuCheckboxItem>
              <p className="px-1.5 pt-0.5 pb-1.5 text-xs text-muted-foreground">
                Turn off to open AI from AI mode.
              </p>
            </DropdownMenuGroup>
          </>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={signOut.isPending}
          onClick={() =>
            signOut.mutate(undefined, {
              onSettled: () => navigate({ to: "/sign-in", replace: true }),
            })
          }
        >
          <LogOut /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
