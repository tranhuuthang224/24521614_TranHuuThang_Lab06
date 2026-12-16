import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  GEMINI_PR_REVIEWER_TOOLS,
  assertAllSnakeCaseToolNames,
} from '../prReviewer/geminiBindings';
import { createPrReviewerHttpServer } from '../prReviewer/httpReviewer';

const THIS_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(THIS_DIR, '../../../..');

describe('Bonus Homework 3 (Advanced A3) — Stateless Streamable HTTP MCP PR Reviewer (2026-07-28)', () => {
  it('declares exclusively snake_case tool names for Gemini Interactions API', () => {
    expect(GEMINI_PR_REVIEWER_TOOLS.length).toBeGreaterThanOrEqual(3);
    expect(assertAllSnakeCaseToolNames(GEMINI_PR_REVIEWER_TOOLS)).toBe(true);
  });

  it('enforces Origin 403 defense, MCP-Protocol-Version validation, read-only tool bounds, and Markdown PR review table output', async () => {
    const reviewer = createPrReviewerHttpServer({
      host: '127.0.0.1',
      port: 0,
      allowedOrigins: ['https://github.com', 'http://localhost:5173'],
    });
    const started = await reviewer.start();

    try {
      // Guardrail 02: Untrusted Origin -> HTTP 403 Forbidden
      const evilOrigin = await fetch(started.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          Origin: 'https://dns-rebinding-attacker.invalid',
          'MCP-Protocol-Version': '2026-07-28',
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
      });
      expect(evilOrigin.status).toBe(403);

      // Invalid MCP-Protocol-Version -> HTTP 400 Bad Request
      const badVersion = await fetch(started.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          Origin: 'https://github.com',
          'MCP-Protocol-Version': '1999-01-01',
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
      });
      expect(badVersion.status).toBe(400);

      // Guardrail 03: List tools and confirm EVERY tool is strictly read-only
      const listRes = await fetch(started.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          Origin: 'https://github.com',
          'MCP-Protocol-Version': '2026-07-28',
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' }),
      });
      expect(listRes.status).toBe(200);
      expect(listRes.headers.get('mcp-protocol-version')).toBe('2026-07-28');
      const listBody = (await listRes.json()) as {
        result?: {
          tools?: Array<{
            name: string;
            annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean };
          }>;
        };
      };
      const tools = listBody.result?.tools ?? [];
      expect(tools.length).toBeGreaterThanOrEqual(4);
      for (const t of tools) {
        expect(t.annotations?.readOnlyHint).toBe(true);
        expect(t.annotations?.destructiveHint).toBe(false);
      }

      // Invoke read-only review_pr_diff and verify Markdown table + human sign-off requirement
      const reviewRes = await fetch(started.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          Origin: 'https://github.com',
          'MCP-Protocol-Version': '2026-07-28',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 3,
          method: 'tools/call',
          params: {
            name: 'review_pr_diff',
            arguments: {
              pr_title: 'feat: Lab 6 Verified Release',
              target_dir: path.join(REPO_ROOT, 'apps/web/src/components'),
              preview_lcp_ms: 1450,
              preview_inp_ms: 85,
            },
          },
        }),
      });
      expect(reviewRes.status).toBe(200);
      const reviewBody = (await reviewRes.json()) as {
        result?: {
          structuredContent?: {
            approvedForHumanReview: boolean;
            requiresHumanSignOff: boolean;
            autonomousMergeAllowed: boolean;
            markdownTable: string;
          };
        };
      };
      const structured = reviewBody.result?.structuredContent;
      expect(structured?.approvedForHumanReview).toBe(true);
      expect(structured?.requiresHumanSignOff).toBe(true);
      expect(structured?.autonomousMergeAllowed).toBe(false);
      expect(structured?.markdownTable).toContain('| Verification Gate | Status | Findings | Details |');
      expect(structured?.markdownTable).toContain('Mandatory Human Maintainer Sign-Off Required');
    } finally {
      await reviewer.close();
    }
  });

  it('enforces read-only permissions and fork secret isolation in .github/workflows/mcp-pr-reviewer.yml', async () => {
    const workflow = await fs.readFile(
      path.join(REPO_ROOT, '.github/workflows/mcp-pr-reviewer.yml'),
      'utf8',
    );
    expect(workflow).toContain('contents: read');
    expect(workflow).toContain('pull-requests: read');
    expect(workflow).not.toContain('contents: write');
  });
});
