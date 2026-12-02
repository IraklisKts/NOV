import type { LiveEvent } from "./schemas";

/**
 * Per-device queue of events not yet confirmed by the server (localStorage).
 * Survives reloads and lost connections; every access is guarded because
 * storage can be unavailable (private mode, blocked site data).
 */
const key = (matchId: string) => `nov-live-queue:${matchId}`;

export function readQueue(matchId: string): LiveEvent[] {
  try {
    const raw = window.localStorage.getItem(key(matchId));
    return raw ? (JSON.parse(raw) as LiveEvent[]) : [];
  } catch {
    return [];
  }
}

export function writeQueue(matchId: string, events: LiveEvent[]): void {
  try {
    if (events.length === 0) window.localStorage.removeItem(key(matchId));
    else window.localStorage.setItem(key(matchId), JSON.stringify(events));
  } catch {
    /* storage unavailable: events stay in memory until sent */
  }
}

export function deviceId(): string {
  try {
    let id = window.localStorage.getItem("nov-device-id");
    if (!id) {
      id = crypto.randomUUID();
      window.localStorage.setItem("nov-device-id", id);
    }
    return id;
  } catch {
    return "unknown";
  }
}

/** Undo requests for events that may already be on the server; sent after the events queue. */
const voidKey = (matchId: string) => `nov-live-voids:${matchId}`;

export function readVoids(matchId: string): string[] {
  try {
    const raw = window.localStorage.getItem(voidKey(matchId));
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export function writeVoids(matchId: string, ids: string[]): void {
  try {
    if (ids.length === 0) window.localStorage.removeItem(voidKey(matchId));
    else window.localStorage.setItem(voidKey(matchId), JSON.stringify(ids));
  } catch {
    /* storage unavailable */
  }
}
