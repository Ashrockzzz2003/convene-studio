import { useRouter } from "@tanstack/react-router";
import { RotateCw, WifiOff } from "lucide-react";
import { useState } from "react";
import { DottedLogo } from "@/components/brand/dotted-logo";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { ApiError } from "@/lib/api/client";
import { useOnline } from "@/lib/use-online";

/** Shown while the first session check runs; Cloud Run cold starts can take a few seconds. */
export function SplashScreen() {
  return (
    <main
      className="flex min-h-dvh animate-in flex-col items-center justify-center gap-4 fade-in duration-panel ease-smooth"
      aria-busy="true"
      aria-label="Loading Convene"
    >
      <DottedLogo size={72} />
      <span className="font-heading text-xl tracking-tight">Convene</span>
    </main>
  );
}

export function AppErrorScreen({ error }: { error: unknown }) {
  const router = useRouter();
  const online = useOnline();
  const [retrying, setRetrying] = useState(false);

  const unreachable =
    !online ||
    (error instanceof ApiError &&
      (error.failure === "network" ||
        error.failure === "timeout" ||
        error.failure === "unavailable"));

  const retry = async () => {
    setRetrying(true);
    try {
      await router.invalidate();
    } finally {
      setRetrying(false);
    }
  };

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 p-6 text-center">
      {unreachable ? (
        <span className="flex size-16 items-center justify-center rounded-3xl bg-muted text-muted-foreground">
          <WifiOff className="size-7" />
        </span>
      ) : (
        <DottedLogo size={72} />
      )}
      <div className="flex max-w-sm flex-col gap-2">
        <h1 className="font-heading text-2xl tracking-tight">
          {unreachable ? "Can't reach Convene" : "Something went wrong"}
        </h1>
        <p className="text-muted-foreground">
          {!online
            ? "You're offline. Reconnect and we'll pick up where you left off."
            : unreachable
              ? "The server didn't respond. It may be waking up — try again in a moment."
              : "An unexpected error stopped this page from loading."}
        </p>
      </div>
      <Button
        size="lg"
        className="h-12 rounded-full px-6 text-base"
        disabled={retrying}
        onClick={retry}
      >
        {retrying ? <Spinner data-icon="inline-start" /> : <RotateCw data-icon="inline-start" />}
        Try again
      </Button>
    </main>
  );
}
