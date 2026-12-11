import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { InMemoryTransport } from '@modelcontextprotocol/server';
import { afterEach, describe, expect, it } from 'vitest';
import { createAuditMcpServer } from '../server';
import { createMcpHttpServer } from '../http';
import { QA_AGENT_MAX_STEPS, qaAgent } from '../agent/qaAgent';

const THIS_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(THIS_DIR, '../../../..');

interface JsonRpcResultEnvelope {
  jsonrpc: '2.0';
  id: number;
  result?: {
    isError?: boolean;
    content?: Array<{ type: string; text?: string }>;
    structuredContent?: Record<string, unknown>;
    tools?: Array<{ name: string }>;
  };
}

async function callMcpToolOverInMemory(
  toolName: string,
  args: Record<string, unknown>,
): Promise<JsonRpcResultEnvelope['result']> {
  const server = createAuditMcpServer();
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);

  const responses: JsonRpcResultEnvelope[] = [];
  clientTransport.onmessage = (message) => {
    if ('id' in message && typeof message.id === 'number') {
      responses.push(message as unknown as JsonRpcResultEnvelope);
    }
  };
  await clientTransport.start();

  // MCP initialize handshake
  await clientTransport.send({
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: {
      protocolVersion: '2025-11-25',
      capabilities: {},
      clientInfo: { name: 'vitest-mcp-client', version: '1.0.0' },
    },
  });
  await clientTransport.send({
    jsonrpc: '2.0',
    method: 'notifications/initialized',
  });

  await clientTransport.send({
    jsonrpc: '2.0',
    id: 2,
    method: 'tools/call',
    params: {
      name: toolName,
      arguments: args,
    },
  });

  // Wait briefly for async tool handler response
  const deadline = Date.now() + 3000;
  while (Date.now() < deadline) {
    const match = responses.find((r) => r.id === 2);
    if (match) {
      await clientTransport.close();
      await server.close();
      return match.result;
    }
    await new Promise((r) => setTimeout(r, 15));
  }

  await clientTransport.close();
  await server.close();
  throw new Error(`Timed out waiting for MCP tool response: ${toolName}`);
}

describe('Sprint 3 — Exercises 2.1, 2.2 & 3.1 Custom MCP Server v2 & Bounded ToolLoopAgent', () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    for (const dir of tempDirs.splice(0)) {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });

  it('passes check_env_leaks and audit_wcag_buttons cleanly against our production apps/web and apps/api code', async () => {
    const webLeaks = await callMcpToolOverInMemory('check_env_leaks', {
      dir: path.join(REPO_ROOT, 'apps/web/src'),
    });
    expect(webLeaks?.isError).not.toBe(true);
    expect(webLeaks?.structuredContent?.clean).toBe(true);
    expect(webLeaks?.structuredContent?.leakCount).toBe(0);

    const apiLeaks = await callMcpToolOverInMemory('check_env_leaks', {
      dir: path.join(REPO_ROOT, 'apps/api/src'),
    });
    expect(apiLeaks?.isError).not.toBe(true);
    expect(apiLeaks?.structuredContent?.clean).toBe(true);

    const wcagAudit = await callMcpToolOverInMemory('audit_wcag_buttons', {
      dir: path.join(REPO_ROOT, 'apps/web/src/components'),
    });
    expect(wcagAudit?.isError).not.toBe(true);
    expect(wcagAudit?.structuredContent?.clean).toBe(true);
    expect(wcagAudit?.structuredContent?.violationCount).toBe(0);
  });

  it('detects deliberately planted secrets and dead Heroku URLs returning structured JSON-RPC error (isError: true)', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'lab6-leak-test-'));
    tempDirs.push(tmpDir);

    const plantedFirebaseKey = ['AIza', 'SyD7x9K2mN4pQ8vR1wT3yU5zA6bC8dE0fG2hJ'].join('');
    await fs.writeFile(
      path.join(tmpDir, 'badConfig.ts'),
      `export const key = "${plantedFirebaseKey}";\nexport const api = "https://legacy-demo-app.herokuapp.com/posts";\n`,
      'utf8',
    );

    const result = await callMcpToolOverInMemory('check_env_leaks', { dir: tmpDir });
    expect(result?.isError).toBe(true);
    expect(result?.structuredContent?.clean).toBe(false);
    expect(Number(result?.structuredContent?.leakCount)).toBeGreaterThanOrEqual(2);
  });

  it('detects deliberately planted clickable <div> and unlabeled <button> returning isError: true and structuredContent', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'lab6-wcag-test-'));
    tempDirs.push(tmpDir);

    await fs.writeFile(
      path.join(tmpDir, 'BadWidget.tsx'),
      `export const BadWidget = () => (
        <center>
          <div className="post__option" onClick={() => {}}>Like</div>
          <button type="button"><svg><path d="M0 0" /></svg></button>
        </center>
      );\n`,
      'utf8',
    );

    const result = await callMcpToolOverInMemory('audit_wcag_buttons', { dir: tmpDir });
    expect(result?.isError).toBe(true);
    expect(result?.structuredContent?.clean).toBe(false);
    expect(Number(result?.structuredContent?.violationCount)).toBeGreaterThanOrEqual(3);
  });

  it('enforces Streamable HTTP 127.0.0.1 loopback binding and rejects untrusted Origin headers with HTTP 403', async () => {
    expect(() => createMcpHttpServer({ host: '0.0.0.0', port: 0 })).toThrow(/127\.0\.0\.1/);

    const httpMcp = createMcpHttpServer({
      host: '127.0.0.1',
      port: 0,
      allowedOrigins: ['http://localhost:5173'],
    });
    const started = await httpMcp.start();
    try {
      const evilRes = await fetch(started.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          Origin: 'https://malicious-attacker.example',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/list',
        }),
      });
      expect(evilRes.status).toBe(403);

      const okRes = await fetch(started.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          Origin: 'http://localhost:5173',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'initialize',
          params: {
            protocolVersion: '2025-11-25',
            capabilities: {},
            clientInfo: { name: 'vitest-http-client', version: '1.0.0' },
          },
        }),
      });
      expect(okRes.status).toBe(200);
    } finally {
      await httpMcp.close();
    }
  });

  it('configures ToolLoopAgent with bounded stopWhen <= 20 and mandatory user-approval HITL gate on applyPatch', () => {
    expect(QA_AGENT_MAX_STEPS).toBeLessThanOrEqual(20);
    expect(qaAgent.settings.stopWhen).toBeDefined();
    expect(qaAgent.settings.toolApproval).toEqual({
      applyPatch: 'user-approval',
    });
  });

  it('enforces stderr-only logging in stdio MCP entrypoint (zero console.log on stdout)', async () => {
    const stdioSource = await fs.readFile(path.join(THIS_DIR, '../stdio.ts'), 'utf8');
    const serverSource = await fs.readFile(path.join(THIS_DIR, '../server.ts'), 'utf8');
    expect(stdioSource).not.toMatch(/\bconsole\.log\s*\(/);
    expect(serverSource).not.toMatch(/\bconsole\.log\s*\(/);
  });
});
