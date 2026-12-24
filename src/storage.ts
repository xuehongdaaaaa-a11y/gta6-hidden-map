import { CORE_CATEGORIES, EXTRA_CATEGORIES } from "./constants";
import type { CoreCategoryId, ExtraCategoryId, FilterState, HiddenLocation, SavedViewport, UserProgress } from "./types";

const STORAGE_PROGRESS_KEY = "leonida_hidden_progress_v1";
const STORAGE_FILTERS_KEY = "leonida_hidden_filters_v1";
const STORAGE_VIEWPORT_KEY = "leonida_hidden_viewport_v1";

export const DEFAULT_PROGRESS: UserProgress = {
  collected: [],
  starred: [],
  customLocations: [],
  coordOverrides: {},
};

const defaultCore: Record<CoreCategoryId, boolean> = {
  weapon: true,
  gang: true,
  safe: true,
  stash: true,
  lab: true,
  treasure: true,
};

const defaultExtras: Record<ExtraCategoryId, boolean> = {
  watch: false,
  scoop: false,
  flamingo: false,
  doubloon: false,
  extra_safe: false,
  extra_stash: false,
  lootbox: false,
};

export const DEFAULT_FILTERS: FilterState = {
  chapter: 0,
  chapterMode: "up_to",
  hideLockedByChapter: false,
  categories: { ...defaultCore },
  extras: { ...defaultExtras },
  onlyRichScoop: true,
  showFences: false, // Default OFF per user requirement
  showDistricts: true,
  showUltimate: false,
  combat: { none: true, optional: true, required: true },
  onlyPermanentWeapons: false,
  onlyNoToolRequired: false,
  hideCollected: false,
  onlyStarred: false,
  minValue: 0,
  region: "all",
  search: "",
  style: "night",
};

export function isCoreCategory(cat: string): cat is CoreCategoryId {
  return (CORE_CATEGORIES as string[]).includes(cat);
}

export function isExtraCategory(cat: string): cat is ExtraCategoryId {
  return (EXTRA_CATEGORIES as string[]).includes(cat);
}

export function anyExtraEnabled(f: FilterState): boolean {
  return EXTRA_CATEGORIES.some((k) => f.extras[k]);
}

export function loadProgress(): UserProgress {
  try {
    const raw = localStorage.getItem(STORAGE_PROGRESS_KEY);
    if (!raw) return DEFAULT_PROGRESS;
    const p = JSON.parse(raw) as Partial<UserProgress>;
    return {
      collected: Array.isArray(p.collected) ? p.collected.filter((s) => typeof s === "string") : [],
      starred: Array.isArray(p.starred) ? p.starred.filter((s) => typeof s === "string") : [],
      customLocations: Array.isArray(p.customLocations) ? p.customLocations : [],
      coordOverrides: p.coordOverrides && typeof p.coordOverrides === "object" ? p.coordOverrides : {},
    };
  } catch {
    return DEFAULT_PROGRESS;
  }
}

export function saveProgress(progress: UserProgress): void {
  try {
    localStorage.setItem(STORAGE_PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // ignore storage quota errors gracefully
  }
}

export function loadFilters(): FilterState {
  try {
    const raw = localStorage.getItem(STORAGE_FILTERS_KEY);
    if (!raw) return DEFAULT_FILTERS;
    const f = JSON.parse(raw) as Partial<FilterState>;
    return {
      ...DEFAULT_FILTERS,
      ...f,
      categories: { ...defaultCore, ...(f.categories ?? {}) },
      extras: { ...defaultExtras, ...(f.extras ?? {}) },
      combat: { ...DEFAULT_FILTERS.combat, ...(f.combat ?? {}) },
    };
  } catch {
    return DEFAULT_FILTERS;
  }
}

export function saveFilters(filters: FilterState): void {
  try {
    localStorage.setItem(STORAGE_FILTERS_KEY, JSON.stringify({ ...filters, search: "" }));
  } catch {
    // ignore
  }
}

export function loadViewport(): SavedViewport | null {
  try {
    const raw = localStorage.getItem(STORAGE_VIEWPORT_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<SavedViewport>;
    if (typeof v.x === "number" && typeof v.y === "number" && typeof v.zoom === "number") {
      if (v.x >= 100 && v.x <= 900 && v.y >= 100 && v.y <= 900 && v.zoom >= 2 && v.zoom <= 11) {
        return { x: v.x, y: v.y, zoom: v.zoom };
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function saveViewport(vp: SavedViewport): void {
  try {
    localStorage.setItem(STORAGE_VIEWPORT_KEY, JSON.stringify(vp));
  } catch {
    // ignore
  }
}

export function encodeProgressToHash(collectedIds: string[], starredIds: string[]): string {
  const payload = JSON.stringify({ c: collectedIds, s: starredIds });
  const bytes = new TextEncoder().encode(payload);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  const b64 = btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `${location.origin}${location.pathname}#sync=${b64}`;
}

export function decodeProgressFromHash(): { c: string[]; s: string[] } | null {
  try {
    const h = location.hash;
    if (!h.startsWith("#sync=")) return null;
    const b64 = h.slice(6).replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(b64);
    const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    if (!Array.isArray(parsed.c) || !Array.isArray(parsed.s)) return null;
    return {
      c: parsed.c.filter((x: unknown): x is string => typeof x === "string"),
      s: parsed.s.filter((x: unknown): x is string => typeof x === "string"),
    };
  } catch {
    return null;
  }
}

export function matchesFilters(
  item: HiddenLocation,
  f: FilterState,
  collectedSet: Set<string>,
  starredSet: Set<string>,
): { visible: boolean; lockedByChapter: boolean } {
  if (f.hideCollected && collectedSet.has(item.id)) return { visible: false, lockedByChapter: false };
  if (f.onlyStarred && !starredSet.has(item.id)) return { visible: false, lockedByChapter: false };
  if (!f.showUltimate && item.edition === "ultimate") return { visible: false, lockedByChapter: false };
  if (!f.combat[item.combat]) return { visible: false, lockedByChapter: false };
  if (f.region !== "all" && item.region !== f.region) return { visible: false, lockedByChapter: false };

  if (isExtraCategory(item.category)) {
    if (!f.extras[item.category]) return { visible: false, lockedByChapter: false };
    if (item.category === "scoop" && f.onlyRichScoop && !item.tags.includes("rich_scoop")) {
      return { visible: false, lockedByChapter: false };
    }
  } else {
    const directCatOn = f.categories[item.category];
    const weaponTagMatch = f.categories.weapon && item.tags.includes("weapon");
    if (!directCatOn && !weaponTagMatch) return { visible: false, lockedByChapter: false };
  }

  if (f.onlyPermanentWeapons && !item.weapons.some((w) => w.isPermanentVariant)) {
    return { visible: false, lockedByChapter: false };
  }
  if (f.onlyNoToolRequired && item.requiresTool) {
    return { visible: false, lockedByChapter: false };
  }
  if (f.minValue > 0 && item.totalMax < f.minValue) {
    return { visible: false, lockedByChapter: false };
  }

  let lockedByChapter = false;
  if (f.chapter > 0) {
    if (f.chapterMode === "exact") {
      if (item.minChapter !== f.chapter) return { visible: false, lockedByChapter: false };
    } else {
      if (item.minChapter > f.chapter) {
        lockedByChapter = true;
        if (f.hideLockedByChapter) return { visible: false, lockedByChapter: true };
      }
    }
  }

  const q = f.search.trim().toLowerCase();
  if (q) {
    const terms = q.split(/\s+/);
    const hay = [
      item.name,
      item.nameEn,
      item.district,
      item.region,
      item.gangName ?? "",
      item.summary,
      item.accessGuide,
      item.weapons.map((w) => w.name).join(" "),
      item.clues?.safeCodes?.join(" ") ?? "",
      item.clues?.pcPassword ?? "",
      item.bonusVehicle ?? "",
    ]
      .join(" ")
      .toLowerCase();
    if (!terms.every((t) => hay.includes(t))) return { visible: false, lockedByChapter };
  }

  return { visible: true, lockedByChapter };
}
