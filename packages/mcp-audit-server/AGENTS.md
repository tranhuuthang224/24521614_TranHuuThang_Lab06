# AGENTS.md — MCP Audit Server Scoped Rules (`packages/mcp-audit-server`)

> Localized AAIF governance directives for `packages/mcp-audit-server` (takes precedence over root `AGENTS.md` for MCP v2 server & ToolLoopAgent modules).

## Mandatory Protocol & Safety Contracts (MCP Spec 2026-07-28)

1. **MCP v2 Split SDK Only**: Exclusively import from `@modelcontextprotocol/server` and register tools via `server.registerTool(name, { description, inputSchema, outputSchema, annotations }, handler)`. Never use deprecated v1 `@modelcontextprotocol/sdk` `server.tool(...)` or `SSEServerTransport`.
2. **Stdio Channel Isolation**: NEVER write logs, diagnostics, or debug text to `stdout` (`console.log` is strictly forbidden in stdio entrypoints). Route all diagnostic logging strictly to `console.error(...)` (`stderr`).
3. **Streamable HTTP Origin Defense**: Bind local HTTP MCP servers strictly to `127.0.0.1` and validate the HTTP `Origin` header on every request, rejecting disallowed origins with `HTTP 403 Forbidden`.
4. **Structured Output & Error Protocol**: Every tool MUST define an explicit Zod v4 `outputSchema`, return MCP-compliant `structuredContent`, and report recoverable defects/validation failures with `{ isError: true, content: [...] }` instead of throwing uncaught exceptions.
5. **Bounded Autonomous Loops & HITL Approval**: Every `ToolLoopAgent` MUST specify an explicit `stopWhen` ceiling (`<= 20` steps) and enforce Human-in-the-Loop approval (`needsApproval: true` / `toolApproval`) on any file-mutating tool (`applyPatch`).
