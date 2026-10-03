import { Link } from "@tanstack/react-router";
import { FileText } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { StatusRail, toneSurface, toneText } from "@/components/desk/kit";
import { Amount, workflowTone } from "@/components/finance/bits";
import { statusLabel } from "@/lib/finance/sections";
import type { Bill } from "@/lib/finance/types";
import { placeSearch } from "@/lib/hub-nav";
import { cn } from "cn";

type Place = { venueId?: string; eventId?: string };

function isImageBill(bill: Bill) {
  return (
    !!bill.file_type?.startsWith("image/") ||
    !!bill.download_url?.match(/\.(png|jpe?g|gif|webp)(\?|$)/i)
  );
}

function isPdfBill(bill: Bill) {
  return (
    bill.file_type === "application/pdf" ||
    !!bill.download_url?.match(/\.pdf(\?|$)/i)
  );
}

/** Horizontal snap carousel of bill lineages for one spend. */
export function SpendBillsCarousel({
  bills,
  place,
  from = "spendBills",
}: {
  bills: Bill[];
  place: Place;
  /** Passed through to bill detail for Back. */
  from?: "spend" | "spendBills";
}) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const multi = bills.length > 1;

  useEffect(() => {
    if (!multi) return;
    const el = scrollerRef.current;
    if (!el) return;
    const onScroll = () => {
      const slide = el.querySelector<HTMLElement>("[data-bill-slide]");
      if (!slide) return;
      const gap = 8;
      const width = slide.offsetWidth + gap;
      const index = Math.round(el.scrollLeft / width);
      setActive(Math.min(Math.max(index, 0), bills.length - 1));
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => el.removeEventListener("scroll", onScroll);
  }, [multi, bills.length]);

  if (bills.length === 0) return null;

  if (!multi) {
    return <BillSlideCard bill={bills[0]!} place={place} from={from} />;
  }

  return (
    <div className="flex flex-col gap-2">
      <div
        ref={scrollerRef}
        className="-mx-1 flex snap-x snap-mandatory gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {bills.map((bill) => (
          <div
            key={bill.id}
            data-bill-slide
            className="w-[88%] shrink-0 snap-center sm:w-[min(100%,24rem)]"
          >
            <BillSlideCard bill={bill} place={place} from={from} />
          </div>
        ))}
      </div>
      <div className="flex items-center justify-center gap-2 px-1">
        <div className="flex items-center gap-1.5" aria-hidden>
          {bills.map((bill, i) => (
            <span
              key={bill.id}
              className={cn(
                "size-1.5 rounded-full transition-colors",
                i === active ? "bg-foreground" : "bg-muted-foreground/35",
              )}
            />
          ))}
        </div>
        <span className="text-xs tabular-nums text-muted-foreground">
          {active + 1} / {bills.length}
        </span>
      </div>
    </div>
  );
}

function BillSlideCard({
  bill,
  place,
  from,
}: {
  bill: Bill;
  place: Place;
  from: "spend" | "spendBills";
}) {
  const placeQ = placeSearch(place);
  const image = isImageBill(bill);
  const pdf = isPdfBill(bill);
  const tone = workflowTone(bill.status);

  return (
    <Link
      to="/finance/bills/$billId"
      params={{ billId: bill.id }}
      search={{ tab: "bills", from, ...placeQ }}
      className={cn(
        "relative flex h-80 flex-col overflow-hidden rounded-2xl border transition-colors hover:brightness-[0.98]",
        toneSurface[tone],
      )}
    >
      <StatusRail tone={tone} />
      <div className="relative h-64 shrink-0 bg-background/50">
        {image && bill.download_url ? (
          <img
            src={bill.download_url}
            alt={bill.file_name}
            className="size-full object-contain"
          />
        ) : pdf && bill.download_url ? (
          <iframe
            title={bill.file_name}
            src={bill.download_url}
            className="pointer-events-none size-full border-0 bg-background"
          />
        ) : (
          <div className="flex size-full flex-col items-center justify-center gap-2 px-4 text-muted-foreground">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-muted">
              <FileText className="size-6" />
            </span>
            <span className="text-sm">
              {bill.download_url ? "Open on detail" : "Preview isn’t ready"}
            </span>
          </div>
        )}
        {(bill.version ?? 1) > 1 ? (
          <span className="absolute top-2.5 right-2.5 rounded-full bg-background/90 px-2 py-0.5 text-[0.65rem] font-medium shadow-sm ring-1 ring-border backdrop-blur-sm">
            v{bill.version}
          </span>
        ) : null}
      </div>
      <div className="flex h-16 shrink-0 items-center gap-3 px-4 pl-5">
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{bill.file_name}</p>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            <span className={toneText[tone]}>{statusLabel(bill.status)}</span>
          </p>
        </div>
        <Amount cents={bill.amount_cents} className="shrink-0 font-heading text-base" />
      </div>
    </Link>
  );
}
