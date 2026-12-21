import type { FavoriteEntry } from "./types";

export const FAVORITES_KEY = "dealka:favorites";
export const FAVORITES_TTL_MS = 15 * 24 * 60 * 60 * 1000;

/** Reads favorites from localStorage and removes entries older than 15 days. */
export function loadFavorites(now = Date.now()): Record<string, FavoriteEntry> {
  try {
    const raw = window.localStorage.getItem(FAVORITES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, FavoriteEntry>;
    const valid: Record<string, FavoriteEntry> = {};
    let changed = false;
    for (const [id, entry] of Object.entries(parsed)) {
      const alive =
        Boolean(entry?.product?.id) &&
        typeof entry.addedAt === "number" &&
        Number.isFinite(entry.addedAt) &&
        now - entry.addedAt < FAVORITES_TTL_MS;
      if (!alive) {
        changed = true;
        continue;
      }
      valid[id] = entry;
    }
    if (changed) saveFavorites(valid);
    return valid;
  } catch {
    return {};
  }
}

export function saveFavorites(favorites: Record<string, FavoriteEntry>): void {
  try {
    window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
  } catch {
    /* storage is full or blocked — favorites stay in memory */
  }
}
