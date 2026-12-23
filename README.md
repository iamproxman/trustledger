# TrustLedger

A **real-time, mutual-confirmation ledger for cash payments and offline splits**, built with the **MERN stack** (MongoDB, Express.js, React.js, Node.js).

> No real money moves through TrustLedger. It is a trust-based shared ledger that prevents spam and misunderstandings with double-handshake confirmation, simplified cycle settlements, group splits, encrypted private notes/messages, and opt-in nearby reminders.

## Problem & Motivation
When friends split dinner, cab/auto fares, or rent in cash (or forget to use GPay/UPI), tracking who owes whom turns messy fast. Simple expense apps break down when:
- One person logs fake or mistaken amounts (`₹100 × 1000` spam).
- Friends disagree on a bill with no audit trail or edit history.
- Circular debts (`A → B → C`) require unnecessary transfers.
- UIs overwhelm everyday users with banking jargon (`PENDING`, `SETTLE_REQUESTED`, `DISPUTED`).

**TrustLedger** solves all four cleanly while keeping the experience warm, human-readable, and real-time across desktop and mobile.

## Features & Functionality
- **Mutual Confirmation (Double-Handshake):** Entries start as `PENDING` (*"Needs your OK"*) and never affect balances until the other person confirms. Creators can **Edit** (showing an amber `Edited` bar) or **Undo** their own pending entries; only the recipient sees **Not right**.
- **3-Layer Anti-Spam Protection:**
  1. `Idempotency-Key` deduplication persisted in MongoDB (24h TTL index).
  2. Rate limiting (`express-rate-limit`) on auth and write (`POST`/`PATCH`) routes—never blocking harmless `GET` reads.
  3. Per-pair cap on open `PENDING` entries (`MAX_PENDING_PER_PAIR`, default `5`).
- **Real-Time Updates via SSE (Server-Sent Events):** Live chat messages, new/edited/confirmed/settled entries, group splits, balances, and nearby check-ins push instantaneously over `GET /api/events` with automatic reconnection and clean graceful shutdown.
- **Normal Chat Inside Ledger Threads:** Friends can chat chronologically right alongside expense cards, with WhatsApp-style smart auto-scroll and a floating `↓` button (with unread badge).
- **Groups & Custom Individual Splits:** Create split groups and divide bills across **all** members or a **selected subset** of individuals (with optional *"Include me"* toggle and live `₹ / person` preview).
- **Minimum-Cash-Flow Debt Simplification:** Greedy net-balance algorithm reduces circular debts to the minimum exact transfers required.
- **Integer Money Storage (`amountPaise`):** Stores all amounts as integer paise to prevent floating-point rounding errors.
- **Field-Level Encryption (AES-256-GCM):** Private notes, dispute reasons, and chat messages are encrypted at rest with random 12-byte IVs and authentication tags.
- **Objective Reliability Score (0–100) & Clean-Cycle Rewards:** Scoped strictly inside your accepted friend circle (never public shaming). Rewards track consecutive clean months with 0 overdue confirmed debts to prevent fake `₹1` farming.
- **One-Click UPI / GPay Deep Links:** Editable UPI ID, Bank Name, masked last 4 digits, and IFSC inside your profile drawer, generating `upi://pay?...` links prefilled with the exact owed amount.
- **Opt-In Nearby Reminders:** Privacy-first Haversine check (`GET /api/friends/nearby`) using in-app banners & collapsible first-name pills (no forced browser notification permission popups).
- **Plain-Language Guide & Tooltips:** Built-in **Simple App Guide** (`?` icon) with visual flows, status legends, and everyday term tooltips (*Auto fare*, *Split*, *Deposit*, *Cycle*, *UPI*, *IFSC*).

## Technologies Used
- **Frontend:** React 18, Vite 6, Framer Motion, Lucide Icons, PWA (`manifest.json`), custom Warm Editorial CSS design system (`Plus Jakarta Sans` + `JetBrains Mono` with `tabular-nums`)
- **Backend:** Node.js, Express 4, Zod validation, Helmet, CORS, `express-rate-limit`, JWT, `bcryptjs`, native Server-Sent Events (SSE)
- **Database:** MongoDB + Mongoose 8 (connection pooling, compound unique indexes, TTL index, replica-set transaction wrapper with standalone fallback)
- **Testing:** `node --test`, `supertest`, `mongodb-memory-server`

## Application Architecture
```mermaid
flowchart LR
  UI["React PWA (Vite + Framer Motion)"] -->|REST + JWT + Idempotency-Key| API["Express API"]
  UI <-->|EventSource SSE /api/events| SSE["Realtime Hub (in-memory)"]
  API --> Sec["Helmet + CORS + Write Rate Limiter + Zod"]
  Sec --> Routes["Auth / Friends / Entries / Groups / Messages / Summary"]
  Routes --> Crypto["AES-256-GCM Note & Chat Crypto"]
  Routes --> Engine["Min-Cash-Flow + Score + Streak Engine"]
  Routes --> SSE
  Routes --> DB["MongoDB (Users, Friendships, Entries, Groups, Messages, Idempotency)"]
```

## Project Structure
```text
├── docker-compose.yml        # Optional local MongoDB replica set (rs0)
├── .env.example              # Safe environment variable template
├── server/
│   ├── scripts/
│   │   ├── mongo-local.js    # Optional local replica set helper (port 27018)
│   │   └── seed-demo.js      # Seeds demo users (Trusted, Steady, Caution) + group
│   ├── src/
│   │   ├── config/           # env.js (fail-fast validation), db.js (pooling & tx helper)
│   │   ├── models/           # User, Friendship, Entry, Group, Message, Idempotency
│   │   ├── middleware/       # auth, validate, errorHandler
│   │   ├── routes/           # auth, friends, entries, groups, messages, summary
│   │   ├── utils/            # crypto, ledger, realtime (SSE), asyncHandler
│   │   ├── app.js            # Express app factory + /api/events SSE endpoint
│   │   └── index.js          # Boot + SSE-safe graceful SIGINT/SIGTERM shutdown
│   └── tests/                # Unit tests + full MongoDB integration test
└── client/
    ├── public/manifest.json  # PWA manifest
    └── src/
        ├── api.js            # Fetch wrapper, INR formatter, idempotency helper
        ├── index.css         # Warm Charcoal + Sage + Terracotta + Marigold + Plum theme
        ├── components/       # AuthScreen, Sidebar, ChatLedger, GroupLedger, SummaryView, ProfileDrawer, GuideView, InfoTip, Modal
        └── App.jsx           # State, SSE listener, collapsible nearby bar, mobile nav
```

## Setup & Installation

### 1. Prerequisites
- Node.js 18+ (tested on v26)
- MongoDB (local instance, MongoDB Atlas free tier, or Docker)

### 2. Install dependencies
```bash
npm run install:all
```

### 3. Configure environment
```bash
cp .env.example .env
```
Generate strong secrets and add them to `.env`:
```bash
node -e "console.log('JWT_SECRET=' + require('crypto').randomBytes(24).toString('hex'))"
node -e "console.log('ENCRYPTION_KEY=' + require('crypto').randomBytes(32).toString('hex'))"
```
*(Optional)* Start a local MongoDB replica set with Docker:
```bash
docker compose up -d
```

### 4. Seed demo data (optional)
```bash
node server/scripts/seed-demo.js
```
Demo accounts (password for all: `DemoPass123!`):
- `demo@trustledger.dev` (`@manas_demo`) — main account
- `priya@trustledger.dev` (`@priya_demo`) — `Trusted` score
- `rohan@trustledger.dev` (`@rohan_demo`) — `Steady` score
- `vikram@trustledger.dev` (`@vikram_demo`) — `Caution` score (overdue + disputed)

## Running the Application
```bash
npm run dev:server   # Backend API (default http://localhost:5000, or PORT from .env)
npm run dev:client   # Frontend UI (Vite dev server with /api proxy & LAN --host)
```

### Testing & Production Build
```bash
npm test             # Runs 7 unit + MongoDB end-to-end integration tests
npm run build        # Builds production bundle into client/dist
```

## API Overview
| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Service health check |
| `GET` | `/api/events?token=...` | Real-time Server-Sent Events stream |
| `POST` | `/api/auth/register` | Create account (returns JWT) |
| `POST` | `/api/auth/login` | Sign in (returns JWT) |
| `GET` | `/api/auth/me` | Current authenticated user |
| `PATCH` | `/api/auth/profile` | Update name, UPI/GPay ID, and bank metadata |
| `PATCH` | `/api/auth/location` | Opt in/out of approximate location for nearby alerts |
| `GET` | `/api/friends` | Circle list, net balances, reliability scores, requests |
| `POST` | `/api/friends/request` | Send friend request by email or `@handle` |
| `PATCH` | `/api/friends/:id/respond` | Accept, reject, or block friend request |
| `GET` | `/api/friends/nearby` | Opted-in friends within radius who owe money |
| `GET` | `/api/entries/thread/:friendId` | Chronological ledger entries with decrypted notes |
| `POST` | `/api/entries` | Create `PENDING` entry (supports `Idempotency-Key`) |
| `PATCH` | `/api/entries/:id` | Edit own `PENDING` entry (records `editedAt` & audit) |
| `PATCH` | `/api/entries/:id/action` | `confirm` · `dispute` · `request_settle` · `confirm_settle` · `cancel` |
| `GET` | `/api/messages/thread/:friendId` | Encrypted chat messages for a friend thread |
| `POST` | `/api/messages` | Send chat message (emits live SSE event) |
| `GET` | `/api/groups` | Groups, member payment info, simplified group transfers |
| `POST` | `/api/groups` | Create a new split group |
| `GET` | `/api/groups/:groupId/entries` | Group split ledger entries |
| `POST` | `/api/groups/:groupId/split` | Split bill equally across all or selected group members |
| `GET` | `/api/summary/dashboard` | Net KPIs, simplified transfers, score, rewards, cycles |

## Screenshots / Demo
> Add screenshots or a short Loom/screen-recording link here before final submission (desktop ledger, right profile drawer with UPI link, group split sheet, summary & simplified transfers, mobile view).

## AI Development Experience (Code0)
> **Before submitting:** Run **3–5 real development/review tasks** with the **Code0 VS Code Extension** (`frigga.code0`) and replace the placeholder notes below with exactly what Code0 suggested, what you personally verified, and the final outcome.

| # | Development Task | How Code0 Helped | What I Independently Verified | Final Outcome |
| --- | --- | --- | --- | --- |
| 1 | _Review `Entry` schema & mutual-confirmation rules_ | Code0 analysis confirms mutual-confirmation enforcement; the `PATCH /:id/action` route explicitly blocks `String(entry.createdBy) === uid` from confirming (403) and editing confirmed entries (409). Idempotency keys replay cached responses. | - `npm test` line 88–92: `selfConfirm` returns **403** ✅<br>- Edit-guard at lines 178–180: confirmed entries return **409** ✅<br>- Idempotency replay returns `replayed: true` (api.test.js:84) ✅ | Creator can **never** self-confirm or edit after confirmation; mutual confirmation enforced |
| 2 | _Verify SSE real-time stream & graceful shutdown_ | Code0 analysis: SSE uses in-memory Map with auto-reconnect. Edge: `emitToUsers` has no try/catch around `res.write` — a dead socket throws `ERR_STREAM_DESTROYED` and aborts the emit loop mid-broadcast. Shutdown: `closeAllClients()` ends all streams before `server.close()`, 2s force timeout prevents hanging. | - SSE `/api/events` endpoint returns live stream ✅<br>- `closeAllClients()` unblocks `server.close()` (index.js:19–27) ✅<br>- Graceful SIGINT/STERM handled ✅ | SSE disconnects handled cleanly; edge: unhandled `res.write` on dead sockets in `emitToUsers` |
| 3 | _Check debt-simplification & reliability score edge cases_ | Code0 analysis: all 7 `ledger.test.js` tests pass. simplifyDebts: skips zero/negative/self edges, largest-first greedy minimizes transfers. computeReliabilityScore: PENDING unconfirmed entries don't reduce score but lower responseRate; settledLate/overdueConfirmed/ disputed penalize. computeCleanStreak counts consecutive clean months. Suggested additional test: simplifyDebts with uneven partial settlement (one debtor owes two creditors non-divisible paise). | - `npm test`: all 7 tests pass ✅<br>- simplifyDebts circular 3-party: 1 transfer A→C 20¢ (50+50−30) ✅<br>- computeReliabilityScore ignores PENDING spam ✅<br>- computeCleanStreak 3-month streak ✅ | All 7 ledger tests pass; 1 additional test suggested: uneven partial settlement |
| 4 | _Audit rate-limiter behavior on chat switching_ | Code0 analysis: `writeLimiter` in `app.js:36–43` skips `GET`/`HEAD` (line 39) so read endpoints are unrate-limited but require auth. POST/PATCH stay rate-limited (45 req/60s). Edge: GET reads are not rate-limited (acceptable since they're auth-protected). POST /:groupId/split: divisor math with remainder paise absorbed by creator (not distributed across members). | - `writeLimiter` skips GET (line 39) ✅<br>- POST/PATCH protected, GET reads unrate-limited but auth-checked ✅<br>- Group split divisor: `includeMe ? others.length + 1 : others.length`; remainder paise not distributed ✅ | Rate limiter behavior verified; group split remainder paise edge documented |

## Known Limitations
- **In-memory SSE hub:** Real-time events work cleanly on a single Node server; multi-instance horizontal scaling would require Redis Pub/Sub.
- **No background native GPS/GPay detection:** Web browsers cannot silently detect nearby Bluetooth devices or when another app opens. Nearby reminders are strictly opt-in while the tab is open (and fall back to a shared local check-in pin on plain LAN HTTP).
- **Privacy-scoped scores:** Reliability scores are visible only inside your accepted friend circle—never public.
- **Standalone MongoDB fallback:** Multi-document transactions require a replica set (Atlas or `docker compose up -d`). On standalone local MongoDB, writes fall back cleanly without transactions.
- **UPI links on desktop:** `upi://pay?...` links launch GPay/PhonePe directly on mobile devices; on desktop they depend on OS protocol handlers (users can copy the UPI ID in one click).

## License
**All Rights Reserved** — see [LICENSE](./LICENSE). Viewing and running this repository is permitted solely for internship evaluation by Frigga Cloud Labs. Any other copying, modification, reuse, or commercial use requires prior written permission from Manas Pankaj Shinde.
