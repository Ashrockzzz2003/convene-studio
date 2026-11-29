export const AGENT_MODEL_PROFILES = ["fast", "thorough"] as const;

export type AgentModelProfile = (typeof AGENT_MODEL_PROFILES)[number];

const STORAGE_KEY = "convene_agent_model_profile";

export const MODEL_PROFILE_COPY: Record<
  AgentModelProfile,
  { label: string; hint: string; detail: string }
> = {
  fast: {
    label: "Quick",
    hint: "Everyday desk questions",
    detail: "Composer with fast mode — lower latency.",
  },
  thorough: {
    label: "Complex",
    hint: "Tickets, imports & reviews",
    detail: "Gemini with more context — slower, sharper on scans.",
  },
};

export function isAgentModelProfile(value: unknown): value is AgentModelProfile {
  return value === "fast" || value === "thorough";
}

export function readStoredModelProfile(): AgentModelProfile {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return isAgentModelProfile(raw) ? raw : "thorough";
  } catch {
    return "thorough";
  }
}

export function storeModelProfile(profile: AgentModelProfile) {
  try {
    localStorage.setItem(STORAGE_KEY, profile);
  } catch {
    // Private mode / quota — preference just won't persist.
  }
}