import { A2uiSurface } from "@a2ui/react/v0_9";
import {
  basicCatalog,
  injectBasicCatalogStyles,
  MessageProcessor,
  setMarkdownRenderer,
  type ProcessableMessage,
} from "@a2ui/web_core/v0_9";
import { type ComponentProps, useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { renderA2uiMarkdown } from "@/lib/agent/a2ui-markdown";
import { prepareSurfaceMessages } from "@/lib/agent/surface-messages";

setMarkdownRenderer(renderA2uiMarkdown);

type Surface = ComponentProps<typeof A2uiSurface>["surface"];

export type AgentAction = {
  name: string;
  context: Record<string, unknown>;
  userMessage?: string;
};

const EMPTY_SURFACES: Surface[] = [];
const snapshots = new WeakMap<MessageProcessor, Surface[]>();
const actionHandlers = new Map<symbol, (action: AgentAction) => void>();

export function A2uiView({
  messages,
  onAction,
}: {
  messages: unknown[];
  onAction: (action: AgentAction) => void;
}) {
  const [handlerId] = useState(() => Symbol());
  actionHandlers.set(handlerId, onAction);

  const processor = useMemo(() => {
    const next = new MessageProcessor([basicCatalog], (action) => {
      actionHandlers.get(handlerId)?.({
        name: action.name,
        context: action.context,
        userMessage: typeof action.userMessage === "string" ? action.userMessage : undefined,
      });
    });
    const prepared = prepareSurfaceMessages(messages) as ProcessableMessage[];
    try {
      next.processMessages(prepared);
      return next;
    } catch {
      next.dispose();
      const retry = new MessageProcessor([basicCatalog], (action) => {
        actionHandlers.get(handlerId)?.({
          name: action.name,
          context: action.context,
          userMessage: typeof action.userMessage === "string" ? action.userMessage : undefined,
        });
      });
      for (const message of prepared) {
        try {
          retry.processMessages([message]);
        } catch {
          // One bad message should not hide the rest of the surface.
        }
      }
      return retry;
    }
  }, [handlerId, messages]);

  useEffect(() => {
    return () => {
      actionHandlers.delete(handlerId);
    };
  }, [handlerId]);

  const subscribe = useCallback(
    (notify: () => void) => {
      if (!processor) return () => undefined;
      const bump = () => {
        snapshots.delete(processor);
        notify();
      };
      const created = processor.onSurfaceCreated(bump);
      const deleted = processor.onSurfaceDeleted(bump);
      return () => {
        created.unsubscribe();
        deleted.unsubscribe();
      };
    },
    [processor],
  );
  const getSnapshot = useCallback(() => readSurfaces(processor), [processor]);
  const surfaces = useSyncExternalStore(subscribe, getSnapshot, getEmptySurfaces);

  useEffect(() => {
    if (!processor) return;
    return () => {
      snapshots.delete(processor);
      processor.dispose();
    };
  }, [processor]);

  useEffect(() => {
    injectBasicCatalogStyles();
  }, []);

  if (surfaces.length === 0) return null;
  return (
    <div className="a2ui-surface flex flex-col gap-3 rounded-3xl border border-foreground/10 bg-white/55 p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] backdrop-blur-xl dark:bg-white/8 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]">
      {surfaces.map((surface) => (
        <A2uiSurface key={surface.id} surface={surface} />
      ))}
    </div>
  );
}

function getEmptySurfaces() {
  return EMPTY_SURFACES;
}

function readSurfaces(processor: MessageProcessor | null): Surface[] {
  if (!processor) return EMPTY_SURFACES;
  const surfaces = [...processor.model.surfacesMap.values()] as Surface[];
  if (surfaces.length === 0) {
    snapshots.delete(processor);
    return EMPTY_SURFACES;
  }
  const cached = snapshots.get(processor);
  if (cached && cached.length === surfaces.length && cached.every((item, index) => item === surfaces[index])) {
    return cached;
  }
  snapshots.set(processor, surfaces);
  return surfaces;
}
