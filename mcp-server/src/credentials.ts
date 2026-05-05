import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

/**
 * Mirror of @aip/cli credential storage.
 *
 *   Lookup precedence:
 *     1. AIP_TOKEN env var (refresh token)
 *     2. ./.aip/credentials.json (per-project)
 *     3. ~/.aip/credentials.json (global)
 *
 * The MCP server is typically spawned by an agent runtime (Claude Code,
 * Cursor) as a subprocess, inheriting the user's environment and cwd.
 */

export interface StoredCredentials {
  refreshToken: string;
  ownerDID: string;
  backendUrl: string;
  approvedAt: string;
  storedAt?: "env" | "project" | "global";
}

const PROJECT_REL = path.join(".aip", "credentials.json");
const GLOBAL_PATH = path.join(os.homedir(), ".aip", "credentials.json");

export function loadCredentials(): StoredCredentials | null {
  if (process.env.AIP_TOKEN) {
    return {
      refreshToken: process.env.AIP_TOKEN,
      ownerDID: process.env.AIP_OWNER_DID ?? "did:env",
      backendUrl: process.env.AIP_BACKEND_URL ?? "https://api.agentid.example",
      approvedAt: new Date(0).toISOString(),
      storedAt: "env",
    };
  }
  const projectPath = path.join(process.cwd(), PROJECT_REL);
  if (fs.existsSync(projectPath)) {
    const parsed = JSON.parse(fs.readFileSync(projectPath, "utf-8")) as StoredCredentials;
    parsed.storedAt = "project";
    return parsed;
  }
  if (fs.existsSync(GLOBAL_PATH)) {
    const parsed = JSON.parse(fs.readFileSync(GLOBAL_PATH, "utf-8")) as StoredCredentials;
    parsed.storedAt = "global";
    return parsed;
  }
  return null;
}
