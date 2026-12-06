# Convene Studio

The desks for a conference that is already moving.

Halls open. A cab grows a second leg. A room is held until payment. A poster waits on review. The registration desk stamps who walked in, who took a kit, and who volunteered as a mentee. **Studio** is the staff app for that floor. The API is the authority. This repo is the room you stand in.

| | |
| --- | --- |
| Dev UI | [convene-three.vercel.app](https://convene-three.vercel.app) |
| Prod UI | [convene-prod.vercel.app](https://convene-prod.vercel.app) |
| API | [convene-platform](https://github.com/IAmRiteshKoushik/convene-platform) |

## The floor

Names, emails, phone numbers, and amounts are covered.

### Hub

![Hub venue list](docs/screenshots/hub-venues.png)

![A venue, with its event and the desks it opens](docs/screenshots/hub-venue.png)

![Schedule an event at a venue](docs/screenshots/hub-new-event.png)

### Stay

![Stay rooms, grouped by pool](docs/screenshots/stay-rooms.png)

![Choose a guest who does not already have a room](docs/screenshots/stay-choose-guest.png)

### Finance

![Spends waiting, partly dispatched, and dispatched](docs/screenshots/finance.png)

### Design

![A poster in review](docs/screenshots/design.png)

### Registrations

![Roster, revenue, and the way into check-in](docs/screenshots/registrations.png)

![Check-in queue](docs/screenshots/check-in.png)

![People already on site, with undo](docs/screenshots/check-in-on-site.png)

### People

![Staff directory](docs/screenshots/people.png)

![Create a person and grant desks](docs/screenshots/people-new.png)

### AI mode

![Ask Convene](docs/screenshots/ai-chat.png)

![The prompt sits on the Hub](docs/screenshots/hub-ask.png)

![Hub in dark mode, with AI mode open](docs/screenshots/hub-dark.png)

![AI actions, the audit of writes that already ran](docs/screenshots/ai-actions.png)

![A venue create waits for approval](docs/screenshots/ai-approve-venue.png)

### Phone

![Hub on a phone, with the desk bar](docs/screenshots/hub-phone.png)

![Theme and sign out](docs/screenshots/hub-phone-account.png)

## Desks

What you see depends on your org and role. The sidebar is a mirror of the ACL. The API still answers 403 when the mirror drifts.

| Desk | Route | What you do there |
| --- | --- | --- |
| **Work** | `/staff/work` | Member queue. Admins land on a desk instead. |
| **Hub** | `/hub` | Venues. Hall events, gate, live status. |
| **Transport** | `/transport` | Requests, passengers, pickup and drop as separate legs. |
| **Stay** | `/stay` | Pools, rooms, allotments, partner holds. |
| **Finance** | `/finance` | Spends and bills, shared approval, dispatch. |
| **Design** | `/pr` | Posters and versioned files. |
| **Registrations** | `/users` | Cached ACM roster: affiliation, papers, groups, revenue, mentees, present, kit. |

Registrations has three surfaces. The roster is the list. **Check-in** stamps present and kit, and can undo either one. **Mentees** is the volunteer form (WhatsApp, place, role, goal). On the roster those details stay behind **Mentee info**. Sync is an admin action. It refreshes ACM into Convene and does not put present or kit back.

Guests sign in and see their own transport and stay. They do not get a desk.

## How the pieces sit

```mermaid
flowchart LR
  studio[Studio]
  agent[Agent]
  api[Go API]
  studio -->|"/api same origin"| api
  studio -->|"/agent"| agent
  agent --> api
  api --> pg[(Postgres)]
  api --> acm[(ACM Compute)]
```

Studio never calls ACM. Sync does, on the API. Present, kit, and who stamped them live on the Convene snapshot.

| Piece | Where | Notes |
| --- | --- | --- |
| UI | this repo | Vite, React 19, TanStack Router and Query, Tailwind, Zod |
| Access mirror | `src/lib/access.ts` | Same grants as `config/acl/roles.yaml` in the API |
| API | `convene-platform` | Go, Chi, Postgres. Public routes under `/api/v1` |
| Session | `convene_session` | First-party cookie. Vite and Vercel proxy `/api` so the browser stays on the Studio origin |
| Agent | `agent/server.mjs` | Local process on `:8787`. Writes wait for a person to approve them |
| AI mode | email allowlist | `AGENT_EMAILS` in `src/lib/access.ts` and `agent/server.mjs`. Keep both lists the same |

Permissions that matter on registrations: `registration.read` sees the roster and mentees, `registration.detail` sees papers, stay, and revenue, `registration.sync` pulls ACM, `registration.desk` marks present and kit. Members have read and desk. Admins have the rest.

## Run Studio

[Bun](https://bun.sh/) and Node are enough for the UI. The API can be the hosted dev service or a local `convene-platform`.

```bash
git clone https://github.com/Ashrockzzz2003/convene-studio.git
cd convene-studio
bun install
bun run dev
```

Open [http://localhost:5173](http://localhost:5173). Vite proxies `/api` to the dev Cloud Run API unless you say otherwise. The session cookie stays on localhost.

Point at a local API instead:

```bash
# .env.local  (gitignored)
CONVENE_API_ORIGIN=http://localhost:8080
```

Restart `bun run dev` after changing that file.

| Command | Does |
| --- | --- |
| `bun run dev` | Studio on `:5173`, agent on `:8787` |
| `bun run build` | Typecheck and production build into `dist/` |
| `bun run test` | Vitest |
| `bun run typecheck` | `tsc -b` |
| `bun run lint` | oxlint |

`VITE_USE_MOCK_API=true` skips the network and serves fixture data. Leave it unset when you want the real API.

AI chat needs `CURSOR_API_KEY` in the environment or `.env.local`. Without it, the desks still run.

## Run the API beside it

Clone [convene-platform](https://github.com/IAmRiteshKoushik/convene-platform), then from that repo:

```bash
mise install
just podup
just migup
just api dev
```

Health checks, demo seed, schema changes, and Cloud Run deploys are in that repo’s README and `deployment/README.md`. Local API listens on `:8080`. Set `CONVENE_API_ORIGIN` to that origin and restart Studio.

Ship the API only after you mean to:

```bash
just migup-dev && just api-deploy-dev
just migup-prod && just api-deploy-prod
```

## Ship the UI

Vercel, from this repo. Two projects, same source.

```bash
bunx vercel deploy --prod --yes --project convene        # dev UI
bunx vercel deploy --prod --yes --project convene-prod   # prod UI
```

Dev UI talks to the dev API. Prod UI talks to the prod API. The proxy target is `CONVENE_API_ORIGIN` on each Vercel project, not a URL baked into the client.

Deploy the API before a UI that depends on a new field. A Studio build cannot grant a permission the API does not have yet.
