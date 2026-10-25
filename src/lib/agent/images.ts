export const AGENT_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"] as const;

export const MAX_AGENT_IMAGE_BYTES = 4 * 1024 * 1024;

export type AgentImage = { data: string; mime_type: string };

const allowed = new Set<string>(AGENT_IMAGE_TYPES);

export function readAgentImage(file: File): Promise<AgentImage | { error: string }> {
  if (!allowed.has(file.type)) return Promise.resolve({ error: "Only images can be attached." });
  if (file.size > MAX_AGENT_IMAGE_BYTES)
    return Promise.resolve({ error: "That image is too large." });
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.addEventListener("error", () => resolve({ error: "That image couldn't be read." }));
    reader.addEventListener("load", () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const data = result.slice(result.indexOf(",") + 1);
      if (!data) {
        resolve({ error: "That image couldn't be read." });
        return;
      }
      resolve({ data, mime_type: file.type });
    });
    reader.readAsDataURL(file);
  });
}
