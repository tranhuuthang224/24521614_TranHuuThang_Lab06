# Lab 06: Media Social Architecture, AI Agents for Web Dev & 2026 Career Readiness

- **Course:** Web Development — University of Information Technology (UIT - VNUHCM)
- **Instructor:** MSc. Tran Vinh Khiem (Smart Software System Team - S3T)
- **Student:** Trần Hữu Thắng (MSSV: 24521614)

## Monorepo Architecture

```text
24521614_TranHuuThang_Lab06/
├── .github/workflows/ci.yml       # Automated CI gates (typecheck, lint, Vitest, Playwright E2E)
├── AGENTS.md                      # Linux Foundation AAIF root agent governance rules
├── AI_FAILURE_AUDIT.md            # 4-part post-mortem audit log (15% evaluation weight)
├── render.yaml                    # One-click Render Web Service production deploy blueprint
├── apps/
│   ├── web/                       # React 19 createRoot, TS Strict, Zod v4, Sentry RUM, Man Dan FC & Evidence Hub
│   └── api/                       # Express 5, Mongoose 8, R2/S3 & Cloudinary Presigner, Multer v2.5 magic-byte guard
├── packages/
│   └── mcp-audit-server/          # Custom MCP Server v2 (@modelcontextprotocol/server), 3-Tool QA Agent + Playwright
├── tests/
│   └── e2e/                       # Playwright automated interaction, streak-edge & WCAG 2.2 AA accessibility suites
└── docs/
    └── LIVE_DEFENSE_PREP.md       # 2026 AI-Assisted Technical Interview & Defense notes
```

## Git Branch Guide (Exercises 0–3 & Homeworks 1–3)

Every branch compiles with TypeScript strict mode (`0` errors), passes ESLint, passes Vitest, and builds cleanly:

- `ex1` — **Sprint 1 (Ex 0.1 & Ex 0.2):** `#JusticeForHimassTanVuu` Social Evidence Feed — React 19 `createRoot`, TS Strict + Zod v4, Firebase v10+ Modular SDK auth hygiene (single-mount `onAuthStateChanged`, accessible native `<dialog>`), native browser `FormData`, `<StoriesStrip />`, `<EvidenceUploadForm />`, `<PostStream />`, and Pusher delta sync (`useSocialFeed` / `usePusherDelta`) with `_id` deduplication and teardown cleanup.
- `ex2` — **Sprint 2 (Ex 1.1 & Ex 1.2):** Signed Direct Media Upload Pipeline — replaces legacy GridFS with Cloudflare R2 / AWS S3 short-lived Presigned PUT URLs (`expiresIn <= 300s`), Express 5 native async error handling, Mongoose 8 `Post` schema with `{ createdAt: -1 }` index, Multer `>= 2.3.0` (`2.5.0`) + binary magic-byte verification (`GHSA-qvfw-j98x-7q72`), Firebase Admin Bearer Token `401` guard, and reactive `<MediaUpload />` component with animated progress bar and zero client-bundle secrets.
- `ex3` — **Sprint 3 (Ex 2.1, 2.2, 3.1 & 3.2):** Custom TypeScript MCP Server v2 (`@modelcontextprotocol/server` + `zod` v4) exposing `check_env_leaks` and `audit_wcag_buttons` with `structuredContent` and `isError: true`, Stdio (`stderr`-only logs) + Streamable HTTP (`127.0.0.1` + `Origin` `403` guard), bounded `ToolLoopAgent` (`stopWhen: isStepCount(15)` + HITL `toolApproval`), root & sub-package `AGENTS.md`, GitHub Actions CI gates, Playwright E2E accessibility verification, `AI_FAILURE_AUDIT.md`, and Live Defense prep.
- `hw1` — **Homework 1:** Full-Stack `#JusticeForHimassTanVuu` Media Social Platform — adds Cloudinary 1-hour ephemeral signed direct upload (`POST /api/v2/media/sign-cloudinary`, `ttl: 3600`), interactive Incident Stories Carousel, dynamic optimistic updates with `clientRequestId` deduplication & failure rollback, and atomic `$inc` engagement persistence (`PATCH /api/v2/posts/:id/engage`).
- `hw2` — **Homework 2:** 3-Tool Custom Web-Dev MCP Server & QA Agent — exposes `scan_env_secrets` (`readOnlyHint: true`), `audit_wcag_route` (`readOnlyHint: true`, live headless Playwright Chromium DOM + ARIA tree inspection), and `propose_a11y_patch` (`readOnlyHint: false`, unified diff generator gated behind `toolApproval: { propose_a11y_patch: 'user-approval' }` inside bounded `devQaAgent`).
- `hw3` — **Homework 3:** Man Dan FC Crisis & Losing-Streak Tracker, Sentry RUM & Production Delivery — real-time consecutive losing-streak counter (with full streak-edge regression tests), 2nd-from-bottom (`#19 / 20`) relegation standings delta table, post-match fan reaction stories, `@sentry/react` (`browserTracingIntegration()` + Core Web Vitals `LCP`, `INP`, `CLS`), single-port Express 5 SPA serving, and `render.yaml` deployment blueprint.
- `bonus1` — **Bonus HW 1 (Advanced A1):** React 19 `useOptimistic` + `clientRequestId` double-submit idempotency + IndexedDB Offline Queue (`Pending Sync` badge + auto-flush on `window` `'online'`).
- `bonus2` — **Bonus HW 2 (Advanced A2):** Dual-Database Polyglot Bridge — PostgreSQL Prisma ORM schema & SQL immutability trigger (`users`, `roles`, `user_roles`, append-only `moderation_audit_log` with composite `(target_id, action_timestamp)` index), MongoDB 8 Change Streams bridge, and atomic sliding-window `INCR`/`EXPIRE` rate limiter (`HTTP 429`).
- `bonus3` — **Bonus HW 3 (Advanced A3):** Stateless Streamable HTTP MCP PR Reviewer (`POST /mcp`, `Origin 403` defense, `MCP-Protocol-Version: 2026-07-28`), Gemini Interactions API `snake_case` tool declarations, automated Markdown PR review table requiring human sign-off, and zero-trust read-only `.github/workflows/mcp-pr-reviewer.yml`.
- `bonus4` — **Bonus HW 4 (Advanced A4):** Enterprise Security Headers (strict CSP, HSTS preload, `nosniff`, `Permissions-Policy`), expanded binary magic-byte sniffing (ELF/PE/SVG spoofing rejection), and AI Token-Streaming INP batching (`requestAnimationFrame` + React 19 `startTransition`).
- `main` — Unified complete Lab 06 submission (`ex1`–`ex3` + `hw1`–`hw3` + `bonus1`–`bonus4`).

## Quick Start (Local Development)

```bash
npm install
cp .env.example .env
npm run dev:api
npm run dev:web
```

Open `http://127.0.0.1:5173`.

## Verification Gates

```bash
npm run typecheck
npm run lint
npm run test
npm run build
npm run test:e2e
```

## Production Deployment (Render — Live URL for Homework 3)

1. Push this repo to GitHub and create a new **Blueprint** or **Web Service** on Render using [`render.yaml`](./render.yaml).
2. Configure secrets in Render Environment Variables (`MONGODB_URI`, `VITE_SENTRY_DSN`, `CLOUDINARY_*` or `R2_*`, `FIREBASE_*`, `PUSHER_*`) — never commit `.env`.
3. Render runs `npm ci && npm run build` and starts Express 5 via `npm start`, serving both `/api/v2/*` and the compiled React 19 SPA (`apps/web/dist`) on one port with health check at `/api/v2/health`.
