import { useEffect, useRef, useState } from "react";
import type { AgentTextFile } from "@/lib/agent/attachments";
import type { AgentImage } from "@/lib/agent/images";

export type QueuedPrompt = {
  id: string;
  text: string;
  images: AgentImage[];
  files: AgentTextFile[];
  guidance?: string;
};

export function moveQueueItem(items: QueuedPrompt[], id: string, direction: -1 | 1): QueuedPrompt[] {
  const index = items.findIndex((item) => item.id === id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= items.length) return items;
  const next = items.slice();
  const [item] = next.splice(index, 1);
  if (!item) return items;
  next.splice(target, 0, item);
  return next;
}

/** Holds follow-ups typed while a reply is running, then sends them one at a time. */
export function usePromptQueue(options: {
  busy: boolean;
  /** Approval wait or a thread load. The queue stays put until this clears. */
  hold: boolean;
  /** Return false when a run is already in flight, so the item stays queued. */
  send: (item: QueuedPrompt) => boolean | void;
}) {
  const [queue, setQueue] = useState<QueuedPrompt[]>([]);
  const pumping = useRef(false);
  const sendRef = useRef(options.send);

  useEffect(() => {
    sendRef.current = options.send;
  }, [options.send]);

  useEffect(() => {
    if (options.busy) pumping.current = false;
  }, [options.busy]);

  useEffect(() => {
    if (options.busy || options.hold || pumping.current || queue.length === 0) return;
    const next = queue[0];
    if (!next) return;
    pumping.current = true;
    if (sendRef.current(next) === false) {
      pumping.current = false;
      return;
    }
    setQueue(queue.slice(1));
  }, [options.busy, options.hold, queue]);

  return {
    queue,
    enqueue(text: string, images: AgentImage[], files: AgentTextFile[] = [], guidance?: string) {
      const trimmed = text.trim();
      if (!trimmed && images.length === 0 && files.length === 0 && !guidance) return;
      setQueue((current) => [
        ...current,
        { id: crypto.randomUUID(), text: trimmed, images, files, guidance },
      ]);
    },
    remove(id: string) {
      setQueue((current) => current.filter((item) => item.id !== id));
    },
    move(id: string, direction: -1 | 1) {
      setQueue((current) => moveQueueItem(current, id, direction));
    },
    clear() {
      setQueue([]);
    },
  };
}
