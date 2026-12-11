import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { createAuditMcpServer } from './server';

/**
 * Stdio Entrypoint (MCP 2026-07-28):
 * stdout carries EXCLUSIVELY JSON-RPC frames. All runtime logs go to stderr.
 */
async function main(): Promise<void> {
  const server = createAuditMcpServer();
  const transport = new StdioServerTransport();
  console.error('[INFO] mcp-audit-server v2.0.0 starting over StdioServerTransport...');
  await server.connect(transport);
  console.error('[INFO] mcp-audit-server connected and awaiting JSON-RPC requests.');
}

main().catch((err: unknown) => {
  console.error('[FATAL] mcp-audit-server failed to start:', err);
  process.exit(1);
});
