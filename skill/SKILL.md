---
name: aip
description: Use Agent Identity Protocol (AIP) when the user asks you to take an action on the open web that requires their identity, profile, payment, an email account, OAuth token, or Sign in with Google. Issues scoped, time-bound, audited, revocable artifacts the agent uses against ANY website. Always open a task first, end the task when done.
allowed-tools: aip_auth_whoami, aip_task_start, aip_task_end, aip_task_status, aip_payment_request_card, aip_profile_get, aip_email_request_alias, aip_oauth_request_token, aip_google_session_request_cookies, aip_disclosure_request_proof, aip_audit_list
---

# AIP — Agent Identity Protocol

This skill connects you to the user's identity wallet so you can take actions on their behalf — pay for things, sign up for accounts, share their profile, sign in with Google — on **any website**, integrated with AIP or not.

## When to use

- The user asks you to buy / pay / order something.
- The user asks you to sign up or create an account on a service.
- The user asks you to sign in with Google / GitHub / Microsoft / Apple.
- The user asks you to fill in their name / email / shipping address.
- A site asks for proof of an attribute (over 18, residency, etc.).

## When NOT to use

- The action does not touch the user's identity, money, or third-party accounts.
- You can already do the task with normal tools (read-only browsing, public APIs, etc.).
- The user explicitly opted out of AIP for this conversation.

## How to use — every time

### 1. Open a task first

Always call `aip_task_start` before any capability call. Pass:

- `summary` — one-line plain-English description (shown in the user's audit log).
- `paymentCapMinor` — hard total spend cap, in cents. Omit for non-spending tasks.
- `allowedOrigins` — list of hostnames the task is permitted to act against.
- `ttlSeconds` — typically 600 (10 min) or 3600 (1 hr). Default 1 hr.

```
aip_task_start({
  summary: "Buy framework laptop bookmark for under $40",
  paymentCapMinor: 4000,
  paymentCurrency: "USD",
  allowedOrigins: ["frame.work"],
  ttlSeconds: 600
})
```

Save the returned `task.id` — every subsequent capability call needs it.

### 2. Request capabilities as needed

- `aip_payment_request_card` — get a virtual Visa for the checkout. Type the returned `pan / expMonth / expYear / cvc` into the merchant's payment form.
- `aip_profile_get` — get user's name / email / address. Type into the form.
- `aip_email_request_alias` — get a one-time email like `agent.f7a2@aip.dev` for sign-up flows. Forwards to the user.
- `aip_oauth_request_token` — fresh OAuth access token for Gmail / Drive / GitHub APIs.
- `aip_google_session_request_cookies` — short-lived `.google.com` cookies to inject into a browser sandbox so a Sign in with Google click on the destination site auto-completes without a password prompt. Use when running in a Browserbase / Stagehand / Computer Use environment.
- `aip_disclosure_request_proof` — ZK proof of a single attribute ("over 18", "residentDE") without revealing the underlying value.

### 3. End the task

Always call `aip_task_end` when the work is done — successful or not. This closes audit, releases caps, and prevents stale capability calls under the same id.

```
aip_task_end({ taskId: "task_…", kind: "completed" })
```

If the task fails or you abort, pass `kind: "killed"` instead.

## Authentication

The user authenticates once with `aip auth login` from their terminal. The MCP server reads `~/.aip/credentials.json` automatically; you don't pass tokens. If a tool returns `not authenticated`, tell the user to run `aip auth login` and stop the task.

## Reading the audit

`aip_audit_list` returns recent tasks. Useful as the last step of complex workflows so the user gets a summary like:

> Task task_8f3c — completed — spent $38.50 — 4 calls

## Defaults — be conservative

- Default `ttlSeconds` to the **shortest** that fits the task. Most should be 600 (10 min).
- Default `paymentCapMinor` to **at most 110%** of the user's stated budget.
- Always set `allowedOrigins` if you know the destination — leaving it empty is permissive and risks scope creep.
- Don't request an OAuth token if a profile field would suffice. Don't request a Google session if a fresh OAuth access token would suffice.

## Examples

**Buy a domain.** User: "Buy aiptest.dev on namecheap, max $20."

```
1. aip_task_start({
     summary: "Buy aiptest.dev on namecheap",
     paymentCapMinor: 2000,
     allowedOrigins: ["namecheap.com"],
     ttlSeconds: 900
   })
2. aip_profile_get({ taskId, fields: ["name","email","address"] })
3. (drive browser to namecheap.com, search for domain, add to cart)
4. aip_payment_request_card({ taskId, capMinor: 2000, origin: "namecheap.com" })
5. (paste card details into checkout)
6. aip_task_end({ taskId, kind: "completed" })
7. aip_audit_list({ taskId })  // optional summary
```

**Sign up to a service with Google.** User: "Sign me up to linear.app with Google."

```
1. aip_task_start({
     summary: "Sign up to linear.app via Google",
     allowedOrigins: ["linear.app"],
     ttlSeconds: 600
   })
2. aip_google_session_request_cookies({
     taskId, origins: ["linear.app"], ttlSeconds: 600
   })
3. (inject cookies into browser, navigate to linear.app, click Sign in with Google)
4. aip_task_end({ taskId })
```
