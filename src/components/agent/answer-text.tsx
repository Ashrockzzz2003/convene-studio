import { Link } from "@tanstack/react-router";
import { ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { AnswerPart, AnswerPerson } from "@/lib/agent/answer";
import { segmentAnswer } from "@/lib/agent/answer";

export function AnswerText({ text, people }: { text: string; people: AnswerPerson[] }) {
  const blocks = groupBlocks(segmentAnswer(text, people));
  return (
    <div className="flex flex-col gap-3 text-base leading-relaxed text-foreground">
      {blocks.map((block) => {
        if (block.kind === "image") return <InlineImage key={block.part.src} alt={block.part.alt} src={block.part.src} />;
        if (block.kind === "fence") return <CodeBlock key={inlineKey([block.part])} lang={block.part.lang} text={block.part.text} />;
        if (block.kind === "heading") return <Heading key={inlineKey(block.parts)} level={block.level} parts={block.parts} />;
        if (block.kind === "list") {
          const List = block.ordered ? "ol" : "ul";
          return (
            <List key={block.items.map(inlineKey).join("|").slice(0, 160)} className={block.ordered ? orderedClass : bulletClass}>
              {keyedItems(block.items).map(({ key, item }) => (
                <li key={key}>
                  <Parts parts={item} />
                </li>
              ))}
            </List>
          );
        }
        return (
          <p key={inlineKey(block.parts)} className="whitespace-pre-wrap">
            <Parts parts={block.parts} />
          </p>
        );
      })}
    </div>
  );
}

const bulletClass = "list-disc space-y-1 pl-5";
const orderedClass = "list-decimal space-y-1 pl-5";
const codeClass = "rounded-md bg-foreground/10 px-1.5 py-0.5 font-mono text-[0.85em]";

function Parts({ parts }: { parts: AnswerPart[] }) {
  return keyedParts(parts).map(({ key, part }) => <AnswerPartView key={key} part={part} />);
}

function AnswerPartView({ part }: { part: AnswerPart }) {
  if (part.kind === "strong") return <strong className="font-semibold">{part.text}</strong>;
  if (part.kind === "em") return <em><Parts parts={part.parts} /></em>;
  if (part.kind === "code") return <code className={codeClass}>{part.text}</code>;
  if (part.kind === "heading" || part.kind === "item") return <Parts parts={part.parts} />;
  if (part.kind === "fence") return <CodeBlock lang={part.lang} text={part.text} />;
  if (part.kind === "money") {
    return (
      <Link to="/finance" className="font-semibold tabular-nums underline-offset-4 hover:underline">
        {part.text}
      </Link>
    );
  }
  if (part.kind === "link") return <RecordLink href={part.href}>{part.text}</RecordLink>;
  if (part.kind === "external") {
    return (
      <a href={part.href} target="_blank" rel="noreferrer" className={linkClass}>
        {part.text}
      </a>
    );
  }
  if (part.kind === "person") return <PersonChip person={part.person} label={part.label} href={part.href} />;
  return part.kind === "text" ? part.text : null;
}

const linkClass = "font-medium underline decoration-muted-foreground/50 underline-offset-4 hover:decoration-foreground";

function RecordLink({ href, children, className = linkClass }: { href: string; children: ReactNode; className?: string }) {
  const users = /^\/users(?:\?q=([^#]*))?$/.exec(href);
  if (users) {
    const q = users[1] ? decodeURIComponent(users[1]) : undefined;
    return (
      <Link to="/users" search={q ? { q } : {}} className={className}>
        {children}
      </Link>
    );
  }
  const staff = /^\/staff\/([^/]+)$/.exec(href);
  if (staff?.[1]) {
    return (
      <Link to="/staff/$userId" params={{ userId: staff[1] }} className={className}>
        {children}
      </Link>
    );
  }
  const allotment = /^\/staff\/allotments\/([^/]+)$/.exec(href);
  if (allotment?.[1]) {
    return (
      <Link to="/staff/allotments/$allotmentId" params={{ allotmentId: allotment[1] }} className={className}>
        {children}
      </Link>
    );
  }
  const spend = /^\/finance\/procurements\/([^/]+)$/.exec(href);
  if (spend?.[1]) {
    return (
      <Link to="/finance/procurements/$procurementId" params={{ procurementId: spend[1] }} className={className}>
        {children}
      </Link>
    );
  }
  const bill = /^\/finance\/bills\/([^/]+)$/.exec(href);
  if (bill?.[1]) {
    return (
      <Link to="/finance/bills/$billId" params={{ billId: bill[1] }} className={className}>
        {children}
      </Link>
    );
  }
  const room = /^\/stay\/pools\/([^/]+)\/rooms\/([^/]+)$/.exec(href);
  if (room?.[1] && room[2]) {
    return (
      <Link
        to="/stay/pools/$poolId/rooms/$roomId"
        params={{ poolId: room[1], roomId: room[2] }}
        className={className}
      >
        {children}
      </Link>
    );
  }
  const pool = /^\/stay\/pools\/([^/]+)$/.exec(href);
  if (pool?.[1]) {
    return (
      <Link to="/stay/pools/$poolId" params={{ poolId: pool[1] }} className={className}>
        {children}
      </Link>
    );
  }
  const transport = /^\/transport\/([^/]+)$/.exec(href);
  if (transport?.[1]) {
    return (
      <Link to="/transport/$requestId" params={{ requestId: transport[1] }} className={className}>
        {children}
      </Link>
    );
  }
  const poster = /^\/pr\/([^/]+)$/.exec(href);
  if (poster?.[1]) {
    return (
      <Link to="/pr/$posterId" params={{ posterId: poster[1] }} className={className}>
        {children}
      </Link>
    );
  }
  const event = /^\/hub\/venues\/([^/]+)\/events\/([^/]+)$/.exec(href);
  if (event?.[1] && event[2]) {
    return (
      <Link
        to="/hub/venues/$venueId/events/$eventId"
        params={{ venueId: event[1], eventId: event[2] }}
        className={className}
      >
        {children}
      </Link>
    );
  }
  const venue = /^\/hub\/venues\/([^/]+)$/.exec(href);
  if (venue?.[1]) {
    return (
      <Link to="/hub/venues/$venueId" params={{ venueId: venue[1] }} className={className}>
        {children}
      </Link>
    );
  }
  const status = /^\/status\/([^/]+)\/([^/]+)$/.exec(href);
  if (status?.[1] && status[2]) {
    return (
      <Link
        to="/status/$targetType/$targetId"
        params={{ targetType: status[1], targetId: status[2] }}
        className={className}
      >
        {children}
      </Link>
    );
  }
  const aiAction = /^\/ai-actions\/([^/]+)$/.exec(href);
  if (aiAction?.[1]) {
    return (
      <Link
        to="/ai-actions/$actionId"
        params={{ actionId: aiAction[1] }}
        className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/12 px-2.5 py-0.5 align-baseline text-sm font-semibold text-amber-700 no-underline transition-colors hover:bg-amber-500/20 dark:text-amber-300"
      >
        <ShieldCheck className="size-3.5 shrink-0" />
        {children}
      </Link>
    );
  }
  if (
    href === "/finance" ||
    href === "/stay" ||
    href === "/hub" ||
    href === "/pr" ||
    href === "/staff" ||
    href === "/users" ||
    href === "/ai-actions"
  ) {
    return (
      <Link to={href} className={className}>
        {children}
      </Link>
    );
  }
  return <span>{children}</span>;
}

function Heading({ level, parts }: { level: 1 | 2 | 3 | 4 | 5 | 6; parts: AnswerPart[] }) {
  const className = level <= 1 ? "text-xl font-semibold tracking-tight" : level === 2 ? "text-lg font-semibold tracking-tight" : "font-semibold";
  if (level <= 1) return <h2 className={className}><Parts parts={parts} /></h2>;
  if (level === 2) return <h3 className={className}><Parts parts={parts} /></h3>;
  return <h4 className={className}><Parts parts={parts} /></h4>;
}

function CodeBlock({ lang, text }: { lang: string; text: string }) {
  return (
    <pre className="overflow-x-auto rounded-2xl border border-foreground/10 bg-foreground/6 px-3.5 py-3 font-mono text-[13px] leading-relaxed">
      {lang ? <span className="mb-2 block text-[11px] font-sans tracking-wide text-muted-foreground uppercase">{lang}</span> : null}
      <code>{text}</code>
    </pre>
  );
}

function InlineImage({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <p className="text-sm text-muted-foreground">{alt}</p>;
  return (
    <a href={src} target="_blank" rel="noreferrer" className="block">
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        className="max-h-80 max-w-full rounded-lg border object-contain"
        onError={() => setFailed(true)}
      />
    </a>
  );
}

function groupBlocks(parts: AnswerPart[]) {
  const blocks: Array<
    | { kind: "inline"; parts: AnswerPart[] }
    | { kind: "image"; part: Extract<AnswerPart, { kind: "image" }> }
    | { kind: "fence"; part: Extract<AnswerPart, { kind: "fence" }> }
    | { kind: "heading"; level: 1 | 2 | 3 | 4 | 5 | 6; parts: AnswerPart[] }
    | { kind: "list"; ordered: boolean; items: AnswerPart[][] }
  > = [];
  for (const part of parts) {
    if (part.kind === "image") {
      blocks.push({ kind: "image", part });
      continue;
    }
    if (part.kind === "fence") {
      blocks.push({ kind: "fence", part });
      continue;
    }
    if (part.kind === "heading") {
      blocks.push({ kind: "heading", level: part.level, parts: part.parts });
      continue;
    }
    if (part.kind === "item") {
      const ordered = /^\d/.test(part.marker);
      const previous = blocks.at(-1);
      if (previous?.kind === "list" && previous.ordered === ordered) previous.items.push(part.parts);
      else blocks.push({ kind: "list", ordered, items: [part.parts] });
      continue;
    }
    if (part.kind === "text" && !part.text.trim()) {
      const previous = blocks.at(-1);
      if (previous?.kind === "inline") previous.parts.push(part);
      continue;
    }
    const previous = blocks.at(-1);
    if (previous?.kind === "inline") previous.parts.push(part);
    else blocks.push({ kind: "inline", parts: [part] });
  }
  return blocks;
}

const chipClass =
  "rounded-md bg-muted px-1 py-0.5 font-medium underline decoration-dotted decoration-muted-foreground/70 underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring";

function PersonChip({ person, label, href }: { person: AnswerPerson; label: string; href?: string }) {
  const anchor = useRef<HTMLSpanElement>(null);
  const [card, setCard] = useState<{ top: number; left: number; below: boolean } | null>(null);
  const name = href ? (
    <RecordLink href={href} className={chipClass}>
      {label}
    </RecordLink>
  ) : (
    <Link to="/users" search={{ q: person.name }} className={chipClass}>
      {label}
    </Link>
  );

  function place() {
    const rect = anchor.current?.getBoundingClientRect();
    if (!rect) return;
    const below = rect.top < 200;
    setCard({
      top: below ? rect.bottom : rect.top,
      left: Math.max(12, Math.min(rect.left, window.innerWidth - 276)),
      below,
    });
  }

  useEffect(() => {
    if (!card) return;
    const hide = () => setCard(null);
    window.addEventListener("scroll", hide, true);
    window.addEventListener("resize", hide);
    return () => {
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("resize", hide);
    };
  }, [card]);

  return (
    <span ref={anchor} className="relative inline-block" onMouseEnter={place} onMouseLeave={() => setCard(null)} onFocus={place} onBlur={() => setCard(null)}>
      {name}
      {card ? (
        <span
          role="tooltip"
          className="fixed z-50 w-64 animate-in text-left text-sm text-popover-foreground duration-micro ease-smooth fade-in zoom-in-95"
          style={{
            top: card.below ? card.top : undefined,
            bottom: card.below ? undefined : window.innerHeight - card.top,
            left: card.left,
            paddingTop: card.below ? 8 : 0,
            paddingBottom: card.below ? 0 : 8,
          }}
        >
          <span className="block rounded-2xl border border-white/20 bg-popover/90 p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_16px_40px_rgba(0,0,0,0.35)] backdrop-blur-xl">
            <span className="block font-medium">{label}</span>
            <span className="mt-1 block truncate text-muted-foreground">{person.email}</span>
            {person.phone ? <span className="mt-0.5 block text-muted-foreground">{person.phone}</span> : null}
            <span className="mt-2 flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span className="truncate">{person.category || "Registration"}</span>
              <span className="shrink-0 capitalize">{person.status}</span>
            </span>
            <Link
              to="/users"
              search={{ q: person.name }}
              className="mt-3 inline-flex text-xs font-medium text-primary underline-offset-4 hover:underline"
            >
              Open in Registrations
            </Link>
          </span>
        </span>
      ) : null}
    </span>
  );
}

function keyedItems(items: AnswerPart[][]) {
  const seen = new Map<string, number>();
  return items.map((item) => {
    const base = inlineKey(item) || "item";
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return { key: count === 0 ? base : `${base}-${count}`, item };
  });
}

function keyedParts(parts: AnswerPart[]) {
  const seen = new Map<string, number>();
  return parts.map((part) => {
    const base = partKey(part);
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return { key: count === 0 ? base : `${base}-${count}`, part };
  });
}

function inlineKey(parts: AnswerPart[]) {
  return parts.map(partKey).join("|").slice(0, 160);
}

function partKey(part: AnswerPart): string {
  if (part.kind === "person") return `person-${part.person.email}-${part.label}`;
  if (part.kind === "link" || part.kind === "external") return `${part.kind}-${part.href}-${part.text}`;
  if (part.kind === "image") return `image-${part.src}`;
  if (part.kind === "code" || part.kind === "fence") return `${part.kind}-${part.text}`;
  if (part.kind === "em" || part.kind === "heading" || part.kind === "item") return `${part.kind}-${part.parts.map(partKey).join(",")}`;
  if (part.kind === "text") return `text-${part.text}`;
  return `${part.kind}-${part.text}`;
}
