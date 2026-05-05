import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { AipClient } from "./aip-client.js";

/**
 * Build the AIP MCP server. Tools mirror the backend's /api/v1/agent/*
 * surface 1:1 with light wrapping so the agent gets concise, structured
 * results.
 *
 * Tool naming follows the convention `aip_<group>_<verb>` (snake_case)
 * because Claude / Cursor / OpenClaw all prefer underscored tool names.
 *
 * All tools require an active task (returned by `aip_task_start`)
 * EXCEPT auth-status / whoami / task lifecycle / audit.
 */
export function buildAipMcpServer(): McpServer {
  const server = new McpServer({
    name: "aip",
    version: "0.1.0",
  });

  let client: AipClient | null = null;
  function getClient(): AipClient {
    if (!client) client = new AipClient();
    return client;
  }

  // ---------- whoami ----------
  server.tool(
    "aip_auth_whoami",
    "Return the authenticated AIP user's DID + display name. Use this once at the start of any agent session to confirm the credential is live.",
    {},
    async () => {
      const w = await getClient().whoami();
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(w, null, 2),
          },
        ],
      };
    },
  );

  // ---------- task.start ----------
  server.tool(
    "aip_task_start",
    "Open a scoped agent task. Every capability call must be tied to an active task. The task summary is shown to the user in their AIP audit log; caps are hard limits enforced server-side.",
    {
      summary: z
        .string()
        .min(3)
        .max(200)
        .describe("One-line plain-English description of what this task will do."),
      paymentCapMinor: z
        .number()
        .int()
        .nonnegative()
        .optional()
        .describe(
          "Maximum total spend across all payment.requestCard calls in this task, in minor units (cents). Omit for non-spending tasks.",
        ),
      paymentCurrency: z.string().optional().default("USD"),
      allowedOrigins: z
        .array(z.string())
        .optional()
        .describe("Origins (hostnames) the task is permitted to act against. Empty = any."),
      maxCapabilityCalls: z.number().int().positive().optional(),
      ttlSeconds: z
        .number()
        .int()
        .positive()
        .optional()
        .describe("How long the task should remain active. Default 1h."),
      clientHint: z.string().optional().describe("e.g. claude-code, openclaw."),
    },
    async (input) => {
      const r = await getClient().call<{ task: unknown }>(
        "POST",
        "/api/v1/agent/task/start",
        {
          summary: input.summary,
          caps: {
            paymentCapMinor: input.paymentCapMinor,
            paymentCurrency: input.paymentCurrency,
            allowedOrigins: input.allowedOrigins,
            maxCapabilityCalls: input.maxCapabilityCalls,
          },
          ttlSeconds: input.ttlSeconds,
          clientHint: input.clientHint,
        },
      );
      return { content: [{ type: "text", text: JSON.stringify(r.task, null, 2) }] };
    },
  );

  // ---------- task.end ----------
  server.tool(
    "aip_task_end",
    "Close an agent task. Marks it completed (or killed) and prevents any further capability calls under it. Always call this when you're done.",
    {
      taskId: z.string(),
      kind: z.enum(["completed", "killed"]).optional().default("completed"),
    },
    async (input) => {
      const r = await getClient().call<{ task: unknown }>(
        "POST",
        "/api/v1/agent/task/end",
        input,
      );
      return { content: [{ type: "text", text: JSON.stringify(r.task, null, 2) }] };
    },
  );

  // ---------- task.status ----------
  server.tool(
    "aip_task_status",
    "Get the current status of a task: caps, spend, calls, expiry, and whether the user has revoked it from iOS.",
    { taskId: z.string() },
    async ({ taskId }) => {
      const r = await getClient().call<{ task: unknown }>(
        "GET",
        `/api/v1/agent/task/${encodeURIComponent(taskId)}`,
      );
      return { content: [{ type: "text", text: JSON.stringify(r.task, null, 2) }] };
    },
  );

  // ---------- payment.requestCard ----------
  server.tool(
    "aip_payment_request_card",
    "Request a scoped, time-bound virtual card the agent can use to pay any merchant that accepts Visa. The card is single-use logically (re-issue per transaction). Returns PAN/exp/cvc the agent types into checkout forms.",
    {
      taskId: z.string().describe("Active task id from aip_task_start."),
      capMinor: z
        .number()
        .int()
        .positive()
        .describe("Maximum spend on this card, in minor units (cents)."),
      currency: z.string().optional().default("USD"),
      mccAllowlist: z
        .array(z.string())
        .optional()
        .describe("Merchant Category Codes (Stripe Issuing format)."),
      geoAllowlist: z
        .array(z.string())
        .optional()
        .describe("ISO country codes."),
      ttlSeconds: z.number().int().positive().optional().default(600),
      origin: z
        .string()
        .optional()
        .describe("Origin where the agent intends to use this card. Checked against task caps."),
    },
    async (input) => {
      const r = await getClient().call("POST", "/api/v1/agent/capability/payment/request-card", input);
      return { content: [{ type: "text", text: JSON.stringify(r, null, 2) }] };
    },
  );

  // ---------- profile.get ----------
  server.tool(
    "aip_profile_get",
    "Fetch the AIP user's profile fields (name, email, address, etc.) along with a signed attestation. Agent types these into the destination site's forms.",
    {
      taskId: z.string(),
      fields: z
        .array(z.enum(["name", "email", "address"]))
        .optional()
        .default(["name", "email", "address"]),
      origin: z.string().optional(),
    },
    async (input) => {
      const r = await getClient().call("POST", "/api/v1/agent/capability/profile/get", input);
      return { content: [{ type: "text", text: JSON.stringify(r, null, 2) }] };
    },
  );

  // ---------- email.requestAlias ----------
  server.tool(
    "aip_email_request_alias",
    "Request a one-time-use email alias the agent can use to register accounts on the user's behalf. Mail forwards to the user, tagged with the originating site so they can revoke selectively.",
    {
      taskId: z.string(),
      forSite: z
        .string()
        .describe("Hostname of the site the alias will be used at."),
      ttlSeconds: z.number().int().positive().optional(),
    },
    async (input) => {
      const r = await getClient().call(
        "POST",
        "/api/v1/agent/capability/email/request-alias",
        input,
      );
      return { content: [{ type: "text", text: JSON.stringify(r, null, 2) }] };
    },
  );

  // ---------- oauth.requestToken ----------
  server.tool(
    "aip_oauth_request_token",
    "Mint a fresh OAuth access token for one of the user's connected providers (google, github, microsoft, apple), scoped to whatever the agent declares it needs. Use this for direct API access (Gmail send, Drive read, etc.) — NOT for site-side Sign in with Google flows.",
    {
      taskId: z.string(),
      provider: z.enum(["google", "github", "microsoft", "apple"]),
      scopes: z.array(z.string()).optional().default([]),
      ttlSeconds: z.number().int().positive().optional().default(3600),
    },
    async (input) => {
      const r = await getClient().call(
        "POST",
        "/api/v1/agent/capability/oauth/request-token",
        input,
      );
      return { content: [{ type: "text", text: JSON.stringify(r, null, 2) }] };
    },
  );

  // ---------- googleSession.requestCookies ----------
  server.tool(
    "aip_google_session_request_cookies",
    "Request a short-lived projection of the user's Google session cookies. The agent injects these into a Browserbase / Stagehand / Computer Use sandboxed browser before clicking Sign in with Google on a destination site, so the OAuth dance completes without a password prompt.",
    {
      taskId: z.string(),
      origins: z
        .array(z.string())
        .describe("Hostnames where Sign in with Google will be triggered."),
      ttlSeconds: z.number().int().positive().optional().default(600),
    },
    async (input) => {
      const r = await getClient().call(
        "POST",
        "/api/v1/agent/capability/google-session/request-cookies",
        input,
      );
      return { content: [{ type: "text", text: JSON.stringify(r, null, 2) }] };
    },
  );

  // ---------- disclosure.requestProof ----------
  server.tool(
    "aip_disclosure_request_proof",
    "Request a zero-knowledge proof of a single user attribute (over18, residentDE, etc.) without disclosing the underlying eID payload. Use when a destination site asks for verification but you don't want to share the raw value.",
    {
      taskId: z.string(),
      claim: z.string().describe("Claim name, e.g. 'over18' or 'residentDE'."),
    },
    async (input) => {
      const r = await getClient().call(
        "POST",
        "/api/v1/agent/capability/disclosure/request-proof",
        input,
      );
      return { content: [{ type: "text", text: JSON.stringify(r, null, 2) }] };
    },
  );

  // ---------- audit.list ----------
  server.tool(
    "aip_audit_list",
    "List recent agent tasks with their spend totals and status. Useful for end-of-session summaries.",
    {
      limit: z.number().int().positive().max(200).optional().default(50),
      taskId: z.string().optional(),
    },
    async ({ limit, taskId }) => {
      const params = new URLSearchParams();
      params.set("limit", String(limit));
      if (taskId) params.set("taskId", taskId);
      const r = await getClient().call(
        "GET",
        `/api/v1/agent/audit?${params.toString()}`,
      );
      return { content: [{ type: "text", text: JSON.stringify(r, null, 2) }] };
    },
  );

  return server;
}
