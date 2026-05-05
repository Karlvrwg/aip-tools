#!/usr/bin/env node
import { Command } from "commander";
import kleur from "kleur";
import open from "open";
import {
  loadCredentials,
  saveCredentials,
  clearCredentials,
  type StoredCredentials,
} from "./credentials.js";
import { AipApi, type ApprovedBundle } from "./api.js";

const VERSION = "0.1.0";
const DEFAULT_BACKEND = "https://api.agentid.example";

const program = new Command();
program
  .name("aip")
  .description(
    "Agent Identity Protocol CLI — connect Claude Code, Cursor, OpenClaw, and any MCP client to your AIP account.",
  )
  .version(VERSION);

const auth = program.command("auth").description("Authentication commands");

auth
  .command("login")
  .description("Sign in to AIP. Opens a browser by default; use --device to print a code instead.")
  .option("--device", "Print the verification URL + code instead of opening a browser.")
  .option("--project", "Store credentials in ./.aip/credentials.json instead of ~/.aip/credentials.json.")
  .option(
    "--backend <url>",
    "Backend URL.",
    process.env.AIP_BACKEND_URL ?? DEFAULT_BACKEND,
  )
  .option("--client <hint>", "Client hint sent to the backend.", "aip-cli")
  .action(async (opts: { device?: boolean; project?: boolean; backend: string; client: string }) => {
    const api = new AipApi(opts.backend);

    process.stdout.write(kleur.dim("Starting device-grant flow…\n"));
    let bundle;
    try {
      bundle = await api.startDeviceFlow(opts.client);
    } catch (err) {
      console.error(kleur.red(`Failed to reach AIP backend at ${opts.backend}.`));
      console.error(kleur.dim(String(err)));
      process.exit(2);
    }

    process.stdout.write("\n");
    process.stdout.write(kleur.bold("Verification code:\n"));
    process.stdout.write(`  ${kleur.cyan(bundle.userCode)}\n\n`);
    process.stdout.write(`Open: ${kleur.underline(bundle.verificationUriComplete)}\n`);
    process.stdout.write(
      kleur.dim(
        `(Or enter the code at ${bundle.verificationUri} manually.)\n\n`,
      ),
    );

    if (!opts.device) {
      try {
        await open(bundle.verificationUriComplete);
      } catch {
        // Browser open failed — user can use the printed URL.
      }
    }

    process.stdout.write(kleur.dim("Waiting for approval"));
    const intervalMs = bundle.pollIntervalSeconds * 1000;
    const deadline = new Date(bundle.expiresAt).getTime();

    let approved: ApprovedBundle | null = null;
    while (Date.now() < deadline) {
      await sleep(intervalMs);
      process.stdout.write(kleur.dim("."));
      const r = await api.pollDevice(bundle.deviceCode);
      if (r.status === "approved") {
        approved = r;
        break;
      }
      if (r.status === "denied") {
        process.stdout.write(kleur.red("\n\nDenied. The user did not approve the connection.\n"));
        process.exit(3);
      }
      if (r.status === "expired") {
        process.stdout.write(kleur.red("\n\nCode expired. Run `aip auth login` to try again.\n"));
        process.exit(3);
      }
    }
    if (!approved) {
      process.stdout.write(kleur.red("\n\nTimed out waiting for approval.\n"));
      process.exit(3);
    }

    const creds: StoredCredentials = {
      refreshToken: approved.refreshToken,
      ownerDID: approved.ownerDID,
      backendUrl: opts.backend,
      approvedAt: approved.approvedAt,
    };
    const target = saveCredentials(creds, opts.project ? "project" : "global");
    process.stdout.write(kleur.green("\n\n✓ Authenticated\n"));
    process.stdout.write(`  Owner DID: ${kleur.dim(approved.ownerDID)}\n`);
    process.stdout.write(`  Stored at: ${kleur.dim(target)}\n`);
  });

auth
  .command("status")
  .description("Show the active AIP credential.")
  .action(async () => {
    const creds = loadCredentials();
    if (!creds) {
      process.stdout.write(kleur.yellow("Not authenticated. Run `aip auth login`.\n"));
      process.exit(1);
    }
    process.stdout.write(kleur.green("✓ Authenticated\n"));
    process.stdout.write(`  Owner DID:   ${creds.ownerDID}\n`);
    process.stdout.write(`  Backend:     ${creds.backendUrl}\n`);
    process.stdout.write(`  Approved at: ${creds.approvedAt}\n`);
    process.stdout.write(`  Source:      ${creds.storedAt}\n`);
    process.stdout.write("\n");
    // Try to mint an access token + whoami to check liveness.
    try {
      const api = new AipApi(creds.backendUrl);
      const access = await api.refresh(creds.refreshToken);
      const who = await api.whoami(access.accessToken);
      process.stdout.write(kleur.dim(`Live: backend says ${who.ownerDID} ${who.displayName}\n`));
    } catch (err) {
      process.stdout.write(kleur.yellow(`(could not reach backend: ${String(err)})\n`));
    }
  });

auth
  .command("logout")
  .description("Revoke the credential and remove it from disk.")
  .option("--project", "Remove only the project credential.")
  .option("--global", "Remove only the global credential.")
  .option("--keep-remote", "Don't call revoke on the backend.")
  .action(async (opts: { project?: boolean; global?: boolean; keepRemote?: boolean }) => {
    const creds = loadCredentials();
    if (!creds) {
      process.stdout.write(kleur.dim("Already signed out.\n"));
      return;
    }
    if (!opts.keepRemote && creds.storedAt !== "env") {
      try {
        const api = new AipApi(creds.backendUrl);
        await api.revoke(creds.refreshToken);
      } catch {
        // best-effort; we'll still wipe local file
      }
    }
    const scope: "project" | "global" | "both" =
      opts.project ? "project" : opts.global ? "global" : "both";
    const removed = clearCredentials(scope);
    if (removed.length === 0) {
      process.stdout.write(kleur.dim("Nothing to remove.\n"));
    } else {
      removed.forEach((p) => process.stdout.write(`Removed: ${p}\n`));
      process.stdout.write(kleur.green("✓ Signed out\n"));
    }
  });

program.parseAsync(process.argv).catch((err) => {
  console.error(kleur.red(String(err)));
  process.exit(1);
});

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
