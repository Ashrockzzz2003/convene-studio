/** Make list-item bindings relative so `/name` reads the current row, not the root. */
export function prepareSurfaceMessages(messages: unknown[]): unknown[] {
  return messages.map((message) => {
    if (!isRecord(message) || !isRecord(message.updateComponents)) return message;
    const components = message.updateComponents.components;
    if (!Array.isArray(components)) return message;

    const byId = new Map<string, Record<string, unknown>>();
    for (const component of components) {
      if (isRecord(component) && typeof component.id === "string") byId.set(component.id, component);
    }

    const templateIds = new Set<string>();
    const visit = (id: string) => {
      if (templateIds.has(id) || !byId.has(id)) return;
      templateIds.add(id);
      const component = byId.get(id);
      if (!component) return;
      if (Array.isArray(component.children)) {
        for (const child of component.children) if (typeof child === "string") visit(child);
      }
      if (typeof component.child === "string") visit(component.child);
    };
    for (const component of byId.values()) {
      const children = component.children;
      if (
        isRecord(children) &&
        typeof children.componentId === "string" &&
        typeof children.path === "string"
      ) {
        visit(children.componentId);
      }
    }
    if (templateIds.size === 0) return message;

    return {
      ...message,
      updateComponents: {
        ...message.updateComponents,
        components: components.map((component) =>
          isRecord(component) && typeof component.id === "string" && templateIds.has(component.id)
            ? relativizeBindings(component)
            : component,
        ),
      },
    };
  });
}

function relativizeBindings(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(relativizeBindings);
  if (!isRecord(value)) return value;
  if (typeof value.componentId === "string" && typeof value.path === "string") return value;
  if (isDataBinding(value) && typeof value.path === "string" && /^\/[^/]+$/.test(value.path)) {
    return { path: value.path.slice(1) };
  }
  let changed = false;
  const next: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    const rewritten = relativizeBindings(item);
    next[key] = rewritten;
    if (rewritten !== item) changed = true;
  }
  return changed ? next : value;
}

function isDataBinding(value: Record<string, unknown>) {
  const keys = Object.keys(value);
  return keys.length === 1 && keys[0] === "path";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object";
}
