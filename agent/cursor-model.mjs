/** Cloud Agents `model` payload. IDs must match GET https://api.cursor.com/v1/models for your API key. */

const DEFAULT_MODEL_ID = "composer-2.5";

/** @type {Record<'fast' | 'thorough', { id: string, label: string, hint: string, modelId: string, params: { id: string, value: string }[] }>} */
export const AGENT_MODEL_PROFILES = {
  fast: {
    id: "fast",
    label: "Quick",
    hint: "Everyday desk questions",
    modelId: "composer-2.5",
    params: [{ id: "fast", value: "true" }],
  },
  thorough: {
    id: "thorough",
    label: "Complex",
    hint: "Tickets, imports & reviews",
    modelId: "gemini-4-hydrogen",
    params: [
      { id: "context", value: "1m" },
      { id: "reasoning_effort", value: "high" },
    ],
  },
};

/** @param {unknown} value */
export function parseModelProfile(value) {
  if (value === "fast" || value === "thorough") return value;
  return defaultModelProfile();
}

export function defaultModelProfile() {
  return envFlag("CURSOR_AGENT_MODEL_FAST") === "false" ? "thorough" : "fast";
}

export function listModelProfilesForClient() {
  return Object.values(AGENT_MODEL_PROFILES).map(({ id, label, hint }) => ({ id, label, hint }));
}

/**
 * @param {'fast' | 'thorough' | undefined} profile
 * @returns {{ id: string, params?: { id: string, value: string }[] }}
 */
export function agentModelForProfile(profile) {
  const key = profile === "fast" || profile === "thorough" ? profile : defaultModelProfile();
  const row = AGENT_MODEL_PROFILES[key];
  return row.params.length ? { id: row.modelId, params: row.params } : { id: row.modelId };
}

/** @param {'fast' | 'thorough' | undefined} [profile] */
export function agentModelForCreate(profile) {
  if (profile === "fast" || profile === "thorough") {
    return agentModelForProfile(profile);
  }
  const selection = agentModelSelection();
  return selection.params?.length ? selection : { id: selection.id };
}

/** @returns {{ id: string, params?: { id: string, value: string }[] }} */
export function agentModelSelection() {
  const id = (process.env.CURSOR_AGENT_MODEL || DEFAULT_MODEL_ID).trim();
  const raw = process.env.CURSOR_AGENT_MODEL_PARAMS?.trim();
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return { id, params: parsed };
      }
    } catch {
      console.warn("CURSOR_AGENT_MODEL_PARAMS is not valid JSON; using defaults for model family.");
    }
  }
  const params = defaultParamsFor(id);
  return params.length ? { id, params } : { id };
}

function envFlag(name) {
  return process.env[name]?.trim().toLowerCase();
}

function defaultParamsFor(id) {
  const fastOff = envFlag("CURSOR_AGENT_MODEL_FAST") === "false";

  if (id.startsWith("composer-")) {
    return [{ id: "fast", value: fastOff ? "false" : "true" }];
  }

  const context = process.env.CURSOR_AGENT_MODEL_CONTEXT?.trim() || "1m";
  const reasoning =
    process.env.CURSOR_AGENT_MODEL_REASONING?.trim() ||
    process.env.CURSOR_AGENT_MODEL_EFFORT?.trim() ||
    "high";

  if (id.startsWith("gemini-")) {
    const params = [];
    if (id.startsWith("gemini-4") || id.startsWith("gemini-2.5")) {
      params.push({ id: "context", value: context });
    }
    params.push({ id: "reasoning_effort", value: reasoning });
    return params;
  }

  if (id.startsWith("claude-sonnet-5-5") || id.startsWith("claude-sonnet-4")) {
    return [
      { id: "context", value: context },
      { id: id.startsWith("claude-sonnet-5-5") ? "reasoning_effort" : "effort", value: reasoning },
    ];
  }

  if (id.startsWith("claude-opus-") || id.startsWith("claude-fable-")) {
    const params = [
      { id: "context", value: context },
      { id: "effort", value: reasoning },
    ];
    if (id.startsWith("claude-opus-")) {
      params.push({ id: "fast", value: fastOff ? "false" : "true" });
    }
    if (envFlag("CURSOR_AGENT_MODEL_THINKING") === "true" && id.includes("fable")) {
      params.unshift({ id: "thinking", value: "true" });
    }
    return params;
  }

  if (id.startsWith("gpt-5")) {
    return [
      { id: "context", value: context === "1m" ? "1m" : "272k" },
      { id: "reasoning", value: reasoning === "xhigh" ? "xhigh" : reasoning },
      { id: "fast", value: fastOff ? "false" : "true" },
    ];
  }

  if (id.startsWith("grok-")) {
    const effort = [{ id: id.startsWith("grok-4.7") ? "reasoning_effort" : "effort", value: reasoning }];
    if (id.startsWith("grok-4.7") || id.startsWith("grok-4.6")) {
      effort.push({ id: "fast", value: fastOff ? "false" : "true" });
    }
    return effort;
  }

  return [];
}

export function configuredModelLabel() {
  const { id, params } = agentModelSelection();
  if (!params?.length) return id;
  const bits = params.map((item) => `${item.id}=${item.value}`).join(",");
  return `${id} (${bits})`;
}