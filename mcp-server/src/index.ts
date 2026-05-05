#!/usr/bin/env node
/**
 * Stdio entry point for the AIP MCP server.
 *
 *   $ npx @aip/mcp-server
 *
 * Most clients (Claude Code, Cursor, OpenClaw) spawn this as a
 * subprocess and talk to it over stdin/stdout. For hosted/remote use,
 * see ./http.ts.
 */

import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { buildAipMcpServer } from "./server.js";

async function main() {
  const server = buildAipMcpServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  // The SDK's stdio transport runs until stdin closes. No further work.
}

main().catch((err) => {
  process.stderr.write(`AIP MCP server failed to start: ${String(err)}\n`);
  process.exit(1);
});
