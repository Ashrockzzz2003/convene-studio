import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { cn } from "cn";
import { PanelLeftClose, PanelLeftOpen, Sparkles, Users } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { DottedLogo } from "@/components/brand/dotted-logo";
import { GlobalAgentDock } from "@/components/agent/global-agent-dock";
import { AccountMenu } from "@/components/shell/account-menu";
import { DESK_META } from "@/components/shell/desks";
import { buttonVariants } from "@/components/ui/button";
import {
  canStaffWriteAnywhere,
  canUseAgent,
  type Desk,
  visibleDesks,
} from "@/lib/access";
import { usePromptBar } from "@/lib/agent/prompt-bar";
import type { User } from "@/lib/auth/types";

const SIDEBAR_COLLAPSED_KEY = "convene.sidebar-collapsed";

function useSidebarCollapsed() {
  const [collapsed, setCollapsed] = useState(() => {
    if (typeof window === "undefined") return false;
    return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1";
  });

  useEffect(() => {
    localStorage.setItem(SIDEBAR_COLLAPSED_KEY, collapsed ? "1" : "0");
  }, [collapsed]);

  return [collapsed, setCollapsed] as const;
}

/**
 * Signed-in frame. Desktop: sidebar with desks + account (collapsible to icons).
 * Below `lg`: a slim top bar; desks move to a bottom bar only when there's more
 * than one live desk.
 */
export function AppShell({ user, children }: { user: User; children: ReactNode }) {
  const desks = visibleDesks(user);
  // Directory is for org admins — members use Work only.
  const showPeople = canStaffWriteAnywhere(user);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const agentEnabled = canUseAgent(user);
  const [promptBar] = usePromptBar();
  const showDock = agentEnabled && promptBar;
  const agentWindow = isAgentPath(pathname) || isAiActionsPath(pathname);
  useEffect(() => {
    // The dock owns Cmd/Ctrl+K and J while it is on screen. Otherwise those keys open AI mode, or leave it for the Hub.
    if (!agentEnabled || (showDock && !agentWindow)) return;
    function onKey(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key !== "k" && key !== "j") return;
      event.preventDefault();
      void navigate({ to: agentWindow ? "/hub" : "/agent" });
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [agentEnabled, agentWindow, navigate, showDock]);
  const peopleActive = isPeoplePath(pathname);
  const [collapsed, setCollapsed] = useSidebarCollapsed();
  const liveDesks = desks.flatMap((desk) => {
    const meta = DESK_META[desk];
    return meta.to ? [{ desk, ...meta, to: meta.to }] : [];
  });

  if (agentWindow) {
    return (
      <main id="main" className="h-dvh overflow-hidden [--desk-nav-h:0px] [--sidebar-w:0px]">
        {children}
      </main>
    );
  }

  return (
    <div
      className={cn(
        "min-h-dvh lg:grid has-[[data-sticky-actions]]:[--sticky-actions-h:4.25rem]",
        collapsed
          ? "lg:grid-cols-[72px_minmax(0,1fr)] lg:[--sidebar-w:72px]"
          : "lg:grid-cols-[248px_minmax(0,1fr)] lg:[--sidebar-w:248px]",
        liveDesks.length > 1 &&
          "[--desk-nav-h:calc(4rem+env(safe-area-inset-bottom))] lg:[--desk-nav-h:0px]",
        showDock && "[--agent-dock-h:4.5rem]",
      )}
    >
      <aside
        className={cn(
          "sticky top-0 hidden h-dvh flex-col border-r bg-sidebar lg:flex",
          collapsed && "items-center",
        )}
      >
        <div
          className={cn(
            "mt-4 mb-6 flex items-center",
            collapsed ? "w-full flex-col gap-1" : "mx-3 justify-between gap-1",
          )}
        >
          <Link
            to="/"
            className={cn(
              "flex items-center rounded-xl",
              collapsed ? "size-10 justify-center" : "gap-2.5 px-2 py-1.5",
            )}
            title={collapsed ? "Convene · Early access" : "Convene"}
          >
            <DottedLogo size={collapsed ? 28 : 30} />
            {!collapsed ? (
              <span className="flex items-center gap-2">
                <span className="font-heading text-lg tracking-tight">Convene</span>
                <EarlyMark />
              </span>
            ) : null}
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((value) => !value)}
            className={cn(
              "flex shrink-0 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
              collapsed ? "size-10" : "size-8",
            )}
            aria-label={collapsed ? "Expand sidebar" : "Minimize sidebar"}
            title={collapsed ? "Expand sidebar" : "Minimize sidebar"}
          >
            {collapsed ? (
              <PanelLeftOpen className="size-4" />
            ) : (
              <PanelLeftClose className="size-4" />
            )}
          </button>
        </div>

        {desks.length > 0 || agentEnabled ? (
          <nav
            aria-label="Desks"
            className={cn(
              "flex flex-1 flex-col gap-0.5",
              collapsed ? "w-full items-center" : "px-3",
            )}
          >
            {agentEnabled ? <AiModeNav pathname={pathname} collapsed={collapsed} /> : null}
            {desks.map((desk) => (
              <DeskLink key={desk} desk={desk} pathname={pathname} collapsed={collapsed} />
            ))}
          </nav>
        ) : (
          <div className="flex-1" />
        )}

        <div
          className={cn(
            "flex flex-col gap-1 border-t",
            collapsed ? "w-full items-center py-3" : "p-3",
          )}
        >
          {showPeople ? (
            <Link
              to="/staff"
              activeOptions={{ exact: true }}
              title="People"
              className={cn(
                "flex items-center rounded-xl text-sm font-medium transition-colors [&_svg]:size-[18px]",
                collapsed ? "size-10 justify-center" : "h-10 gap-3 px-3",
                peopleActive
                  ? "bg-sidebar-accent text-sidebar-accent-foreground"
                  : "text-sidebar-foreground/80 hover:bg-muted hover:text-foreground",
              )}
            >
              <Users />
              {!collapsed ? "People" : null}
            </Link>
          ) : null}
          <AccountMenu user={user} variant={collapsed ? "compact" : "sidebar"} />
        </div>
      </aside>

      <div className="flex min-h-dvh min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b bg-background/85 px-4 pt-[max(0.625rem,env(safe-area-inset-top))] pb-2.5 backdrop-blur-md lg:hidden">
          <Link to="/" className="flex items-center gap-2 rounded-lg">
            <DottedLogo size={26} />
            <span className="font-heading text-lg tracking-tight">Convene</span>
            <EarlyMark />
          </Link>
          <div className="flex items-center gap-1">
            {showPeople ? (
              <Link
                to="/staff"
                activeOptions={{ exact: true }}
                className={cn(
                  "flex size-9 items-center justify-center rounded-full hover:bg-muted",
                  peopleActive ? "text-primary" : "text-muted-foreground hover:text-foreground",
                )}
                aria-label="People"
              >
                <Users className="size-5" />
              </Link>
            ) : null}
            {agentEnabled ? <AiModeLink pathname={pathname} /> : null}
            <AccountMenu user={user} variant="compact" />
          </div>
        </header>

        <main
          id="main"
          className={cn(
            "flex-1",
            showDock
              ? "pb-[calc(var(--desk-nav-h,0px)+var(--sticky-actions-h,0px)+5.5rem)]"
              : liveDesks.length > 1 && "pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-0",
          )}
        >
          {children}
        </main>

        {showDock ? <GlobalAgentDock userId={user.id} /> : null}

        {liveDesks.length > 1 ? (
          <nav
            aria-label="Desks"
            className="fixed inset-x-0 bottom-0 z-30 flex border-t bg-background/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
          >
            {liveDesks.map(({ desk, label, icon: Icon, to }) => {
              const active = isDeskPathActive(desk, pathname);
              return (
                <Link
                  key={desk}
                  to={to}
                  title={label}
                  className={cn(
                    "flex flex-1 flex-col items-center gap-0.5 py-2 text-xs",
                    active ? "text-primary" : "text-muted-foreground",
                  )}
                >
                  <Icon className="size-5" />
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>
        ) : null}
      </div>
    </div>
  );
}

function isAgentPath(pathname: string) {
  return pathname === "/agent" || pathname.startsWith("/agent/");
}

function isAiActionsPath(pathname: string) {
  return pathname === "/ai-actions" || pathname.startsWith("/ai-actions/");
}

function AiModeLink({ pathname }: { pathname: string }) {
  const active = isAgentPath(pathname);
  return (
    <Link
      to="/agent"
      aria-current={active ? "page" : undefined}
      className={buttonVariants({ variant: active ? "default" : "outline", size: "sm" })}
    >
      <Sparkles />
      AI mode
    </Link>
  );
}

function AiModeNav({ pathname, collapsed }: { pathname: string; collapsed: boolean }) {
  const active = isAgentPath(pathname);
  return (
    <Link
      to="/agent"
      title={collapsed ? "AI mode" : undefined}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex items-center rounded-xl text-sm font-medium transition-colors [&_svg]:size-[18px]",
        collapsed ? "size-10 justify-center" : "h-10 gap-3 px-3",
        active
          ? "bg-sidebar-accent text-sidebar-accent-foreground"
          : "text-sidebar-foreground/80 hover:bg-muted hover:text-foreground",
      )}
    >
      <Sparkles />
      {!collapsed ? <span className="flex-1">AI mode</span> : null}
    </Link>
  );
}

function DeskLink({
  desk,
  pathname,
  collapsed,
}: {
  desk: Desk;
  pathname: string;
  collapsed: boolean;
}) {
  const { label, icon: Icon, to } = DESK_META[desk];
  const base = cn(
    "flex items-center rounded-xl text-sm font-medium transition-colors [&_svg]:size-[18px]",
    collapsed ? "size-10 justify-center" : "h-10 gap-3 px-3",
  );

  if (!to) {
    return (
      <span
        className={cn(base, "cursor-default text-muted-foreground/70")}
        aria-disabled="true"
        title={`${label} isn't on the web yet`}
      >
        <Icon />
        {!collapsed ? (
          <>
            <span className="flex-1">{label}</span>
            <span className="rounded-full bg-muted px-1.5 py-0.5 text-[0.65rem] font-medium tracking-wide uppercase">
              Soon
            </span>
          </>
        ) : null}
      </span>
    );
  }

  const active = isDeskPathActive(desk, pathname);

  return (
    <Link
      to={to}
      title={collapsed ? label : undefined}
      className={cn(
        base,
        active
          ? "bg-sidebar-accent text-sidebar-accent-foreground"
          : "text-sidebar-foreground/80 hover:bg-muted hover:text-foreground",
      )}
    >
      <Icon />
      {!collapsed ? <span className="flex-1">{label}</span> : null}
    </Link>
  );
}

function EarlyMark() {
  return (
    <span className="rounded-full bg-muted px-1.5 py-0.5 text-[0.65rem] font-medium tracking-wide text-muted-foreground uppercase">
      Early
    </span>
  );
}

/** Work list + allotment detail share one nav selection. */
function isWorkPath(pathname: string) {
  return pathname === "/staff/work" || pathname.startsWith("/staff/allotments");
}

/** People directory — not Work or allotment routes. */
function isPeoplePath(pathname: string) {
  if (pathname === "/staff" || pathname === "/staff/") return true;
  if (isWorkPath(pathname)) return false;
  return pathname.startsWith("/staff/");
}

function isDeskPathActive(desk: Desk, pathname: string) {
  if (desk === "work") return isWorkPath(pathname);
  const to = DESK_META[desk].to;
  if (!to) return false;
  return pathname === to || pathname.startsWith(`${to}/`);
}
