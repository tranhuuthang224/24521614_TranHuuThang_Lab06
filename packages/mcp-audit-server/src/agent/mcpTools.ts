import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { tool } from 'ai';
import { z } from 'zod';
import { scanDirectoryForEnvLeaks } from '../scanners/envLeaks';
import { scanDirectoryForWcagButtons } from '../scanners/wcagButtons';
import { auditWcagRoute } from '../tools/auditWcag';
import {
  ProposeA11yPatchInputSchema,
  proposeOrApplyA11yPatch,
} from '../tools/proposeA11yPatch';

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
 * Read-only static WCAG 2.2 AA button/semantic control scanner tool (Sprint 3).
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
 * Read-only live Playwright route accessibility inspector tool (Homework 2 — Slide 20 & 31).
 */
export const auditWcagRouteTool = tool({
  description:
    'Connects headless Playwright to inspect live DOM accessibility tree snapshots on a frontend route URL for WCAG 2.2 AA violations.',
  inputSchema: z.object({
    url: z.string().url(),
  }),
  execute: async ({ url }) => {
    return auditWcagRoute(url);
  },
});

/**
 * Mutating unified-diff patch tool (Homework 2 — Slides 20 & 31).
 * Strictly gated by `toolApproval: { propose_a11y_patch: 'user-approval' }` in `devQaAgent`.
 */
export const proposeA11yPatchTool = tool({
  description:
    'Generates a unified diff accessibility patch and applies it ONLY after explicit human developer approval.',
  inputSchema: ProposeA11yPatchInputSchema,
  execute: async (input) => {
    return proposeOrApplyA11yPatch(input);
  },
});

/**
 * Mutating patch application tool (Sprint 3) — gated by `toolApproval: { applyPatch: 'user-approval' }`.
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
