# @aip/cli

The Agent Identity Protocol CLI — connect Claude Code, Cursor, OpenClaw, and any MCP client to your AIP account.

## Install

```bash
npm install -g @aip/cli
```

## Quick start

```bash
aip auth login
# → Opens a browser to https://aip.dev/cli/auth?code=ABCD-EFGH
# → Approve in the browser, then return to your terminal
# → Credential stored at ~/.aip/credentials.json (mode 0600)

aip auth status
# ✓ Authenticated
#   Owner DID:   did:web:agentid.example:users:user_abc
#   Backend:     https://api.agentid.example
#   Source:      global
```

## Per-project credentials

For repos where you want a different identity (e.g. a sandbox account):

```bash
cd ~/projects/my-app
aip auth login --project
# → stored at ./.aip/credentials.json
# → takes precedence over global when commands run in this directory
```

## Logout

```bash
aip auth logout            # remove global + project credentials, revoke remote
aip auth logout --project  # remove only ./.aip/credentials.json
aip auth logout --keep-remote  # remove local file but don't revoke server-side
```

## Lookup precedence

1. `AIP_TOKEN` environment variable (useful in CI)
2. `./.aip/credentials.json` (per-project)
3. `~/.aip/credentials.json` (global)

## What this does NOT do

This CLI just manages credentials. The actual capabilities (payment cards, email aliases, OAuth tokens, Google session bridging, profile data, ZK proofs) are exposed through the companion MCP server. Install it alongside:

```bash
npm install -g @aip/mcp-server
# then in Claude Code:
claude mcp add aip stdio "npx @aip/mcp-server"
```

Or install the all-in-one skill bundle:

```bash
claude marketplace add aip https://aip.dev/marketplace.json
claude plugin install aip-skill
```

## License

MIT
