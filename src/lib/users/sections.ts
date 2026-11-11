export function categoryList(value?: string | string[]): string[] {
  if (!value) return [];
  return (Array.isArray(value) ? value : [value]).map((item) => item.trim()).filter(Boolean);
}

export function toggleCategory(selected: string[], name: string): string[] | undefined {
  const next = new Set(selected);
  if (next.has(name)) next.delete(name);
  else next.add(name);
  return next.size ? [...next] : undefined;
}

export function inSelectedCategories(category: string, selected: string[]): boolean {
  if (selected.length === 0) return true;
  return selected.includes(category || "Unknown");
}
