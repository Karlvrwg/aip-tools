# aip-tools

Three packages that let any MCP-compatible agent — Claude Code, Cursor, OpenClaw, Codex CLI, Gemini CLI, ChatGPT, Antigravity IDE — take actions on the open web through the [Agent Identity Protocol](https://agentid.example).

| Package | What it is | Install |
|---|---|---|
| [`@aip/cli`](./cli) | Auth + credential management. `aip auth login` → device-grant flow → refresh token saved at `~/.aip/credentials.json`. | `npm install -g @aip/cli` |
| [`@aip/mcp-server`](./mcp-server) | MCP server exposing 11 capability tools (`aip_payment_request_card`, `aip_google_session_request_cookies`, …). Stdio + Streamable HTTP transports. | `npm install -g @aip/mcp-server` |
| [`skill/`](./skill) | The Anthropic Agent Skill bundle (`SKILL.md` + plugin manifest). Drop into any platform that follows the open Agent Skills standard. | `claude marketplace add aip https://aip.dev/marketplace.json` |

## Quick start (Claude Code)

```bash
npm install -g @aip/cli @aip/mcp-server
aip auth login
claude marketplace add aip https://aip.dev/marketplace.json
claude plugin install aip-skill
```

That's it. The agent now has the AIP capability tool set; ask it to buy something, sign up for a service, or sign in with Google and it'll route through your AIP wallet.

## Architecture

```
┌──────────────────┐  stdio   ┌──────────────────┐  HTTPS   ┌──────────────────┐
│  Claude Code /   │ ───────▶ │ @aip/mcp-server  │ ───────▶ │  AIP backend     │
│  Cursor /        │   MCP    │ (subprocess)     │  Bearer  │  (this repo:     │
│  OpenClaw /      │ ◀─────── │                  │ ◀─────── │   DID-Backend)   │
│  ChatGPT / …     │  tools   │                  │  JSON    │                  │
└──────────────────┘          └────┬─────────────┘          └──────────────────┘
                                   │ reads
                                   ▼
                         ~/.aip/credentials.json
                          (written by `aip auth login`)
```

For hosted MCP (cloud agents that can't spawn subprocesses), the same server is at `mcp.agentid.example` over Streamable HTTP, with the user's refresh token in the `Authorization: Bearer` header.

## License

MIT
