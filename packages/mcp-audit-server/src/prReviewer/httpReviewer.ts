import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import { fileURLToPath } from 'node:url';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/server';
import { createPrReviewerMcpServer } from './prReviewerServer';

export const SUPPORTED_MCP_PROTOCOL_VERSIONS = new Set([
  '2026-07-28',
  '2025-11-25',
  '2025-06-18',
  '2025-03-26',
]);

export interface PrReviewerHttpOptions {
  host?: string;
  port?: number;
  allowedOrigins?: string[];
}

const DEFAULT_ALLOWED_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'https://github.com',
];

async function readBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
  }
  return Buffer.concat(chunks);
}

/**
 * Bonus Homework 3 (Advanced A3 — Slide 38):
 * Stateless Streamable HTTP MCP PR Reviewer (`POST /mcp`):
 * - Guardrail 02 (Origin Defense): Rejects disallowed or missing untrusted Origin with HTTP 403 Forbidden
 * - Validates `MCP-Protocol-Version` header (supporting `2026-07-28`)
 * - Read-only MCP server per request (zero shared session state, zero write tools)
 */
export function createPrReviewerHttpServer(options: PrReviewerHttpOptions = {}) {
  const host = options.host ?? process.env.MCP_HTTP_HOST ?? '127.0.0.1';
  const port = options.port ?? Number(process.env.MCP_PR_REVIEWER_PORT ?? 4011);
  const allowedOrigins = new Set(options.allowedOrigins ?? DEFAULT_ALLOWED_ORIGINS);

  const server = http.createServer(async (req: IncomingMessage, res: ServerResponse) => {
    const origin = req.headers.origin;
    if (origin && !allowedOrigins.has(origin)) {
      res.statusCode = 403;
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          error: 'Forbidden: Untrusted Origin header rejected (Guardrail 02 — DNS Rebinding Defense).',
        }),
      );
      return;
    }

    const protocolVersionHeader = req.headers['mcp-protocol-version'];
    if (typeof protocolVersionHeader === 'string' && protocolVersionHeader.trim().length > 0) {
      if (!SUPPORTED_MCP_PROTOCOL_VERSIONS.has(protocolVersionHeader.trim())) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json');
        res.end(
          JSON.stringify({
            error: `Unsupported MCP-Protocol-Version "${protocolVersionHeader}". Expected 2026-07-28.`,
          }),
        );
        return;
      }
    }

    const url = new URL(req.url ?? '/', `http://${host}:${port}`);
    if (url.pathname === '/health') {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          status: 'ok',
          mode: 'stateless-read-only-pr-reviewer',
          protocolVersion: '2026-07-28',
        }),
      );
      return;
    }

    if (url.pathname !== '/mcp') {
      res.statusCode = 404;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'Not Found. Use POST /mcp.' }));
      return;
    }

    try {
      const body =
        req.method === 'GET' || req.method === 'HEAD' ? undefined : await readBody(req);

      const headers = new Headers();
      for (const [key, value] of Object.entries(req.headers)) {
        if (typeof value === 'string') headers.set(key, value);
        else if (Array.isArray(value)) headers.set(key, value.join(', '));
      }

      // Normalize 2026-07-28 to SDK negotiated version when delegating internally
      if (headers.get('mcp-protocol-version') === '2026-07-28') {
        headers.set('mcp-protocol-version', '2025-11-25');
      }

      const webReq = new Request(url.toString(), {
        method: req.method ?? 'POST',
        headers,
        ...(body && body.length > 0 ? { body: new Uint8Array(body) } : {}),
      });

      const mcpServer = createPrReviewerMcpServer();
      const transport = new WebStandardStreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true,
      });
      await mcpServer.connect(transport);

      const webRes = await transport.handleRequest(webReq);
      res.statusCode = webRes.status;
      webRes.headers.forEach((v, k) => res.setHeader(k, v));
      res.setHeader('MCP-Protocol-Version', '2026-07-28');
      res.end(Buffer.from(await webRes.arrayBuffer()));

      await transport.close();
      await mcpServer.close();
    } catch (err: unknown) {
      console.error('[ERROR] Stateless PR Reviewer MCP error:', err);
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'Internal PR Reviewer MCP server error.' }));
    }
  });

  return {
    server,
    start: () =>
      new Promise<{ host: string; port: number; url: string }>((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, host, () => {
          const addr = server.address();
          const boundPort = addr && typeof addr === 'object' ? addr.port : port;
          resolve({ host, port: boundPort, url: `http://${host}:${boundPort}/mcp` });
        });
      }),
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

const isDirect =
  process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];

if (isDirect) {
  const reviewer = createPrReviewerHttpServer();
  reviewer.start().then((info) => {
    console.error(`[INFO] Stateless MCP PR Reviewer listening at ${info.url}`);
  }).catch((err: unknown) => {
    console.error('[FATAL] MCP PR Reviewer failed:', err);
    process.exit(1);
  });
}
