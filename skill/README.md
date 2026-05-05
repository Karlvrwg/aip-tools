# AIP Skill — Agent Identity Protocol

A skill that lets a coding or browser agent (Claude Code, Cursor, OpenClaw, Codex CLI, ChatGPT) take actions on the open web on the user's behalf — pay for things, sign up for accounts, share profile data, sign in with Google — through scoped, audited, revocable AIP capabilities.

## Install — Claude Code

```bash
# 1. Install + authenticate the AIP CLI
npm install -g @aip/cli
aip auth login

# 2. Install the AIP skill via Anthropic's marketplace
claude marketplace add aip https://aip.dev/marketplace.json
claude plugin install aip-skill
```

## Install — manual

Drop the `SKILL.md` and `aip-mcp-server` invocation into your skills folder:

```bash
mkdir -p ~/.claude/skills/aip
cp SKILL.md ~/.claude/skills/aip/

# Wire the MCP server
claude mcp add aip stdio "npx -y @aip/mcp-server"
```

Or for ChatGPT / Codex CLI / Gemini CLI / OpenClaw / Antigravity IDE — drop the `SKILL.md` into their respective skill directory. The same `SKILL.md` works in all platforms that follow the open Agent Skills standard.

## What you get

11 tools for the agent:

- `aip_auth_whoami`
- `aip_task_start` · `aip_task_end` · `aip_task_status`
- `aip_payment_request_card`
- `aip_profile_get`
- `aip_email_request_alias`
- `aip_oauth_request_token`
- `aip_google_session_request_cookies`
- `aip_disclosure_request_proof`
- `aip_audit_list`

See `SKILL.md` for tool semantics and example workflows.

## License

MIT
