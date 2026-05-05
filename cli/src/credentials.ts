import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

/**
 * Credential storage for the AIP CLI.
 *
 *   Lookup precedence:
 *     1. AIP_TOKEN environment variable (refresh token, useful in CI)
 *     2. ./.aip/credentials.json relative to cwd (per-project override)
 *     3. ~/.aip/credentials.json (global)
 *
 *   Storage is mode 0600 with chmod after write.
 */

export interface StoredCredentials {
  refreshToken: string;
  ownerDID: string;
  backendUrl: string;
  approvedAt: string;
  /** Where this token was stored — useful for `aip auth status`. */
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
    return readFile(projectPath, "project");
  }
  if (fs.existsSync(GLOBAL_PATH)) {
    return readFile(GLOBAL_PATH, "global");
  }
  return null;
}

export function saveCredentials(
  creds: StoredCredentials,
  scope: "project" | "global",
): string {
  const target =
    scope === "project" ? path.join(process.cwd(), PROJECT_REL) : GLOBAL_PATH;
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const { storedAt: _ignored, ...persist } = creds;
  fs.writeFileSync(target, JSON.stringify(persist, null, 2), { mode: 0o600 });
  // chmod again on systems where mode is ignored at create time.
  try {
    fs.chmodSync(target, 0o600);
  } catch {
    // best-effort
  }
  return target;
}

export function clearCredentials(scope: "project" | "global" | "both"): string[] {
  const removed: string[] = [];
  const project = path.join(process.cwd(), PROJECT_REL);
  const global = GLOBAL_PATH;
  if ((scope === "project" || scope === "both") && fs.existsSync(project)) {
    fs.rmSync(project);
    removed.push(project);
  }
  if ((scope === "global" || scope === "both") && fs.existsSync(global)) {
    fs.rmSync(global);
    removed.push(global);
  }
  return removed;
}

function readFile(p: string, source: StoredCredentials["storedAt"]): StoredCredentials {
  const raw = fs.readFileSync(p, "utf-8");
  const parsed = JSON.parse(raw) as StoredCredentials;
  parsed.storedAt = source;
  return parsed;
}
