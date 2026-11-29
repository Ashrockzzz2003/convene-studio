# Convene agent — Cursor model selection

The agent calls **Cursor Cloud Agents** (`POST /v1/agents`). Only model IDs returned by **`GET https://api.cursor.com/v1/models`** for your **`CURSOR_API_KEY`** are valid (not IDE BYOK / Gemini keys).

## Current default

| Setting | Value |
|--------|--------|
| Model ID | `composer-2.5` |
| Params | `fast=true` (set `CURSOR_AGENT_MODEL_FAST=false` for slower, often sharper replies) |

Composer is tuned for **tool/MCP** use (Convene desk). Other models may work but should be tested on a transport ticket import thread.

## Configure without code changes

In `.env.local` (or the agent process env):

```bash
# Model id from GET /v1/models
CURSOR_AGENT_MODEL=gemini-4-hydrogen

# Optional overrides (family-specific defaults apply if unset)
CURSOR_AGENT_MODEL_FAST=false
CURSOR_AGENT_MODEL_CONTEXT=1m
CURSOR_AGENT_MODEL_REASONING=high   # or effort for some Claude ids

# Full control (replaces family defaults)
# CURSOR_AGENT_MODEL_PARAMS='[{"id":"context","value":"1m"},{"id":"reasoning_effort","value":"high"}]'
```

Restart the agent on port **8787**. `GET /healthz` includes `agent_model` with the resolved id/params.

## Studio UI (Quick vs Complex)

Above the composer, **Quick** / **Complex** picks a profile for **new** chats only (persisted in `localStorage`). Mid-thread the toggle locks — start **New chat** to switch.

| Profile | Model (server default) |
|---------|------------------------|
| **Quick** (`fast`) | `composer-2.5` + `fast=true` |
| **Complex** (`thorough`) | `gemini-4-hydrogen` + `context=1m`, `reasoning_effort=high` |

The first turn sends `model_profile` in `POST /agent/turn`. `GET /agent/config` lists profiles and env default. Server env (`CURSOR_AGENT_MODEL*`) still applies when the client omits a profile.

## List what your key can use

```bash
curl -sS -u "$CURSOR_API_KEY:" https://api.cursor.com/v1/models | jq '.items[].id'
```

Re-run after team **Models** baseline changes in Cursor settings.

## Suggested profiles (this repo’s Convene agent)

| Goal | Model ID | Notes |
|------|-----------|--------|
| **Default desk agent** | `composer-2.5` | Best fit for MCP + approvals; try `CURSOR_AGENT_MODEL_FAST=false` for 50-ticket merges |
| **Cursor auto-routing** | `default` | Lets Cursor pick per run; less predictable for regression tests |
| **Vision-heavy tickets (Gemini via Cursor)** | `gemini-4-hydrogen` or `gemini-4-neon` | Use `context=1m`, `reasoning_effort=high`; good for many PNG/PDF slices — verify tool calling |
| **Cheaper / faster Gemini** | `gemini-3.8-flash` | Only `reasoning_effort`; lighter scans, weaker on big merges |
| **Strong reasoning + tools** | `claude-sonnet-5-5` | `context=1m`, `reasoning_effort=high` |
| **Maximum care (cost/latency)** | `claude-opus-5-5` | `effort=high` or `max`, `fast=false` |
| **GPT stack on Cursor** | `gpt-5.6-sol` | `reasoning=high`, `context=1m` |

Gemini ids on the API (`gemini-4-neon`, `gemini-3.1-pro`, etc.) are **Cursor-routed**, not your Google AI Studio key.

## Testing a switch

1. Set `CURSOR_AGENT_MODEL` + restart agent.
2. New agent thread (old threads keep the model from first create).
3. Run a **small** ticket batch (4 files), then the full 50.
4. Watch for `400 invalid_argument` / “Cannot use this model” → id not enabled for your team API catalog.
5. Compare: filename inventory, registration checks, hallucinated emails.

## Limitations

- Model is fixed when the **Cursor agent** is first created for a chat (`bc-…` chain). Changing env affects **new** chats only.
- `prompt.images` still max **5 per run** on the API; Convene batches 4 per slice regardless of model.
- Privacy/storage team modes can block **cloud** agents entirely (`403 feature_unavailable`) — that’s account policy, not model id.