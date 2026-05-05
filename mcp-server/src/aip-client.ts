/**
 * Thin client over the AIP backend's /api/v1/agent/* surface, with
 * automatic refresh-on-401. The MCP server holds the refresh token in
 * memory; access tokens are minted lazily and refreshed when they
 * expire or the backend returns 401.
 */

import { loadCredentials } from "./credentials.js";

interface AccessBundle {
  accessToken: string;
  expiresAt: number;
}

export class AipClient {
  private access: AccessBundle | null = null;
  private readonly refreshToken: string;
  private readonly backendUrl: string;
  readonly ownerDID: string;

  constructor() {
    const creds = loadCredentials();
    if (!creds) {
      throw new Error(
        "Not authenticated. Run `aip auth login` first (npm i -g @aip/cli).",
      );
    }
    this.refreshToken = creds.refreshToken;
    this.backendUrl = creds.backendUrl;
    this.ownerDID = creds.ownerDID;
  }

  private async ensureAccess(): Promise<string> {
    const now = Date.now();
    if (this.access && this.access.expiresAt - 30_000 > now) {
      return this.access.accessToken;
    }
    const r = await fetch(`${this.backendUrl}/api/v1/cli/oauth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: this.refreshToken }),
    });
    if (!r.ok) {
      throw new Error(
        `Token refresh failed (${r.status}). Run \`aip auth login\` to re-authenticate.`,
      );
    }
    const body = (await r.json()) as { accessToken: string; expiresAt: string };
    this.access = {
      accessToken: body.accessToken,
      expiresAt: new Date(body.expiresAt).getTime(),
    };
    return body.accessToken;
  }

  async call<T>(method: string, path: string, body?: unknown): Promise<T> {
    let token = await this.ensureAccess();
    let r = await fetch(`${this.backendUrl}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (r.status === 401) {
      this.access = null;
      token = await this.ensureAccess();
      r = await fetch(`${this.backendUrl}${path}`, {
        method,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: body ? JSON.stringify(body) : undefined,
      });
    }
    if (!r.ok) {
      const text = await r.text();
      throw new Error(`AIP backend ${r.status}: ${text}`);
    }
    return (await r.json()) as T;
  }

  whoami() {
    return this.call<{ ownerDID: string; displayName: string; expiresAt: string }>(
      "GET",
      "/api/v1/agent/whoami",
    );
  }
}
