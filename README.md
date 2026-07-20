# Convene Studio (Web)

Mobile-only Convene conference-ops client. Mirrors the iOS app feature-for-feature against in-memory mocks, ready to swap for [convene-platform](https://github.com/IAmRiteshKoushik/convene-platform) later.

**Stack:** TanStack Start / Router / Query / Form · Vite · React 19 · [Astryx](https://astryx.atmeta.com/)

## Run

```bash
bun install
bun run dev
```

Open http://localhost:3000 and use a narrow viewport (≤430px) or a phone.

### Mock auth

| Email | Password | Result |
|-------|----------|--------|
| any valid email | any | Signed in |
| `firsttime@example.com` | any | OTP challenge → code `123456` |

Forgot password: enter email → code `123456` → set a new password (≥8 chars).

## Scripts

| Command | Description |
|---------|-------------|
| `bun run dev` | Dev server on port 3000 |
| `bun run build` | Production build |
| `bun run preview` | Preview production build |
| `bun run test` | Vitest |
| `bun run astryx` | Astryx CLI (`component`, `docs`, `search`, …) |

## Layout

```text
src/
  routes/           # TanStack file routes (auth + authenticated tabs)
  components/       # shell, sheets, shared UI
  features/         # thin feature composers (hub, transport, stay, …)
  lib/
    models/         # re-exports domain types
    services/       # mock services (iOS protocol surface)
    query/          # queryKeys + hooks
    theme/          # Convene Astryx tokens
    session.ts      # currentUser store
```

## Tabs

Hub · Transport · Stay · Finance · PR

Deep links work for venue/event/transport/stay/finance/poster detail, status timelines, and notify compose.

## Out of scope (v1)

Live API, push, WebSockets, payments, file upload, embedded maps, RBAC.
