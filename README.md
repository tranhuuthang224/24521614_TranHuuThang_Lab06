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
├── apps/
│   ├── web/                       # React 19 createRoot, TS Strict, Zod v4, WCAG 2.2 AA, Delta Feed
│   └── api/                       # Express 5, Mongoose 8, S3/R2 Presigner, Multer v2.5 magic-byte guard
├── packages/
│   └── mcp-audit-server/          # Custom MCP Server v2 (@modelcontextprotocol/server), Bounded ToolLoopAgent
├── tests/
│   └── e2e/                       # Playwright automated interaction & accessibility suites
└── docs/
    └── LIVE_DEFENSE_PREP.md       # 2026 AI-Assisted Technical Interview & Defense notes
```

## Git Branch Guide (Exercises 0–3 & Sprints 1–3)

Every exercise branch compiles with TypeScript strict mode (`0` errors), passes ESLint, passes Vitest, and builds cleanly:

- `ex1` — **Sprint 1 (Ex 0.1 & Ex 0.2):** `#JusticeForHimassTanVuu` Social Evidence Feed — React 19 `createRoot`, TS Strict + Zod v4, Firebase v10+ Modular SDK auth hygiene (single-mount `onAuthStateChanged`, accessible native `<dialog>`), native browser `FormData`, `<StoriesStrip />`, `<EvidenceUploadForm />`, `<PostStream />` with WCAG 2.2 AA `<button aria-pressed>` actions, and Pusher delta sync (`useSocialFeed` / `usePusherDelta`) with `_id` deduplication and teardown cleanup.
- `ex2` — **Sprint 2 (Ex 1.1 & Ex 1.2):** Signed Direct Media Upload Pipeline — replaces legacy GridFS with Cloudflare R2 / AWS S3 short-lived Presigned PUT URLs (`expiresIn <= 300s`) + Cloudinary signed option, Express 5 native async error handling, Mongoose 8 `Post` schema with `{ createdAt: -1 }` compound index, Multer `>= 2.3.0` (`2.5.x`) + binary magic-byte verification (`GHSA-qvfw-j98x-7q72`), Firebase Admin Bearer Token `401` guard, and reactive `<MediaUpload />` component with animated progress bar and zero client-bundle secrets.
- `ex3` — **Sprint 3 (Ex 2.1, 2.2, 3.1 & 3.2):** Custom TypeScript MCP Server v2 (`@modelcontextprotocol/server` + `zod`) exposing `check_env_leaks` and `audit_wcag_buttons` with `structuredContent` and `isError: true`, Stdio (`stderr`-only logs) + Streamable HTTP (`127.0.0.1` + `Origin` `403` guard), bounded `ToolLoopAgent` (`stopWhen` + HITL `toolApproval`), root & sub-package `AGENTS.md`, GitHub Actions CI gates, Playwright E2E accessibility verification, `AI_FAILURE_AUDIT.md`, and Live Defense prep.
- `main` — Unified complete Lab 06 Exercises (`ex1` → `ex3`).

## Quick Start

```bash
npm install
cp .env.example .env
npm run dev:api
npm run dev:web
```

## Verification Gates

```bash
npm run typecheck
npm run lint
npm run test
npm run build
npm run test:e2e
```
