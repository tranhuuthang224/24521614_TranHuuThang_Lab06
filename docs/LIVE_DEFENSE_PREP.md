# Exercise 3.2 & Live Defense Study Guide (`LIVE_DEFENSE_PREP.md`)

Prepared for **Block 5 (Exercise 3.2 — 2026 Web Developer Hiring Skills & 3-Minute Live AI-Assisted Technical Interview Simulation)** (Slides 16, 18 & 28).

---

## 1. Six 2026 High-Verification Engineering Differentiators (Slide 16)

1. **Strict Typing & Runtime Schemas:** TypeScript `strict: true` + `noUncheckedIndexedAccess: true` + zero `any`, backed by Zod v4 parse boundaries (`PostSchema`, `SignRequestSchema`, `EnvLeakOutputSchema`).
2. **Modern React 19 Component Architecture:** `createRoot` hydration, native accessible `<dialog>`, `useId()` label binding, synchronous derived state, and clean effect teardown.
3. **Hardened Backend & Direct Media Storage:** Zero GridFS; Express 5 native async error handling; Mongoose 8 `{ timestamps: true }` & `{ createdAt: -1 }` indexes; Firebase Admin Bearer Token `401` guard; Multer v2.5 (`>= 2.3.0`) + hexadecimal magic-byte verification.
4. **Automated CI/CD Quality Gates:** `.github/workflows/ci.yml` gating every PR on `tsc --noEmit`, ESLint (`jsx-a11y` + `react-hooks` + banned imports), Vitest unit/integration tests, and Playwright headless E2E accessibility verification.
5. **AI Verification Discipline:** Treating AI output as untrusted first drafts, logging concrete hallucinations in `AI_FAILURE_AUDIT.md` with 4-part post-mortems, and backing every bug fix with a reproducing Vitest test.
6. **Custom MCP Tooling & WCAG 2.2 AA Compliance:** Building `@modelcontextprotocol/server` v2 tools with `structuredContent` + `isError: true`, bounded `ToolLoopAgent` (`stopWhen: isStepCount(15)`, `toolApproval: { applyPatch: 'user-approval' }`), and enforcing AA contrast + 44×44px touch targets.

---

## 2. Live Defense 3-Phase Playbook (Slide 18)

### Phase 1 (60s — Closed Book): Media Upload Boundary & Security Architecture
- **Why GridFS was eliminated:** `gridfs-stream` is abandoned and broken on MongoDB Driver v6+; chunking binaries into 255KB BSON fragments saturates MongoDB connection pools/RAM and prevents CDN edge caching or thumbnail transforms.
- **How Short-Lived Presigned PUT prevents arbitrary server writes:**
  1. Client sends only `{ mimeType, size }` with a verified Firebase Bearer ID Token to `POST /api/v2/media/sign`.
  2. Server enforces `verifyFirebaseToken` (`401`) and Zod validation (`image/jpeg|png|webp`, `<= 5MB`, `400`), then scopes the object key under `evidence/${req.user.uid}/...` with `ContentType` cryptographically bound and `expiresIn: 120` (`<= 300s`).
  3. Binary bytes stream directly from browser to object storage — zero server RAM buffering and zero client-exposed storage secrets.

### Phase 2 (60s — Bounded AI Debugging): Rapid Fault Localization
- Always inspect: (a) `useSocialFeed` atomic functional deduplication (`prev.some(p => p._id === doc._id) ? prev : [doc, ...prev]`), (b) `outputSchema` + `structuredContent` alignment in `packages/mcp-audit-server/src/server.ts`, and (c) `res.ok` + `AbortController` handling in `MediaUpload.tsx`.

### Phase 3 (60s — First-Principles Ownership): Commit & Guardrail Defense
- Commits are atomic across `ex1` (Sprint 1 Feed & Auth Hygiene), `ex2` (Sprint 2 Direct Signed Media & Express 5/Multer v2.5 Security), and `ex3` (Sprint 3 MCP Server v2, Bounded QA Agent, AGENTS.md, CI & Playwright E2E).

---

## 3. Challenge Bank A–D Quick Reference (Slide 28)

- **Challenge A (Multer GHSA-qvfw-j98x-7q72 & Spoofed Images):** Solved in `apps/api/src/middleware/magicByteUpload.ts` (`multer@2.5.0 >= 2.3.0`, `memoryStorage`, `fileSize <= 5MB`, synchronous `fileFilter`, and raw hex magic-byte check: JPEG `FF D8 FF`, PNG `89 50 4E 47 0D 0A 1A 0A`, WebP `RIFF....WEBP`).
- **Challenge B (Pusher Change Stream Race Condition):** Solved in `apps/web/src/hooks/useSocialFeed.ts` via atomic functional updater `setPosts(prev => prev.some(p => p._id === doc._id) ? prev : [doc, ...prev])` plus `channel.unbind_all()`, `pusher.unsubscribe('posts')`, `pusher.disconnect()`.
- **Challenge C (MCP v2 JSON-RPC Contract Alignment):** Solved in `packages/mcp-audit-server/src/server.ts` & `stdio.ts` by declaring formal Zod `outputSchema`, returning valid `structuredContent` + `isError: true`, and isolating all logs to `console.error` (`stderr`).
- **Challenge D (90-Second AI PR Audit Checklist):** Always check for (1) missing `if (!res.ok)` on `fetch`, (2) stale closure or missing cleanup in `useEffect`, and (3) missing Zod runtime validation on `req.body` / external payloads.
