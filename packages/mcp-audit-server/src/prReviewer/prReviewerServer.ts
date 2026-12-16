import { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { scanDirectoryForEnvLeaks } from '../scanners/envLeaks';
import { scanDirectoryForWcagButtons } from '../scanners/wcagButtons';
import { EnvLeakOutputSchema, WcagAuditOutputSchema } from '../server';
import { registerWcagTool } from '../tools/auditWcag';
import { formatPrReviewMarkdown } from './reviewFormatter';

export const ReviewPrDiffOutputSchema = z.object({
  approvedForHumanReview: z.boolean(),
  requiresHumanSignOff: z.literal(true),
  autonomousMergeAllowed: z.literal(false),
  totalIssues: z.number().int(),
  markdownTable: z.string(),
});

/**
 * Bonus Homework 3 (Advanced A3 — Slide 38 Guardrail 03):
 * Read-Only MCP PR Reviewer Server.
 * Exposes EXCLUSIVELY `readOnlyHint: true` tools (`scan_env_secrets`, `audit_wcag_buttons`,
 * `audit_wcag_route`, `review_pr_diff`) — zero write or autonomous merge capabilities.
 */
export function createPrReviewerMcpServer(): McpServer {
  const server = new McpServer({
    name: 'mcp-pr-reviewer',
    version: '2.0.0',
  });

  server.registerTool(
    'scan_env_secrets',
    {
      title: 'Read-Only Secret Scanner for PRs',
      description: 'Inspects PR files for leaked API keys, .env files, or forbidden patterns.',
      inputSchema: z.object({
        dir: z.string().min(1),
      }),
      outputSchema: EnvLeakOutputSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
      },
    },
    async ({ dir }) => {
      const report = await scanDirectoryForEnvLeaks(dir);
      return {
        ...(report.clean ? {} : { isError: true }),
        content: [{ type: 'text' as const, text: JSON.stringify(report) }],
        structuredContent: report,
      };
    },
  );

  server.registerTool(
    'audit_wcag_buttons',
    {
      title: 'Read-Only Static WCAG Scanner for PRs',
      description: 'Inspects PR frontend components for semantic button & WCAG 2.2 AA violations.',
      inputSchema: z.object({
        dir: z.string().min(1),
      }),
      outputSchema: WcagAuditOutputSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
      },
    },
    async ({ dir }) => {
      const report = await scanDirectoryForWcagButtons(dir);
      return {
        ...(report.clean ? {} : { isError: true }),
        content: [{ type: 'text' as const, text: JSON.stringify(report) }],
        structuredContent: report,
      };
    },
  );

  registerWcagTool(server);

  server.registerTool(
    'review_pr_diff',
    {
      title: 'Synthesize Read-Only PR Review Markdown Table',
      description:
        'Runs secret & WCAG scans on a checked-out PR directory and returns an automated Markdown review table requiring human maintainer sign-off.',
      inputSchema: z.object({
        pr_title: z.string().min(3),
        target_dir: z.string().min(1),
        preview_lcp_ms: z.number().nonnegative().optional(),
        preview_inp_ms: z.number().nonnegative().optional(),
      }),
      outputSchema: ReviewPrDiffOutputSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
      },
    },
    async ({ pr_title, target_dir, preview_lcp_ms, preview_inp_ms }) => {
      console.error(`[INFO] review_pr_diff auditing "${pr_title}" at ${target_dir}`);
      const [envReport, wcagReport] = await Promise.all([
        scanDirectoryForEnvLeaks(target_dir),
        scanDirectoryForWcagButtons(target_dir),
      ]);

      const synthesis = formatPrReviewMarkdown({
        prTitle: pr_title,
        targetDir: target_dir,
        envReport,
        wcagReport,
        previewLcpMs: preview_lcp_ms,
        previewInpMs: preview_inp_ms,
      });

      return {
        content: [{ type: 'text' as const, text: synthesis.markdownTable }],
        structuredContent: synthesis,
      };
    },
  );

  return server;
}
