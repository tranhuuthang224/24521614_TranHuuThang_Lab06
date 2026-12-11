# AGENTS.md — Backend Scoped Rules (`apps/api`)

> Localized AAIF governance directives for `apps/api` (takes precedence over root `AGENTS.md` for Express 5 / Mongoose 8 / Media Signing code).

## Mandatory Backend Contracts

1. **Zero GridFS**: Never introduce `gridfs-stream`, `multer-gridfs-storage`, or MongoDB binary chunk storage. All media must use short-lived (`expiresIn <= 300s`) presigned direct uploads (Cloudflare R2 / AWS S3 / Cloudinary).
2. **Express 5 Native Async**: Do not wrap route handlers in boilerplate `try/catch` blocks; let Express 5 forward rejected promises directly to `src/middleware/errorHandler.ts`.
3. **Mongoose 8 Hygiene**: Use `{ timestamps: true }`, explicit `{ createdAt: -1 }` indexes, and `.lean()` on read paths. Never use deprecated `useNewUrlParser` / `useUnifiedTopology` flags or callback APIs.
4. **Multer >= 2.3.0 & Magic-Byte Sniffing**: Any in-memory upload proxy MUST use `multer >= 2.3.0` (mitigating `GHSA-qvfw-j98x-7q72`), cap `limits.fileSize <= 5MB`, and verify raw hexadecimal file magic bytes (`FF D8 FF`, `89 50 4E 47`, `RIFF....WEBP`) rather than trusting client-supplied `file.mimetype`.
5. **Bearer Token Guard**: Every mutating route (`/api/v2/media/*`, `POST /api/v2/posts`) MUST pass through `verifyFirebaseToken` and fail closed with `HTTP 401 Unauthorized`.
