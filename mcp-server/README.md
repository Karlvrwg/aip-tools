# @aip/mcp-server

MCP server for the Agent Identity Protocol. Exposes AIP capabilities (payment cards, email aliases, OAuth tokens, Google session bridging, profile data, ZK proofs) as tools that Claude Code, Cursor, OpenClaw, ChatGPT, and any other MCP-compatible agent client can call.

## Install + use with Claude Code

```bash
# 1. Install + authenticate the CLI (one time)
npm install -g @aip/cli
aip auth login

# 2. Install the MCP server
npm install -g @aip/mcp-server

# 3. Wire into Claude Code
claude mcp add aip stdio "aip-mcp-server"
```

That's it. The server reads your refresh token from `~/.aip/credentials.json` (or `./.aip/credentials.json` per-project), refreshes access tokens as needed, and exposes 11 tools to the agent.

## Tools

| Tool | What it does |
|---|---|
| `aip_auth_whoami` | Confirms credential is live; returns owner DID. |
| `aip_task_start` | Opens a scoped task — caps + allowed origins + TTL. |
| `aip_task_end` | Closes the task. Always call when done. |
| `aip_task_status` | Polls task state (caps, spend, calls, revocation). |
| `aip_payment_request_card` | Issues a scoped Visa virtual card. |
| `aip_profile_get` | Returns user's name/email/address + signed attestation. |
| `aip_email_request_alias` | One-time-use email forwarding to user's mailbox. |
| `aip_oauth_request_token` | Fresh OAuth access token for connected provider (Google, GitHub, …). |
| `aip_google_session_request_cookies` | Short-lived Google session cookies for browser-agent Sign in with Google flows. |
| `aip_disclosure_request_proof` | Zero-knowledge proof of a user attribute. |
| `aip_audit_list` | Recent task audit. |

## Hosted mode (remote MCP)

Useful for cloud-deployed OpenClaw / browser-agent runtimes that can't spawn local subprocesses.

```bash
AIP_MCP_PORT=3401 npx @aip/mcp-server-http
# point your client at http://localhost:3401/mcp with
#   Authorization: Bearer <your aip_user_… refresh token>
```

In production we host this at `mcp.agentid.example`. The same auth applies.

## Configuration

| Env var | Effect |
|---|---|
| `AIP_TOKEN` | Refresh token. Overrides `~/.aip/credentials.json`. |
| `AIP_BACKEND_URL` | Backend base URL. Default `https://api.agentid.example`. |
| `AIP_MCP_PORT` | Port for the HTTP transport. Default 3401. |

## License

MIT
