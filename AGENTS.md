# AGENTS.md — Linux Foundation AAIF Standard Configuration

> Root governance contract for autonomous coding agents working in `24521614_TranHuuThang_Lab06` (UIT-S3T Web Dev Lab 6).
> Sub-packages may declare localized `AGENTS.md` files (`apps/api/AGENTS.md`, `packages/mcp-audit-server/AGENTS.md`) whose scoped directives take precedence over root guidelines for files inside that package.

## Approved Technology Stack

- **Frontend (`apps/web`)**: React 19 (`createRoot`), TypeScript strict mode (`strict: true`, zero `any`), Vite, Zod v4 runtime schemas, native browser `FormData` / `File` / `Blob`, Firebase v10+ Modular SDK, Pusher delta sync (`pusher-js`), CSS Modules with WCAG 2.2 AA contrast and 44x44px minimum touch targets.
- **Backend (`apps/api`)**: Express 5 native `async/await` error propagation, Mongoose 8 (`timestamps: true`, explicit `{ createdAt: -1 }` compound indexes, `.lean()`), Cloudflare R2 / AWS S3 Presigned PUT URLs (`@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`, `expiresIn <= 300`), Multer `>= 2.3.0` (`2.5.x`) with `memoryStorage`, `fileSize <= 5MB`, and binary magic-byte verification, Firebase Admin Modular Bearer Token guard (`HTTP 401`).
- **Agent Tooling (`packages/mcp-audit-server`)**: Custom MCP Server v2 (`@modelcontextprotocol/server`, MCP spec `2026-07-28`) with Zod v4 `inputSchema`/`outputSchema` and `structuredContent`, Stdio transport (`stderr`-only logging) + Streamable HTTP bound strictly to `127.0.0.1` with `Origin` validation (`HTTP 403`), bounded `ToolLoopAgent` (`stopWhen` step ceiling <= 20) with mandatory Human-in-the-Loop approval for mutating patches.
- **Verification (`tests/e2e`, CI)**: Vitest unit/integration suites, ESLint flat config, TypeScript `tsc --noEmit`, and Playwright headless E2E + accessibility verification.

## Environment Setup & Commands

```bash
npm install
cp .env.example .env
```

- Start API server: `npm run dev:api`
- Start Web dev server: `npm run dev:web`
- Build all workspaces: `npm run build`
- Start MCP Audit Server (stdio): `npm run mcp:stdio`
- Start MCP Audit Server (Streamable HTTP, `127.0.0.1` only): `npm run mcp:http`

## Mandatory Verification Pipeline

Before opening a Pull Request or marking any task complete, ALL four gates MUST pass with zero errors:

1. Run `npm run typecheck` (`tsc --noEmit` across all workspaces — 0 errors)
2. Run `npm run lint` (ESLint strict rules — 0 errors)
3. Run `npm run test` (Vitest unit & integration suites across web, api, and mcp-audit-server)
4. Run `npm run test:e2e` (`npx playwright test` — E2E interaction & live DOM accessibility verification)

## Strictly Forbidden Patterns

- **DO NOT** import `gridfs-stream` or `multer-gridfs-storage` anywhere in the repository.
- **DO NOT** invoke legacy `ReactDOM.render(...)`; always use `createRoot` from `react-dom/client`.
- **DO NOT** import Node.js `'form-data'` into frontend browser bundles; use native browser `FormData` / `File`.
- **DO NOT** use Firebase v8 namespaced SDK (`firebase.initializeApp`, `firebase.auth()`), or trigger `onAuthStateChanged` inside keystroke-dependent `useEffect([user, username])`.
- **DO NOT** use obsolete Mongoose 5 error-first callbacks or deprecated `useNewUrlParser` / `useUnifiedTopology` flags.
- **DO NOT** commit plaintext secrets, private keys, `.env` files, or dead `*.herokuapp.com` URLs.
- **DO NOT** use deprecated MCP v1 `@modelcontextprotocol/sdk` `server.tool(...)` or `SSEServerTransport`, and **NEVER** write non-JSON-RPC logs to `stdout` in stdio MCP servers.
- **DO NOT** execute unbounded autonomous agent loops (always set `stopWhen`) or allow autonomous file writes without explicit `user-approval` / HITL gates.
- **DO NOT** use clickable `<div onClick>` / `<span onClick>` for interactive controls or obsolete `<center>` tags; always use semantic `<button>`, `<dialog>`, and linked `<label htmlFor={useId()}>`.

## PR & Commit Hygiene

- Keep commits atomic and scoped by sprint (`ex1`, `ex2`, `ex3`).
- Any bug fix MUST include a bug-reproducing Vitest test (including HTTP 401/400/500 failure cascades and `AbortController` handling where applicable).
- Log any real AI hallucination or faulty draft encountered during development in `AI_FAILURE_AUDIT.md` using the 4-part post-mortem format.
