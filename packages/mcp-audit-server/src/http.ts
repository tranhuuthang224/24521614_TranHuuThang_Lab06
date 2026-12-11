import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import { fileURLToPath } from 'node:url';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/server';
import { createAuditMcpServer } from './server';

export interface McpHttpServerOptions {
  host?: string;
  port?: number;
  allowedOrigins?: string[];
}

const DEFAULT_ALLOWED_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4010',
  'http://127.0.0.1:4010',
];

async function readBodyBuffer(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
  }
  return Buffer.concat(chunks);
}

/**
 * Exercise 2.1 Streamable HTTP Transport Security (Slides 13 & 26):
 * - Binds strictly to loopback `127.0.0.1`
 * - Enforces strict HTTP `Origin` header validation (returns HTTP 403 Forbidden on untrusted origin)
 * - Uses stateless MCP v2 `WebStandardStreamableHTTPServerTransport`
 */
export function createMcpHttpServer(options: McpHttpServerOptions = {}): {
  server: http.Server;
  host: string;
  port: number;
  start: () => Promise<{ host: string; port: number; url: string }>;
  close: () => Promise<void>;
} {
  const host = options.host ?? process.env.MCP_HTTP_HOST ?? '127.0.0.1';
  if (host !== '127.0.0.1' && host !== 'localhost') {
    throw new Error(
      `Security violation: Local MCP Streamable HTTP server must bind to 127.0.0.1, received "${host}".`,
    );
  }

  const port = options.port ?? Number(process.env.MCP_HTTP_PORT ?? 4010);
  const allowedOrigins = new Set(
    options.allowedOrigins ??
      (process.env.MCP_ALLOWED_ORIGINS
        ? process.env.MCP_ALLOWED_ORIGINS.split(',').map((o) => o.trim())
        : DEFAULT_ALLOWED_ORIGINS),
  );

  const httpServer = http.createServer(
    async (req: IncomingMessage, res: ServerResponse) => {
      const origin = req.headers.origin;
      if (origin && !allowedOrigins.has(origin)) {
        res.statusCode = 403;
        res.setHeader('Content-Type', 'application/json');
        res.end(
          JSON.stringify({
            error: 'Forbidden: Untrusted Origin header rejected (DNS rebinding protection).',
          }),
        );
        return;
      }

      const url = new URL(req.url ?? '/', `http://${host}:${port}`);
      if (url.pathname === '/health') {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ status: 'ok', transport: 'streamable-http', host }));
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
          req.method === 'GET' || req.method === 'HEAD'
            ? undefined
            : await readBodyBuffer(req);

        const headers = new Headers();
        for (const [key, value] of Object.entries(req.headers)) {
          if (typeof value === 'string') {
            headers.set(key, value);
          } else if (Array.isArray(value)) {
            headers.set(key, value.join(', '));
          }
        }

        const webRequest = new Request(url.toString(), {
          method: req.method ?? 'POST',
          headers,
          ...(body && body.length > 0 ? { body: new Uint8Array(body) } : {}),
        });

        const mcpServer = createAuditMcpServer();
        const transport = new WebStandardStreamableHTTPServerTransport({
          sessionIdGenerator: undefined,
          enableJsonResponse: true,
        });
        await mcpServer.connect(transport);

        const webResponse = await transport.handleRequest(webRequest);
        res.statusCode = webResponse.status;
        webResponse.headers.forEach((value, key) => {
          res.setHeader(key, value);
        });
        const responseBytes = Buffer.from(await webResponse.arrayBuffer());
        res.end(responseBytes);

        await transport.close();
        await mcpServer.close();
      } catch (err: unknown) {
        console.error('[ERROR] Streamable HTTP MCP handler error:', err);
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Internal MCP HTTP server error.' }));
      }
    },
  );

  return {
    server: httpServer,
    host,
    port,
    start: () =>
      new Promise((resolve, reject) => {
        httpServer.once('error', reject);
        httpServer.listen(port, host, () => {
          const address = httpServer.address();
          const boundPort =
            address && typeof address === 'object' ? address.port : port;
          console.error(
            `[INFO] mcp-audit-server Streamable HTTP listening strictly on http://${host}:${boundPort}/mcp`,
          );
          resolve({
            host,
            port: boundPort,
            url: `http://${host}:${boundPort}/mcp`,
          });
        });
      }),
    close: () =>
      new Promise((resolve, reject) => {
        httpServer.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

const isDirectExecution =
  process.argv[1] !== undefined &&
  fileURLToPath(import.meta.url) === process.argv[1];

if (isDirectExecution) {
  const instance = createMcpHttpServer();
  instance.start().catch((err: unknown) => {
    console.error('[FATAL] Failed to start Streamable HTTP MCP server:', err);
    process.exit(1);
  });
}
