/**
 * Thin client for the AIP backend's CLI auth endpoints.
 */

export interface DeviceCodeBundle {
  deviceCode: string;
  userCode: string;
  verificationUri: string;
  verificationUriComplete: string;
  expiresAt: string;
  pollIntervalSeconds: number;
}

export interface ApprovedBundle {
  status: "approved";
  refreshToken: string;
  ownerDID: string;
  approvedAt: string;
}

export interface PendingPoll {
  status: "pending";
}

export interface DeniedPoll {
  status: "denied";
}

export interface ExpiredPoll {
  status: "expired";
}

export type PollResult = ApprovedBundle | PendingPoll | DeniedPoll | ExpiredPoll;

export class AipApi {
  constructor(private readonly backendUrl: string) {}

  async startDeviceFlow(clientHint: string): Promise<DeviceCodeBundle> {
    const r = await fetch(`${this.backendUrl}/api/v1/cli/oauth/start`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clientHint }),
    });
    if (!r.ok) throw new Error(`device flow start failed: ${r.status}`);
    return (await r.json()) as DeviceCodeBundle;
  }

  async pollDevice(deviceCode: string): Promise<PollResult> {
    const r = await fetch(`${this.backendUrl}/api/v1/cli/oauth/poll`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deviceCode }),
    });
    // 200 OK with various statuses
    if (r.status === 200) return (await r.json()) as PollResult;
    if (r.status === 403) return (await r.json()) as DeniedPoll;
    if (r.status === 410) return (await r.json()) as ExpiredPoll;
    if (r.status === 404) return { status: "expired" }; // race
    throw new Error(`device poll failed: ${r.status}`);
  }

  async refresh(refreshToken: string): Promise<{ accessToken: string; ownerDID: string; expiresAt: string }> {
    const r = await fetch(`${this.backendUrl}/api/v1/cli/oauth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
    });
    if (!r.ok) throw new Error(`refresh failed: ${r.status}`);
    return (await r.json()) as { accessToken: string; ownerDID: string; expiresAt: string };
  }

  async revoke(refreshToken: string): Promise<boolean> {
    const r = await fetch(`${this.backendUrl}/api/v1/cli/oauth/revoke`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
    });
    if (!r.ok) return false;
    const body = (await r.json()) as { ok: boolean };
    return body.ok;
  }

  async whoami(accessToken: string): Promise<{ ownerDID: string; displayName: string }> {
    const r = await fetch(`${this.backendUrl}/api/v1/agent/whoami`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!r.ok) throw new Error(`whoami failed: ${r.status}`);
    return (await r.json()) as { ownerDID: string; displayName: string };
  }
}
