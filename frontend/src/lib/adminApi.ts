import type { BlockedTime } from "../types";

const ADMIN_SESSION_KEY = "gym-admin-pin";

function getFunctionUrl(): string {
  const base = import.meta.env.VITE_SUPABASE_URL;
  if (!base) throw new Error("Supabase URL not configured");
  return `${base}/functions/v1/admin-blocked-times`;
}

export function getAdminPin(): string | null {
  return sessionStorage.getItem(ADMIN_SESSION_KEY);
}

export function setAdminPin(pin: string): void {
  sessionStorage.setItem(ADMIN_SESSION_KEY, pin);
}

export function clearAdminPin(): void {
  sessionStorage.removeItem(ADMIN_SESSION_KEY);
}

async function adminRequest<T>(body: Record<string, unknown>): Promise<T> {
  const pin = getAdminPin();
  if (!pin) throw new Error("Not authenticated");

  const res = await fetch(getFunctionUrl(), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-admin-pin": pin,
    },
    body: JSON.stringify(body),
  });

  const payload = await res.json();
  if (!res.ok) {
    if (res.status === 401) clearAdminPin();
    throw new Error(payload.error ?? "Request failed");
  }

  return payload as T;
}

export async function verifyAdminPin(pin: string): Promise<boolean> {
  const res = await fetch(getFunctionUrl(), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-admin-pin": pin,
    },
    body: JSON.stringify({ action: "list" }),
  });

  if (res.status === 401) return false;
  if (!res.ok) {
    const payload = await res.json();
    throw new Error(payload.error ?? "Verification failed");
  }

  setAdminPin(pin);
  return true;
}

export async function listBlockedTimes(): Promise<BlockedTime[]> {
  const { data } = await adminRequest<{ data: BlockedTime[] }>({ action: "list" });
  return data;
}

export async function createBlockedTime(input: {
  start_time: string;
  end_time: string;
  reason?: string;
}): Promise<BlockedTime> {
  const { data } = await adminRequest<{ data: BlockedTime }>({
    action: "create",
    ...input,
  });
  return data;
}

export async function deleteBlockedTime(id: string): Promise<void> {
  await adminRequest({ action: "delete", id });
}
