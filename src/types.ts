export type RegionId =
  | "vice_city"
  | "port_gellhorn"
  | "ambrosia"
  | "leonida_keys"
  | "grassrivers"
  | "mount_kalaga";

export type CoreCategoryId = "weapon" | "gang" | "safe" | "stash" | "lab" | "treasure" | "vehicle";

export type ExtraCategoryId =
  | "watch"
  | "scoop"
  | "flamingo"
  | "doubloon"
  | "extra_safe"
  | "extra_stash"
  | "extra_vehicle"
  | "lootbox";

export type CategoryId = CoreCategoryId | ExtraCategoryId | "fence";

export type CombatLevel = "none" | "optional" | "required";

export type ChapterNum = 1 | 2 | 3 | 4 | 5;

export type MilestoneKey = "diving" | "cut_off_tool" | "kitty_labs" | "final_chapter";

export type UnlockKey = MilestoneKey | "crowbar" | "lockpick" | "key_cloner" | "secret_mission";

export type StoryMilestones = Record<MilestoneKey, boolean>;

export interface StoryProgressSnapshot {
  chapter: ChapterNum | 0;
  chapterMode: "up_to" | "exact";
  hideLockedByChapter: boolean;
  milestones: StoryMilestones;
}

export type LootType = "cash" | "narcotics" | "jewelry" | "marked_bills" | "mixed" | "artifact";

export type VerificationStatus = "verified" | "community";

export interface WeaponReward {
  name: string;
  weaponClass?: string;
  isPermanentVariant: boolean;
  note?: string;
}

export interface LootReward {
  type: LootType;
  label: string;
  minValue?: number;
  maxValue?: number;
  fenceTip?: string;
}

export interface AccessClues {
  safeCodes?: string[];
  pcPassword?: string;
  keypadCode?: string;
  codeNote?: string;
}

export interface HiddenLocation {
  id: string;
  name: string;
  nameEn: string;
  category: CoreCategoryId | ExtraCategoryId;
  tags: Array<"weapon" | "cash" | "loot" | "code" | "permanent_weapon" | "underwater" | "scoop" | "rich_scoop">;
  region: RegionId;
  district: string;
  x: number;
  y: number;
  minChapter: ChapterNum;
  chapterNote?: string;
  requiresTool?: string | null;
  unlockKeys?: UnlockKey[];
  edition?: "standard" | "ultimate";
  combat: CombatLevel;
  combatNote: string;
  securityLevel?: "Low" | "Medium" | "High";
  gangName?: string;
  cashMin: number;
  cashMax: number;
  lootMin: number;
  lootMax: number;
  totalMin: number;
  totalMax: number;
  weapons: WeaponReward[];
  lootItems: LootReward[];
  bonusVehicle?: string | null;
  bonusWatch?: string | null;
  clues?: AccessClues;
  summary: string;
  accessGuide: string;
  warnings: string[];
  isHidden: true;
  hiddenReason: string;
  verificationStatus: VerificationStatus;
  sourceRef: string;
  originalDescription?: string;
  screenshotUrl?: string | null;
  isCustom?: boolean;
  isExtra?: boolean;
}

export type PayoutRating = "high" | "medium" | "low" | "very_low" | "special";

export interface FenceContact {
  id: string;
  name: string;
  nameEn: string;
  fenceKind: "goods" | "vehicle" | "treasure";
  region: RegionId;
  district: string;
  x: number;
  y: number;
  minChapter: ChapterNum;
  availabilityNote: string;
  ratings: {
    narcotics?: PayoutRating;
    jewelry?: PayoutRating;
    marked_bills?: PayoutRating;
    vehicles?: string;
    artifacts?: string;
  };
  tip: string;
  doorCode?: string;
}

export interface DistrictGeo {
  name: string;
  nameZh: string;
  region: RegionId;
  rings: Array<Array<[number, number]>>;
}

export interface MapLabel {
  name: string;
  nameZh: string;
  x: number;
  y: number;
}

export interface SavedViewport {
  x: number;
  y: number;
  zoom: number;
}

export interface UserProgress {
  collected: string[];
  starred: string[];
  customLocations: HiddenLocation[];
  coordOverrides: Record<string, { x: number; y: number }>;
}

export interface FilterState {
  chapter: ChapterNum | 0;
  chapterMode: "up_to" | "exact";
  hideLockedByChapter: boolean;
  milestones: StoryMilestones;
  categories: Record<CoreCategoryId, boolean>;
  extras: Record<ExtraCategoryId, boolean>;
  onlyRichScoop: boolean;
  showFences: boolean;
  showDistricts: boolean;
  showUltimate: boolean;
  combat: Record<CombatLevel, boolean>;
  onlyPermanentWeapons: boolean;
  onlyNoToolRequired: boolean;
  hideCollected: boolean;
  onlyStarred: boolean;
  minValue: number;
  region: RegionId | "all";
  search: string;
  style: "night" | "day";
}
