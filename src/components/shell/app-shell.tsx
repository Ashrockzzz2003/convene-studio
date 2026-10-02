import { Link, useRouterState } from "@tanstack/react-router";
import { cn } from "cn";
import { Users } from "lucide-react";
import type { ReactNode } from "react";
import { DottedLogo } from "@/components/brand/dotted-logo";
import { AccountMenu } from "@/components/shell/account-menu";
import { DESK_META } from "@/components/shell/desks";
import { canStaffWriteAnywhere, type Desk, visibleDesks } from "@/lib/access";
import type { User } from "@/lib/auth/types";

/**
 * Signed-in frame. Desktop: 248px sidebar with desks + account. Below `lg`: a slim
 * top bar; desks move to a bottom bar only when there's more than one live desk.
 */
export function AppShell({ user, children }: { user: User; children: ReactNode }) {
  const desks = visibleDesks(user);
  // Directory is for org admins — members use Work only.
  const showPeople = canStaffWriteAnywhere(user);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const peopleActive = isPeoplePath(pathname);
  const liveDesks = desks.flatMap((desk) => {
    const meta = DESK_META[desk];
    return meta.to ? [{ desk, ...meta, to: meta.to }] : [];
  });

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col border-r bg-sidebar lg:flex">
        <Link to="/" className="mx-3 mt-4 mb-6 flex items-center gap-2.5 rounded-lg px-2 py-1.5">
          <DottedLogo size={30} />
          <span className="font-heading text-lg tracking-tight">Convene</span>
        </Link>

        {desks.length > 0 ? (
          <nav aria-label="Desks" className="flex flex-1 flex-col gap-0.5 px-3">
            {desks.map((desk) => (
              <DeskLink key={desk} desk={desk} pathname={pathname} />
            ))}
          </nav>
        ) : (
          <div className="flex-1" />
        )}

        <div className="flex flex-col gap-1 border-t p-3">
          {showPeople ? (
            <Link
              to="/staff"
              activeOptions={{ exact: true }}
              className={cn(
                "flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors [&_svg]:size-[18px]",
                peopleActive
                  ? "bg-sidebar-accent text-sidebar-accent-foreground"
                  : "text-sidebar-foreground/80 hover:bg-muted hover:text-foreground",
              )}
            >
              <Users />
              People
            </Link>
          ) : null}
          <AccountMenu user={user} variant="sidebar" />
        </div>
      </aside>

      <div className="flex min-h-dvh min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b bg-background/85 px-4 pt-[max(0.625rem,env(safe-area-inset-top))] pb-2.5 backdrop-blur-md lg:hidden">
          <Link to="/" className="flex items-center gap-2 rounded-lg">
            <DottedLogo size={26} />
            <span className="font-heading text-lg tracking-tight">Convene</span>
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
            <AccountMenu user={user} variant="compact" />
          </div>
        </header>

        <main
          id="main"
          className={cn(
            "flex-1",
            liveDesks.length > 1 &&
              "pb-[calc(4rem+env(safe-area-inset-bottom))] [--desk-nav-h:calc(4rem+env(safe-area-inset-bottom))] lg:pb-0 lg:[--desk-nav-h:0px]",
          )}
        >
          {children}
        </main>

        {liveDesks.length > 1 ? (
          <nav
            aria-label="Desks"
            className="fixed inset-x-0 bottom-0 z-30 flex border-t bg-background/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
          >
            {liveDesks.map(({ desk, label, icon: Icon, to, earlyAccess }) => {
              const active = isDeskPathActive(desk, pathname);
              return (
                <Link
                  key={desk}
                  to={to}
                  title={earlyAccess ? `${label} · Early access` : label}
                  className={cn(
                    "flex flex-1 flex-col items-center gap-0.5 py-2 text-xs",
                    active ? "text-primary" : "text-muted-foreground",
                  )}
                >
                  <Icon className="size-5" />
                  <span className="flex items-center gap-1">
                    {label}
                    {earlyAccess ? (
                      <span className="rounded bg-muted px-1 py-px text-[0.55rem] font-medium tracking-wide text-muted-foreground uppercase">
                        EA
                      </span>
                    ) : null}
                  </span>
                </Link>
              );
            })}
          </nav>
        ) : null}
      </div>
    </div>
  );
}

function DeskLink({ desk, pathname }: { desk: Desk; pathname: string }) {
  const { label, icon: Icon, to, earlyAccess } = DESK_META[desk];
  const base =
    "flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors [&_svg]:size-[18px]";

  if (!to) {
    return (
      <span
        className={cn(base, "cursor-default text-muted-foreground/70")}
        aria-disabled="true"
        title={`${label} isn't on the web yet`}
      >
        <Icon />
        <span className="flex-1">{label}</span>
        <span className="rounded-full bg-muted px-1.5 py-0.5 text-[0.65rem] font-medium tracking-wide uppercase">
          Soon
        </span>
      </span>
    );
  }

  const active = isDeskPathActive(desk, pathname);

  return (
    <Link
      to={to}
      title={earlyAccess ? `${label} · Early access — still being shaped` : undefined}
      className={cn(
        base,
        active
          ? "bg-sidebar-accent text-sidebar-accent-foreground"
          : "text-sidebar-foreground/80 hover:bg-muted hover:text-foreground",
      )}
    >
      <Icon />
      <span className="flex-1">{label}</span>
      {earlyAccess ? (
        <span className="rounded-full bg-muted px-1.5 py-0.5 text-[0.65rem] font-medium tracking-wide text-muted-foreground uppercase">
          Early
        </span>
      ) : null}
    </Link>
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
