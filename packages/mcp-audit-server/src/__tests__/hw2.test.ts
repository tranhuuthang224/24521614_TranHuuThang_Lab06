import * as fs from 'node:fs/promises';
import http from 'node:http';
import * as os from 'node:os';
import * as path from 'node:path';
import { InMemoryTransport } from '@modelcontextprotocol/server';
import { afterEach, describe, expect, it } from 'vitest';
import { createAuditMcpServer } from '../server';
import { QA_AGENT_MAX_STEPS, devQaAgent } from '../agent/qaAgent';

interface JsonRpcEnvelope {
  jsonrpc: '2.0';
  id: number;
  result?: {
    isError?: boolean;
    content?: Array<{ type: string; text?: string }>;
    structuredContent?: Record<string, unknown>;
    tools?: Array<{
      name: string;
      annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean };
    }>;
  };
}

async function sendMcpRequest(
  method: string,
  params: Record<string, unknown> = {},
): Promise<JsonRpcEnvelope['result']> {
  const server = createAuditMcpServer();
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);

  const responses: JsonRpcEnvelope[] = [];
  clientTransport.onmessage = (message) => {
    if ('id' in message && typeof message.id === 'number') {
      responses.push(message as unknown as JsonRpcEnvelope);
    }
  };
  await clientTransport.start();

  await clientTransport.send({
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: {
      protocolVersion: '2025-11-25',
      capabilities: {},
      clientInfo: { name: 'vitest-hw2-client', version: '1.0.0' },
    },
  });
  await clientTransport.send({
    jsonrpc: '2.0',
    method: 'notifications/initialized',
  });

  await clientTransport.send({
    jsonrpc: '2.0',
    id: 2,
    method,
    params,
  });

  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    const match = responses.find((r) => r.id === 2);
    if (match) {
      await clientTransport.close();
      await server.close();
      return match.result;
    }
    await new Promise((r) => setTimeout(r, 20));
  }

  await clientTransport.close();
  await server.close();
  throw new Error(`Timed out waiting for MCP response: ${method}`);
}

describe('Homework 2 — 3-Tool MCP Dev-Agent & Live Playwright WCAG Audit', () => {
  const tempDirs: string[] = [];
  const openServers: http.Server[] = [];

  afterEach(async () => {
    for (const dir of tempDirs.splice(0)) {
      await fs.rm(dir, { recursive: true, force: true });
    }
    for (const srv of openServers.splice(0)) {
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });

  it('registers all 3 HW2 tools with exact readOnlyHint safety annotations', async () => {
    const listResult = await sendMcpRequest('tools/list');
    const tools = listResult?.tools ?? [];

    const scanSecrets = tools.find((t) => t.name === 'scan_env_secrets');
    const auditRoute = tools.find((t) => t.name === 'audit_wcag_route');
    const proposePatch = tools.find((t) => t.name === 'propose_a11y_patch');

    expect(scanSecrets?.annotations?.readOnlyHint).toBe(true);
    expect(auditRoute?.annotations?.readOnlyHint).toBe(true);
    expect(proposePatch?.annotations?.readOnlyHint).toBe(false);
    expect(proposePatch?.annotations?.destructiveHint).toBe(true);
  });

  it('executes audit_wcag_route via real headless Playwright Chromium against clean and broken DOM routes', async () => {
    const fixtureServer = http.createServer((req, res) => {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      if (req.url === '/clean') {
        res.end(`<!doctype html><html lang="en"><body>
          <main>
            <h1>Accessible Evidence Hub</h1>
            <h2>Verified Summary</h2>
            <label for="note">Evidence Note</label>
            <input id="note" type="text" />
            <img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="Verified telemetry chart" />
            <button type="button" style="min-height:44px;min-width:44px;">Verify Evidence</button>
          </main>
        </body></html>`);
        return;
      }

      res.end(`<!doctype html><html lang="en"><body>
        <h1>Broken Page</h1>
        <h4>Skipped Heading Level</h4>
        <center><input type="text" /></center>
        <img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" />
        <button type="button"></button>
      </body></html>`);
    });

    await new Promise<void>((resolve) => fixtureServer.listen(0, '127.0.0.1', () => resolve()));
    openServers.push(fixtureServer);
    const addr = fixtureServer.address();
    const port = addr && typeof addr === 'object' ? addr.port : 0;

    const cleanResult = await sendMcpRequest('tools/call', {
      name: 'audit_wcag_route',
      arguments: { url: `http://127.0.0.1:${port}/clean` },
    });
    expect(cleanResult?.isError).not.toBe(true);
    expect(cleanResult?.structuredContent?.clean).toBe(true);
    expect(cleanResult?.structuredContent?.violationCount).toBe(0);

    const brokenResult = await sendMcpRequest('tools/call', {
      name: 'audit_wcag_route',
      arguments: { url: `http://127.0.0.1:${port}/broken` },
    });
    expect(brokenResult?.isError).toBe(true);
    expect(brokenResult?.structuredContent?.clean).toBe(false);
    expect(Number(brokenResult?.structuredContent?.violationCount)).toBeGreaterThanOrEqual(4);
  }, 25_000);

  it('propose_a11y_patch returns a unified diff without mutating disk until explicit human approval', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'lab6-hw2-patch-'));
    tempDirs.push(tmpDir);
    const filePath = path.join(tmpDir, 'ButtonSample.tsx');
    const original = `export const Btn = () => <button type="button"><svg /></button>;\n`;
    await fs.writeFile(filePath, original, 'utf8');

    // Dry-run proposal without userApproved -> file MUST remain untouched
    const dryRun = await sendMcpRequest('tools/call', {
      name: 'propose_a11y_patch',
      arguments: {
        filePath,
        targetSnippet: '<button type="button"><svg /></button>',
        replacementSnippet: '<button type="button" aria-label="Verify evidence"><svg aria-hidden="true" /></button>',
        rationale: 'Add descriptive aria-label to icon-only button for WCAG 2.2 AA.',
        userApproved: false,
      },
    });
    expect(dryRun?.structuredContent?.applied).toBe(false);
    expect(dryRun?.structuredContent?.requiresUserApproval).toBe(true);
    expect(String(dryRun?.structuredContent?.unifiedDiff)).toContain('@@ -1,1 +1,1 @@');
    expect(await fs.readFile(filePath, 'utf8')).toBe(original);

    // Explicit human approval -> patch applies cleanly
    const approved = await sendMcpRequest('tools/call', {
      name: 'propose_a11y_patch',
      arguments: {
        filePath,
        targetSnippet: '<button type="button"><svg /></button>',
        replacementSnippet: '<button type="button" aria-label="Verify evidence"><svg aria-hidden="true" /></button>',
        rationale: 'Add descriptive aria-label to icon-only button for WCAG 2.2 AA.',
        userApproved: true,
      },
    });
    expect(approved?.structuredContent?.applied).toBe(true);
    expect(await fs.readFile(filePath, 'utf8')).toContain('aria-label="Verify evidence"');
  });

  it('enforces bounded ToolLoopAgent (stopWhen: isStepCount(15)) and HITL toolApproval on propose_a11y_patch', () => {
    expect(QA_AGENT_MAX_STEPS).toBe(15);
    expect(devQaAgent.settings.stopWhen).toBeDefined();
    expect(devQaAgent.settings.toolApproval).toEqual({
      propose_a11y_patch: 'user-approval',
    });
  });
});
