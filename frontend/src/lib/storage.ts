import type { PlanResponse } from "../types";

export const FREE_TIER_DAILY_LIMIT = 3;
export const MAX_HISTORY_ITEMS = 15;

export interface SavedFollowUp {
  role: "user" | "coach";
  text: string;
}

export interface QuotaState {
  date: string;
  used: number;
  limit: number;
  remaining: number;
  resetsAt: number; // epoch ms for automatic reset (next local midnight)
}

export interface SearchHistoryItem {
  id: string;
  createdAt: string;
  city: string;
  day: "today" | "tomorrow";
  distanceMeters: number;
  goalSeconds: number;
  goalLabel: string;
  winnerTime: string | null;
  winnerScore: number | null;
  adjustedGoal: string | null;
  plan?: PlanResponse;
  followUps?: SavedFollowUp[];
}

function userKey(email: string): string {
  return (email || "guest").trim().toLowerCase().replace(/[^a-z0-9@._-]/g, "_");
}

function todayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getNextResetTimestamp(fromMs: number = Date.now()): number {
  const next = new Date(fromMs);
  next.setHours(24, 0, 0, 0); // next local midnight
  return next.getTime();
}

export function formatCountdown(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(remainingMs / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(
    seconds
  ).padStart(2, "0")}`;
}

function quotaStorageKey(email: string): string {
  return `runwindow_quota_${userKey(email)}`;
}

function historyStorageKey(email: string): string {
  return `runwindow_history_${userKey(email)}`;
}

export function getQuota(email: string): QuotaState {
  const now = Date.now();
  const today = todayKey();
  const defaultReset = getNextResetTimestamp(now);

  try {
    const raw = localStorage.getItem(quotaStorageKey(email));
    if (raw) {
      const parsed = JSON.parse(raw) as {
        date?: string;
        used?: number;
        resetsAt?: number;
      };
      const hasValidReset =
        typeof parsed.resetsAt === "number" && Number.isFinite(parsed.resetsAt);

      // Auto-reset if the reset timer has elapsed or calendar date rolled over
      if (hasValidReset && now < parsed.resetsAt! && typeof parsed.used === "number") {
        const used = Math.max(0, Math.min(FREE_TIER_DAILY_LIMIT, parsed.used));
        return {
          date: parsed.date || today,
          used,
          limit: FREE_TIER_DAILY_LIMIT,
          remaining: Math.max(0, FREE_TIER_DAILY_LIMIT - used),
          resetsAt: parsed.resetsAt!,
        };
      }
      if (!hasValidReset && parsed.date === today && typeof parsed.used === "number") {
        const used = Math.max(0, Math.min(FREE_TIER_DAILY_LIMIT, parsed.used));
        return {
          date: today,
          used,
          limit: FREE_TIER_DAILY_LIMIT,
          remaining: Math.max(0, FREE_TIER_DAILY_LIMIT - used),
          resetsAt: defaultReset,
        };
      }
    }
  } catch {
    // ignore corrupted storage
  }

  return {
    date: today,
    used: 0,
    limit: FREE_TIER_DAILY_LIMIT,
    remaining: FREE_TIER_DAILY_LIMIT,
    resetsAt: defaultReset,
  };
}

export function consumeQuota(email: string): QuotaState {
  const current = getQuota(email);
  const nextUsed = Math.min(FREE_TIER_DAILY_LIMIT, current.used + 1);
  const next: QuotaState = {
    date: current.date,
    used: nextUsed,
    limit: FREE_TIER_DAILY_LIMIT,
    remaining: Math.max(0, FREE_TIER_DAILY_LIMIT - nextUsed),
    resetsAt: current.resetsAt || getNextResetTimestamp(),
  };
  try {
    localStorage.setItem(
      quotaStorageKey(email),
      JSON.stringify({
        date: next.date,
        used: next.used,
        resetsAt: next.resetsAt,
      })
    );
  } catch {
    // ignore storage errors
  }
  return next;
}

export function getHistory(email: string): SearchHistoryItem[] {
  try {
    const raw = localStorage.getItem(historyStorageKey(email));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SearchHistoryItem[]) : [];
  } catch {
    return [];
  }
}

export function addHistoryItem(
  email: string,
  item: Omit<SearchHistoryItem, "id" | "createdAt">
): { list: SearchHistoryItem[]; addedId: string } {
  const current = getHistory(email);
  const addedId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const entry: SearchHistoryItem = {
    ...item,
    id: addedId,
    createdAt: new Date().toISOString(),
  };
  const updated = [entry, ...current].slice(0, MAX_HISTORY_ITEMS);
  try {
    localStorage.setItem(historyStorageKey(email), JSON.stringify(updated));
  } catch {
    // Fallback if storage quota is tight: save without heavy plan snapshots on oldest entries
    try {
      const compact = updated.map((h, i) => (i < 5 ? h : { ...h, plan: undefined, followUps: undefined }));
      localStorage.setItem(historyStorageKey(email), JSON.stringify(compact));
    } catch {
      // ignore storage errors
    }
  }
  return { list: updated, addedId };
}

export function updateHistoryItem(
  email: string,
  id: string,
  patch: Partial<Pick<SearchHistoryItem, "plan" | "followUps">>
): SearchHistoryItem[] {
  const updated = getHistory(email).map((item) =>
    item.id === id ? { ...item, ...patch } : item
  );
  try {
    localStorage.setItem(historyStorageKey(email), JSON.stringify(updated));
  } catch {
    // ignore storage errors
  }
  return updated;
}

export function deleteHistoryItem(email: string, id: string): SearchHistoryItem[] {
  const updated = getHistory(email).filter((item) => item.id !== id);
  try {
    localStorage.setItem(historyStorageKey(email), JSON.stringify(updated));
  } catch {
    // ignore storage errors
  }
  return updated;
}

export function clearHistory(email: string): SearchHistoryItem[] {
  try {
    localStorage.removeItem(historyStorageKey(email));
  } catch {
    // ignore storage errors
  }
  return [];
}

export function wipeUserData(email: string): void {
  try {
    localStorage.removeItem(quotaStorageKey(email));
    localStorage.removeItem(historyStorageKey(email));
  } catch {
    // ignore storage errors
  }
}
