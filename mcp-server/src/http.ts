#!/usr/bin/env node
/**
 * Streamable-HTTP entry point for the AIP MCP server.
 *
 *   AIP_MCP_PORT=3401 npx @aip/mcp-server-http
 *
 * Hosted at mcp.agentid.example for clients that can't run a local
 * subprocess (e.g. cloud-deployed OpenClaw, Vercel Functions agents).
 *
 * Auth model: clients pass `Authorization: Bearer aip_user_…` in the
 * HTTP request — the same refresh token saved by `aip auth login`. The
 * MCP server treats each connection as a per-user session.
 */

import * as http from "node:http";
import { randomUUID } from "node:crypto";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { buildAipMcpServer } from "./server.js";

const PORT = parseInt(process.env.AIP_MCP_PORT ?? "3401", 10);

interface Session {
  transport: StreamableHTTPServerTransport;
  refreshToken: string;
}
const sessions = new Map<string, Session>();

const server = http.createServer(async (req, res) => {
  if (req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ status: "ok", service: "aip-mcp-server" }));
    return;
  }

  if (req.url !== "/mcp") {
    res.writeHead(404).end();
    return;
  }

  const auth = req.headers.authorization;
  if (!auth?.toLowerCase().startsWith("bearer ")) {
    res.writeHead(401, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "missing-bearer" }));
    return;
  }
  const refreshToken = auth.slice("bearer ".length).trim();

  const sessionIdHeader = req.headers["mcp-session-id"];
  const sessionId =
    typeof sessionIdHeader === "string" ? sessionIdHeader : undefined;

  let session = sessionId ? sessions.get(sessionId) : undefined;
  if (!session) {
    // New session: stand up an MCP server with credentials sourced from
    // this connection's bearer token (overrides credentials.ts file
    // lookup since AIP_TOKEN takes precedence).
    process.env.AIP_TOKEN = refreshToken;
    const mcp = buildAipMcpServer();
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: () => randomUUID(),
      onsessioninitialized: (id) => {
        sessions.set(id, { transport, refreshToken });
      },
    });
    transport.onclose = () => {
      if (transport.sessionId) sessions.delete(transport.sessionId);
    };
    await mcp.connect(transport);
    session = { transport, refreshToken };
  }

  await session.transport.handleRequest(req, res);
});

server.listen(PORT, () => {
  process.stdout.write(`AIP MCP server (Streamable HTTP) listening on :${PORT}\n`);
});
