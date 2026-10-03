import { createFileRoute, Link } from "@tanstack/react-router";
import { cn } from "cn";
import { ArrowRight, BedDouble, Building2, CarFront, Megaphone, Wallet } from "lucide-react";
import { useEffect } from "react";
import { BrandBackdrop } from "@/components/brand/brand-backdrop";
import { DottedLogo } from "@/components/brand/dotted-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { buttonVariants } from "@/components/ui/button";
import { markWelcomeSeen } from "@/lib/auth/session";
import { useDocumentTitle } from "@/lib/use-document-title";

export const Route = createFileRoute("/_guest/welcome")({
  component: WelcomePage,
});

const DESKS = [
  { label: "Transport", icon: CarFront, tone: "text-brand-blue" },
  { label: "Stay", icon: BedDouble, tone: "text-brand-green" },
  { label: "Finance", icon: Wallet, tone: "text-brand-yellow" },
  { label: "Design", icon: Megaphone, tone: "text-brand-red" },
  { label: "Hub", icon: Building2, tone: "text-muted-foreground" },
];

function WelcomePage() {
  const search = Route.useSearch();
  useDocumentTitle("");

  useEffect(markWelcomeSeen, []);

  return (
    <div className="relative flex min-h-dvh flex-col">
      <BrandBackdrop />

      <header className="relative flex justify-end p-4 sm:p-6">
        <ThemeToggle />
      </header>

      <main className="relative flex flex-1 flex-col items-center justify-center px-6 pb-8 text-center">
        <div className="flex animate-rise-in flex-col items-center gap-5">
          <span className="rounded-full bg-surface/70 p-5 shadow-sm ring-1 ring-border/60 backdrop-blur dark:bg-card">
            <DottedLogo size={132} />
          </span>
          <h1 className="font-heading text-5xl tracking-tight sm:text-6xl">Convene</h1>
          <p className="text-lg text-foreground/80 sm:text-xl">Event ops, in one place.</p>
          <p className="max-w-md text-muted-foreground">
            Venues, stay, transport, finance &amp; PR — one desk for the whole event.
          </p>

          <ul className="mt-2 flex flex-wrap justify-center gap-2" aria-label="Desks">
            {DESKS.map(({ label, icon: Icon, tone }) => (
              <li
                key={label}
                className="flex items-center gap-1.5 rounded-full border bg-surface/80 px-3 py-1.5 text-sm backdrop-blur"
              >
                <Icon className={`size-4 ${tone}`} aria-hidden />
                {label}
              </li>
            ))}
          </ul>
        </div>
      </main>

      <footer className="relative flex justify-center px-4 pb-6 sm:pb-10">
        <section
          className="flex w-full max-w-md animate-rise-in flex-col gap-4 rounded-[1.75rem] border bg-card/90 p-6 text-left shadow-sm backdrop-blur [animation-delay:120ms]"
          aria-labelledby="welcome-cta"
        >
          <div className="flex flex-col gap-1">
            <h2 id="welcome-cta" className="text-lg font-semibold">
              Ready when you are
            </h2>
            <p className="text-sm text-muted-foreground">
              Sign in with your Convene account to open your desk. Guests use the details the event
              team emailed them to book and track a cab.
            </p>
          </div>
          <Link
            to="/sign-in"
            search={search}
            className={cn(buttonVariants({ size: "lg" }), "h-12 rounded-full text-base")}
          >
            Sign in
            <ArrowRight data-icon="inline-end" />
          </Link>
        </section>
      </footer>
    </div>
  );
}
