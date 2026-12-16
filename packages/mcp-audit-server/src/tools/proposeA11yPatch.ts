import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';

export const ProposeA11yPatchInputSchema = z.object({
  filePath: z.string().min(1, 'Target filePath is required.'),
  targetSnippet: z.string().min(1, 'Exact targetSnippet to replace is required.'),
  replacementSnippet: z.string().min(1, 'Accessible replacementSnippet is required.'),
  rationale: z.string().min(5, 'Accessibility rationale is required.'),
  userApproved: z.boolean().optional().default(false),
});

export type ProposeA11yPatchInput = z.infer<typeof ProposeA11yPatchInputSchema>;

export const ProposeA11yPatchOutputSchema = z.object({
  filePath: z.string(),
  applied: z.boolean(),
  requiresUserApproval: z.boolean(),
  unifiedDiff: z.string(),
  rationale: z.string(),
});

export type ProposeA11yPatchResult = z.infer<typeof ProposeA11yPatchOutputSchema>;

/**
 * Generates a clean unified diff patch preview (`---` / `+++` / `@@`) for human developer review.
 */
export function buildUnifiedDiff(
  filePath: string,
  originalContent: string,
  targetSnippet: string,
  replacementSnippet: string,
): string {
  const index = originalContent.indexOf(targetSnippet);
  if (index === -1) {
    throw new Error(`Target snippet not found in ${filePath}.`);
  }

  const startLine = originalContent.slice(0, index).split(/\r?\n/).length;
  const oldLines = targetSnippet.split(/\r?\n/);
  const newLines = replacementSnippet.split(/\r?\n/);
  const normalizedPath = filePath.replace(/\\/g, '/');

  const diffLines = [
    `--- a/${normalizedPath}`,
    `+++ b/${normalizedPath}`,
    `@@ -${startLine},${oldLines.length} +${startLine},${newLines.length} @@`,
    ...oldLines.map((line) => `-${line}`),
    ...newLines.map((line) => `+${line}`),
  ];

  return diffLines.join('\n');
}

/**
 * Homework 2 Tool 3 Core (`propose_a11y_patch` — Slides 20 & 31):
 * Always builds a unified diff patch. NEVER writes to disk autonomously unless explicit
 * Human-in-the-Loop approval (`userApproved: true`) is granted.
 */
export async function proposeOrApplyA11yPatch(
  input: ProposeA11yPatchInput,
): Promise<ProposeA11yPatchResult> {
  const resolved = path.resolve(input.filePath);
  const originalContent = await fs.readFile(resolved, 'utf8');
  const unifiedDiff = buildUnifiedDiff(
    path.basename(resolved),
    originalContent,
    input.targetSnippet,
    input.replacementSnippet,
  );

  if (!input.userApproved) {
    return {
      filePath: resolved,
      applied: false,
      requiresUserApproval: true,
      unifiedDiff,
      rationale: input.rationale,
    };
  }

  const updated = originalContent.replace(input.targetSnippet, input.replacementSnippet);
  await fs.writeFile(resolved, updated, 'utf8');

  return {
    filePath: resolved,
    applied: true,
    requiresUserApproval: false,
    unifiedDiff,
    rationale: input.rationale,
  };
}

export function registerProposeA11yPatchTool(server: McpServer): void {
  server.registerTool(
    'propose_a11y_patch',
    {
      title: 'Propose or Apply WCAG 2.2 AA Unified Diff Patch [MUTATING]',
      description:
        'Generates a unified diff patch to remediate a detected accessibility flaw. Strictly gated behind explicit human-in-the-loop developer approval (readOnlyHint: false) before modifying files.',
      inputSchema: ProposeA11yPatchInputSchema,
      outputSchema: ProposeA11yPatchOutputSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
      },
    },
    async (args) => {
      console.error(
        `[INFO] propose_a11y_patch invoked for ${args.filePath} (userApproved=${String(args.userApproved)})`,
      );
      try {
        const result = await proposeOrApplyA11yPatch(args);
        return {
          content: [
            {
              type: 'text' as const,
              text: result.applied
                ? `Applied approved accessibility patch to ${result.filePath}:\n\n${result.unifiedDiff}`
                : `Approval required before writing ${result.filePath}. Proposed unified diff:\n\n${result.unifiedDiff}`,
            },
          ],
          structuredContent: result,
        };
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        return {
          isError: true,
          content: [
            {
              type: 'text' as const,
              text: `Patch proposal failed: ${message}`,
            },
          ],
        };
      }
    },
  );
}
