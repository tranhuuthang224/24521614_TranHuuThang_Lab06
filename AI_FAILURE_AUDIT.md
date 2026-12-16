# AI Failure Mode Audit & Engineering Verification Log (`AI_FAILURE_AUDIT.md`)

- **Course:** Web Development — University of Information Technology (UIT - VNUHCM)
- **Instructor:** MSc. Tran Vinh Khiem (Smart Software System Team - S3T)
- **Student:** Trần Hữu Thắng (MSSV: 24521614)
- **Lab Assignment:** Lab 06 — Media Social Architecture, AI Agents for Web Dev & 2026 Career Readiness
- **Rubric Weight:** 15% of overall Lab 6 grade (Slides 18, 29 & 33)

---

## Mandatory 4-Part Post-Mortem Audit Entries

Each entry below records a concrete AI hallucination, legacy API regression, or strict TypeScript/SDK mismatch encountered during Lab 6 development, analyzed with the mandatory 4-part post-mortem: **(1) Prompt Issued**, **(2) Faulty AI Output**, **(3) Architectural Root-Cause Explanation**, and **(4) Verified Manual Fix Applied**.

---

### Audit 01 — Deprecated GridFS & Legacy Mongoose Callbacks in Express 5 (`ex2` — Slide 29 #1)

1. **Prompt Issued:**
   > "Create an Express 5 backend image upload route for our social feed that stores uploaded pictures in MongoDB and returns posts sorted by newest."
2. **Faulty AI Output:**
   ```ts
   import Grid from 'gridfs-stream';
   import { GridFsStorage } from 'multer-gridfs-storage';
   mongoose.connect(uri, { useNewUrlParser: true, useUnifiedTopology: true });
   Post.find({}, (err, docs) => { if (err) return res.status(500).send(err); res.json(docs); });
   ```
3. **Architectural Root-Cause Explanation:**
   - Pre-2024 MERN training data heavily biases LLMs toward `gridfs-stream` and `multer-gridfs-storage`. Both are incompatible with modern MongoDB Driver v6+/Mongoose 8, bloat database working RAM by splitting binaries into 255KB BSON chunks, cannot be edge-cached by CDNs, and crash on Mongoose 8 (which removed error-first callbacks and deprecated `useNewUrlParser`/`useUnifiedTopology`).
4. **Verified Manual Fix Applied:**
   - Eliminated all GridFS libraries (explicitly banned in `eslint.config.mjs` via `no-restricted-imports` and scanned by `check_env_leaks`).
   - Built `apps/api/src/routes/media.ts` (`POST /api/v2/media/sign`) issuing short-lived (`expiresIn: 120 <= 300s`) Cloudflare R2 / AWS S3 presigned `PutObjectCommand` URLs protected by `verifyFirebaseToken` (`HTTP 401`) and Zod v4 MIME/5MB validation (`HTTP 400`).
   - Defined `apps/api/src/models/Post.ts` using Mongoose 8 with `{ timestamps: true }`, explicit `{ createdAt: -1 }` indexes, and native Express 5 `async/await` `.lean()` queries in `apps/api/src/routes/posts.ts`.
   - Verified via `apps/api/src/__tests__/sprint2.test.ts` (5/5 passing tests).

---

### Audit 02 — MCP v1 Specification Drift (`server.tool` & `SSEServerTransport`) (`ex3` — Slide 29 #2)

1. **Prompt Issued:**
   > "Build a TypeScript MCP server that scans project source code for secret leaks and WCAG button issues, supporting stdio and HTTP transports."
2. **Faulty AI Output:**
   ```ts
   import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
   import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js';
   server.tool('check_env_leaks', { dir: z.string() }, async ({ dir }) => {
     console.log('Scanning', dir);
     return { content: [{ type: 'text', text: 'ok' }] };
   });
   ```
3. **Architectural Root-Cause Explanation:**
   - Training data predominantly reflects MCP v1 monolithic `@modelcontextprotocol/sdk` (`server.tool(...)`, deprecated `SSEServerTransport`). Furthermore, writing `console.log(...)` to `stdout` corrupts JSON-RPC framing on `StdioServerTransport`, and omitting `outputSchema` / `structuredContent` breaks deterministic parsing on MCP `2026-07-28` clients.
4. **Verified Manual Fix Applied:**
   - Migrated strictly to `@modelcontextprotocol/server` v2 (`2.5.0`) + `zod` v4 (`packages/mcp-audit-server/src/server.ts`), registering `check_env_leaks` and `audit_wcag_buttons` exclusively via `server.registerTool(name, { description, inputSchema, outputSchema, annotations }, handler)` with MCP `structuredContent` and `{ isError: true }` defect reporting.
   - Isolated `stdio.ts` logging strictly to `console.error(...)` (`stderr`) and implemented `http.ts` with `WebStandardStreamableHTTPServerTransport` bound exclusively to `127.0.0.1` with `Origin` validation rejecting untrusted origins with `HTTP 403 Forbidden`.
   - Enforced `@modelcontextprotocol/sdk` ban in `eslint.config.mjs` and verified end-to-end over `InMemoryTransport` + live local HTTP in `packages/mcp-audit-server/src/__tests__/sprint3.test.ts`.

---

### Audit 03 — Unbounded Agent Loop (`maxSteps`) Without Human-in-the-Loop Approval (`ex3` — Slide 29 #3)

1. **Prompt Issued:**
   > "Wire a Vercel AI SDK ToolLoopAgent that scans for accessibility bugs and automatically edits TSX files to fix them."
2. **Faulty AI Output:**
   ```ts
   const agent = new ToolLoopAgent({
     model: 'anthropic/claude-3-5-sonnet-20241022',
     maxSteps: 50,
     tools: { scanSecrets, auditWcag, applyPatch },
   });
   ```
3. **Architectural Root-Cause Explanation:**
   - AI SDK v7 replaces legacy `maxSteps` with composable `stopWhen` predicates (`isStepCount(15)`). Worse, leaving a mutating `applyPatch` tool without `toolApproval` allows an autonomous agent (or prompt-injected repository content) to silently overwrite production files on disk without human developer review.
4. **Verified Manual Fix Applied:**
   - Implemented `packages/mcp-audit-server/src/agent/qaAgent.ts` with explicit `stopWhen: isStepCount(15)` (`QA_AGENT_MAX_STEPS <= 20`) and mandatory HITL approval gate `toolApproval: { applyPatch: 'user-approval' }`.
   - Verified programmatically in `packages/mcp-audit-server/src/__tests__/sprint3.test.ts` that `qaAgent.settings.stopWhen` is defined and `qaAgent.settings.toolApproval` strictly mandates `'user-approval'` on `applyPatch`.

---

### Audit 04 — Deprecated `ReactDOM.render`, Node `'form-data'` & Keystroke Auth Storms (`ex1` — Slide 29 #4)

1. **Prompt Issued:**
   > "Migrate the legacy social feed app to React 19 with Firebase auth login modal and multipart image upload."
2. **Faulty AI Output:**
   ```tsx
   import ReactDOM from 'react-dom';
   import FormData from 'form-data';
   ReactDOM.render(<App />, document.getElementById('root'));
   useEffect(() => {
     auth.onAuthStateChanged((u) => setUser(u));
   }, [user, username]);
   ```
3. **Architectural Root-Cause Explanation:**
   - `ReactDOM.render` was completely removed in React 19 (fatal runtime crash).
   - Importing Node.js `'form-data'` breaks Vite browser builds and injects bogus manual multipart boundary headers.
   - Placing `[user, username]` in the Firebase auth subscription `useEffect` causes re-subscriptions and listener leaks on every single keystroke.
4. **Verified Manual Fix Applied:**
   - Mounted React 19 via `createRoot(container).render(<StrictMode><App /></StrictMode>)` in `apps/web/src/main.tsx`.
   - Replaced Node `'form-data'` with native Web Platform `FormData` / `File` / `fetch` (and banned `'form-data'` in `eslint.config.mjs`).
   - Built `apps/web/src/hooks/useAuth.ts` subscribing ONCE on mount with unmount cleanup, paired with `apps/web/src/components/AuthDialog.tsx` using native `<dialog>`, `useId()`-linked `<label htmlFor>`, and `<form onSubmit>`.
   - Verified via `apps/web/src/__tests__/sprint1.test.tsx` (confirms `subscribeFn` is called strictly once across rerenders and unsubscribes on unmount).

---

### Audit 05 — Loose `fetch` Unit Mocks Ignoring `response.ok`, 401/500 Cascades & `AbortController` (`ex2` — Slide 29 #5)

1. **Prompt Issued:**
   > "Write Vitest unit tests for the MediaUpload component."
2. **Faulty AI Output:**
   ```ts
   vi.spyOn(globalThis, 'fetch').mockResolvedValue({
     json: async () => ({ uploadUrl: 'https://r2.test/u', publicUrl: 'https://cdn.test/a.png' }),
   } as Response);
   ```
3. **Architectural Root-Cause Explanation:**
   - Mocking `fetch` with a bare `{ json: async () => ... }` object omits `ok`, `status`, and `headers`, hiding broken code that forgets to check `if (!res.ok)` when Express returns `HTTP 401` or object storage returns `HTTP 500`. It also fails to verify `AbortController` cancellation signals.
4. **Verified Manual Fix Applied:**
   - Enforced explicit `if (!res.ok)` checks and `AbortController` signal forwarding + unmount `abort()` cleanup in `apps/web/src/components/MediaUpload.tsx`.
   - Authored bug-first tests in `apps/web/src/__tests__/mediaUpload.test.tsx` using real WHATWG `new Response(..., { status })` instances verifying:
     - Client-side `> 5MB` rejection (0 network calls),
     - `HTTP 401` signing failure cascade,
     - `HTTP 500` direct PUT storage failure cascade & progress reset,
     - Full 3-step upload passing `AbortSignal` on every request and driving `progressbar` to `100%`.

---

### Audit 06 — Real Build Discovery: Express 5 `req.params` Splat Union & Mongoose 8 `models.Post ?? model(...)` Strict TS Error (`ex2`)

1. **Prompt / Trigger:**
   > Running `npm run typecheck` (`tsc --noEmit` with `strict: true` and `noUncheckedIndexedAccess: true`) against Express 5 (`@types/express@5`) and Mongoose 8 (`mongoose@8.24.13`).
2. **Faulty Draft Output:**
   ```ts
   // apps/api/src/routes/media.ts
   const encodedKey = req.params.encodedKey;
   const key = decodeURIComponent(encodedKey); // TS2345: string | string[] not assignable to string

   // apps/api/src/models/Post.ts
   export const Post = models.Post ?? model('Post', PostSchema); // TS2349: union Model<any> | Model<Post> not callable
   ```
3. **Architectural Root-Cause Explanation:**
   - `@types/express@5` types route parameters as `string | string[]` to accommodate wildcard splat routes introduced in Express 5's `path-to-regexp` v8.
   - In Mongoose 8 strict TS, `models.Post` has type `Model<any>` while `model('Post', PostSchema)` returns a strongly typed `Model<PostAttrs>`, creating an uncallable union for overloaded `.find()` / `.create()` signatures.
4. **Verified Manual Fix Applied:**
   - Added runtime `typeof encodedKey !== 'string'` guards before `decodeURIComponent(encodedKey)` in `apps/api/src/routes/media.ts`.
   - Explicitly typed `export const Post: Model<PostAttrs> = (models.Post as Model<PostAttrs> | undefined) ?? model<PostAttrs>('Post', PostSchema)` in `apps/api/src/models/Post.ts`.
   - Verified `npm run typecheck` exits `0` across all workspaces.

---

### Audit 07 — Real Build Discovery: Naive Regex JSX Scanner False Positives on `=>` Props and JSDoc Comments (`ex3`)

1. **Prompt / Trigger:**
   > Running the custom MCP `audit_wcag_buttons` tool against our clean `apps/web/src/components` directory during Sprint 3 Vitest verification.
2. **Faulty Draft Output:**
   ```ts
   const buttonTagRegex = /<button\b([^>]*)>([\s\S]*?)<\/button>/g;
   const obsoleteCenter = /<center\b[^>]*>/gi;
   ```
3. **Architectural Root-Cause Explanation:**
   - First, `([^>]*)` stops prematurely at the `>` inside TSX arrow function props (`onClick={() => onSelectStory(story)}`), truncating attributes before `aria-label`.
   - Second, scanning raw source text without stripping `/* ... */` JSDoc comments caused false positives when doc comments referenced legacy tags like `<center>` or `<img loading="lazy" alt>`.
4. **Verified Manual Fix Applied:**
   - Replaced the naive regex in `packages/mcp-audit-server/src/scanners/wcagButtons.ts` with a brace- and quote-aware `findOpeningTags()` JSX tokenizer plus `stripCommentsPreservingLines()` (preserving exact line numbers).
   - Verified in `packages/mcp-audit-server/src/__tests__/sprint3.test.ts` that `audit_wcag_buttons` reports `0` violations on `apps/web/src/components` while still flagging deliberately planted `<div onClick>`, `<center>`, and unlabeled `<button>` defects with `isError: true`.

---

### Audit 08 — Real Build Discovery: Node 24 ESM Named Export Crash on CommonJS `mongoose` (`models`) Exposed by Playwright E2E (`ex3`)

1. **Prompt / Trigger:**
   > Launching the live Express 5 API (`tsx src/index.ts`) inside Playwright E2E (`npm run test:e2e`) after Vitest unit tests had already passed.
2. **Faulty Draft Output:**
   ```ts
   import { Schema, model, models, type InferSchemaType, type Model } from 'mongoose';
   ```
3. **Architectural Root-Cause Explanation:**
   - Vitest's Vite transform layer synthesizes named CJS exports transparently, masking a real Node 24 ESM runtime failure (`SyntaxError: The requested module 'mongoose' does not provide an export named 'models'`). Only running the real Node 24 server in Playwright E2E caught this before shipping!
4. **Verified Manual Fix Applied:**
   - Updated `apps/api/src/models/Post.ts` to import the default `mongoose` module (`import mongoose, { type InferSchemaType, type Model } from 'mongoose'`) and access `mongoose.Schema`, `mongoose.models.Post`, and `mongoose.model<PostAttrs>(...)`.
   - Verified BOTH Vitest (`19/19`) AND live Playwright Chromium E2E (`2/2`) pass end-to-end with zero console or server errors.

---

## Homework Capstone Audits (`hw1` – `hw3`)

### Audit 09 — Removed `page.accessibility.snapshot()` API in Playwright 1.66 (`hw2` — Slide 31)

1. **Prompt / Trigger:**
   > Implementing Homework 2's `audit_wcag_route` MCP tool from the Slide 31 blueprint calling `await page.accessibility.snapshot()`.
2. **Faulty Draft Output:**
   ```ts
   const snapshot = await page.accessibility.snapshot();
   const violations = parseA11ySnapshot(snapshot);
   ```
3. **Architectural Root-Cause Explanation:**
   - Checking `node_modules/playwright-core/types/types.d.ts` in Playwright `1.66.0` confirmed that legacy `page.accessibility.snapshot()` was removed in favor of `page.locator('body').ariaSnapshot()`. Blindly copying legacy Playwright snippets causes immediate TypeScript compilation and runtime crashes.
4. **Verified Manual Fix Applied:**
   - Implemented `packages/mcp-audit-server/src/tools/auditWcag.ts` using Playwright 1.66's `await page.locator('body').ariaSnapshot()` combined with deterministic live DOM WCAG 2.2 AA inspection (unlabeled buttons, unassociated form controls, skipped heading hierarchy, missing `img alt`, obsolete `<center>`, `< 44px` touch targets).
   - Verified end-to-end in `packages/mcp-audit-server/src/__tests__/hw2.test.ts` launching real headless Chromium against both `/clean` (`0` violations) and `/broken` (`>= 4` violations, `isError: true`).

---

### Audit 10 — Unit Mismatch on Core Web Vitals `CLS` in Sentry RUM (`hw3` — Slide 32)

1. **Prompt / Trigger:**
   > Instrumenting `trackCoreWebVitals` with `@sentry/react` v11 `Sentry.setMeasurement(metric.name, metric.value, 'millisecond')` for `LCP`, `INP`, and `CLS`.
2. **Faulty Draft Output:**
   ```ts
   export function trackCoreWebVitals(metric: { name: string; value: number }) {
     Sentry.setMeasurement(metric.name, metric.value, 'millisecond');
   }
   ```
3. **Architectural Root-Cause Explanation:**
   - `LCP` and `INP` are durations measured in `'millisecond'`, whereas Cumulative Layout Shift (`CLS`) is a **unitless** layout shift score (`< 0.1` target). Passing `'millisecond'` for `CLS` distorts Sentry performance dashboards and threshold alerts.
4. **Verified Manual Fix Applied:**
   - Updated `apps/web/src/lib/observability.ts` so `CLS` passes unit `''` (dimensionless) while `LCP` and `INP` pass `'millisecond'`, paired with explicit Google CWV budget ratings (`LCP <= 2500ms`, `INP <= 200ms`, `CLS <= 0.1`).
   - Verified via `apps/web/src/__tests__/hw3.test.tsx`.

---

### Audit 11 — Naive Total-Loss Counter vs. Consecutive Losing-Streak Edge Case (`hw3` — Slide 21)

1. **Prompt / Trigger:**
   > Building the Man Dan FC Consecutive Losing-Streak tracker and streak-edge regression tests.
2. **Faulty Draft Output:**
   ```ts
   const losingStreak = matches.filter((m) => m.result === 'L').length;
   ```
3. **Architectural Root-Cause Explanation:**
   - Filtering total `'L'` matches ignores chronological matchday order and fails to reset the active losing streak to `0` when a club earns a Draw (`'D'`) or Win (`'W'`), causing false crisis alerts after the streak is broken.
4. **Verified Manual Fix Applied:**
   - Implemented pure `computeConsecutiveLosingStreak(matches)` in both `apps/api/src/routes/mandan.ts` and `apps/web/src/data/seedManDan.ts` sorting by `matchday` and scanning backwards from the latest result until the first non-`'L'` breaks the streak, while separately preserving `longestLosingStreak`.
   - Covered every streak edge case (empty list, contiguous losses, draw reset, win reset, re-losing after win) in `apps/api/src/__tests__/hw3.test.ts`, `apps/web/src/__tests__/hw3.test.tsx`, and live Playwright E2E `tests/e2e/mandan-tracker.spec.ts`.

---

## Bonus Advanced Hardening Audits (`bonus1` – `bonus4`)

### Audit 12 — High-Frequency Per-Token `setState` Degrading INP During AI Streaming (`bonus4` — Slide 39)

1. **Prompt / Trigger:**
   > Streaming live AI audit output token-by-token into a React 19 UI log panel.
2. **Faulty Draft Output:**
   ```tsx
   stream.on('token', (chunk) => {
     setOutput((prev) => prev + chunk); // Fires 60-200 synchronous React renders per second!
   });
   ```
3. **Architectural Root-Cause Explanation:**
   - Calling synchronous `setState` on every individual LLM token forces repeated layout & paint thrashing, pushing Interaction to Next Paint (INP) well past the 200ms threshold when users click buttons or switch tabs while streaming.
4. **Verified Manual Fix Applied:**
   - Implemented `apps/web/src/hooks/useBatchedTokenStream.ts` accumulating incoming tokens inside a mutable ref buffer and flushing once per animation frame inside `requestAnimationFrame` + React 19 `startTransition(...)`, with `cancelAnimationFrame` unmount cleanup.
   - Verified in `apps/web/src/__tests__/bonus4.test.tsx` (60 rapid tokens coalesced into **1 single frame flush**) and live Chromium Playwright E2E `tests/e2e/bonus-hardening.spec.ts`.
