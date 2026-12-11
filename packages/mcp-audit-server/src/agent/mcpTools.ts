import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { tool } from 'ai';
import { z } from 'zod';
import { scanDirectoryForEnvLeaks } from '../scanners/envLeaks';
import { scanDirectoryForWcagButtons } from '../scanners/wcagButtons';

/**
 * Read-only secret & legacy anti-pattern scanner tool for ToolLoopAgent.
 */
export const scanSecretsTool = tool({
  description:
    'Scans project source directories for exposed API secrets, .env leaks, dead Heroku URLs, or GridFS imports.',
  inputSchema: z.object({
    dir: z.string().min(1),
  }),
  execute: async ({ dir }) => {
    return scanDirectoryForEnvLeaks(dir);
  },
});

/**
 * Read-only WCAG 2.2 AA button/semantic control scanner tool for ToolLoopAgent.
 */
export const auditWcagTool = tool({
  description:
    'Audits frontend components for WCAG 2.2 AA violations such as clickable <div>, unlabeled <button>, or missing img alt.',
  inputSchema: z.object({
    dir: z.string().min(1),
  }),
  execute: async ({ dir }) => {
    return scanDirectoryForWcagButtons(dir);
  },
});

/**
 * Mutating patch application tool — ALWAYS gated by `toolApproval: { applyPatch: 'user-approval' }`
 * inside `ToolLoopAgent` so zero files are modified autonomously without human sign-off.
 */
export const applyPatchTool = tool({
  description:
    'Applies an exact targeted accessibility or security patch to a single project file. Requires explicit human developer approval.',
  inputSchema: z.object({
    filePath: z.string().min(1),
    searchSnippet: z.string().min(1),
    replacementSnippet: z.string(),
    rationale: z.string().min(5),
  }),
  execute: async ({ filePath, searchSnippet, replacementSnippet, rationale }) => {
    const resolved = path.resolve(filePath);
    const original = await fs.readFile(resolved, 'utf8');
    if (!original.includes(searchSnippet)) {
      return {
        applied: false,
        filePath: resolved,
        reason: 'Target snippet not found in file; no mutation performed.',
      };
    }

    const updated = original.replace(searchSnippet, replacementSnippet);
    await fs.writeFile(resolved, updated, 'utf8');
    return {
      applied: true,
      filePath: resolved,
      rationale,
    };
  },
});
