import { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { scanDirectoryForEnvLeaks } from './scanners/envLeaks';
import { scanDirectoryForWcagButtons } from './scanners/wcagButtons';

const EnvLeakFindingSchema = z.object({
  file: z.string(),
  line: z.number().int(),
  rule: z.string(),
  severity: z.enum(['critical', 'high']),
  snippet: z.string(),
});

export const EnvLeakOutputSchema = z.object({
  scannedFiles: z.number().int(),
  leakCount: z.number().int(),
  clean: z.boolean(),
  findings: z.array(EnvLeakFindingSchema),
});

const WcagViolationSchema = z.object({
  file: z.string(),
  line: z.number().int(),
  rule: z.string(),
  severity: z.enum(['error', 'warning']),
  element: z.string(),
  suggestion: z.string(),
});

export const WcagAuditOutputSchema = z.object({
  scannedFiles: z.number().int(),
  violationCount: z.number().int(),
  clean: z.boolean(),
  violations: z.array(WcagViolationSchema),
});

/**
 * Exercise 2.1 & Sprint 3 Part A Code Contract (Slides 13, 17 & 26):
 * Custom TypeScript MCP Server v2 (`@modelcontextprotocol/server` + `zod` v4).
 * - Uses `server.registerTool(...)` with strict Zod `inputSchema` & `outputSchema`
 * - Formats all outputs using MCP `structuredContent`
 * - Reports detected defects & recoverable failures via `{ isError: true, content: [...] }`
 * - Directs ALL diagnostic logs exclusively to `stderr` (`console.error`), keeping `stdout` pure JSON-RPC
 */
export function createAuditMcpServer(): McpServer {
  const server = new McpServer({
    name: 'mcp-audit-server',
    version: '2.0.0',
  });

  server.registerTool(
    'check_env_leaks',
    {
      title: 'Check Environment & Secret Leaks',
      description:
        'Scans a local project directory for hardcoded API keys, un-gitignored .env files, dead Heroku URLs, and forbidden legacy GridFS imports.',
      inputSchema: z.object({
        dir: z.string().min(1, 'Directory path is required.'),
      }),
      outputSchema: EnvLeakOutputSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
      },
    },
    async ({ dir }) => {
      console.error(`[INFO] check_env_leaks scanning directory: ${dir}`);
      try {
        const report = await scanDirectoryForEnvLeaks(dir);
        if (!report.clean) {
          return {
            isError: true,
            content: [
              {
                type: 'text' as const,
                text: `Defect detected: ${report.leakCount} credential/legacy leak(s) found across ${report.scannedFiles} scanned files.\n${JSON.stringify(report.findings, null, 2)}`,
              },
            ],
            structuredContent: report,
          };
        }

        return {
          content: [
            {
              type: 'text' as const,
              text: `Clean: Zero leaked credentials or forbidden legacy patterns detected across ${report.scannedFiles} files.`,
            },
          ],
          structuredContent: report,
        };
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        return {
          isError: true,
          content: [
            {
              type: 'text' as const,
              text: `Scan failed: ${message}`,
            },
          ],
        };
      }
    },
  );

  server.registerTool(
    'audit_wcag_buttons',
    {
      title: 'Audit WCAG 2.2 AA Interactive Controls',
      description:
        'Scans frontend component code to enforce semantic <button> elements with accessible names and flag clickable <div>/<span>, obsolete <center>, or missing img alt attributes.',
      inputSchema: z.object({
        dir: z.string().min(1, 'Component directory path is required.'),
      }),
      outputSchema: WcagAuditOutputSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
      },
    },
    async ({ dir }) => {
      console.error(`[INFO] audit_wcag_buttons scanning directory: ${dir}`);
      try {
        const report = await scanDirectoryForWcagButtons(dir);
        if (!report.clean) {
          return {
            isError: true,
            content: [
              {
                type: 'text' as const,
                text: `WCAG defect detected: ${report.violationCount} accessibility violation(s) found across ${report.scannedFiles} files.\n${JSON.stringify(report.violations, null, 2)}`,
              },
            ],
            structuredContent: report,
          };
        }

        return {
          content: [
            {
              type: 'text' as const,
              text: `Clean: Zero WCAG button/semantic violations across ${report.scannedFiles} component files.`,
            },
          ],
          structuredContent: report,
        };
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        return {
          isError: true,
          content: [
            {
              type: 'text' as const,
              text: `WCAG audit failed: ${message}`,
            },
          ],
        };
      }
    },
  );

  return server;
}
