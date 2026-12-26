import type { ChapterNum, HiddenLocation, MilestoneKey, StoryMilestones, UnlockKey } from "./types";

export const ALL_MILESTONES: StoryMilestones = {
  diving: true,
  cut_off_tool: true,
  kitty_labs: true,
  final_chapter: true,
};

export const MILESTONE_META: Array<{
  key: MilestoneKey;
  label: string;
  shortLabel: string;
  chapterHint: string;
  desc: string;
  minChapter: ChapterNum;
}> = [
  {
    key: "diving",
    label: "潜水装备 & 金属探测器",
    shortLabel: "潜水",
    chapterHint: "CH1「Island Dreams」后",
    desc: "海底沉船、水下发现与古金币",
    minChapter: 1,
  },
  {
    key: "cut_off_tool",
    label: "切割工具 Cut-Off Tool",
    shortLabel: "切割器",
    chapterHint: "CH3「Meet the Heders」后",
    desc: "SCOOP 黄色集装箱及箱内武器/名表/黄箱",
    minChapter: 3,
  },
  {
    key: "kitty_labs",
    label: "制毒暗坊线",
    shortLabel: "暗坊",
    chapterHint: "CH3「Dook / Tyrone」后",
    desc: "20 处 Kitty Litter 隐藏制毒暗坊",
    minChapter: 3,
  },
  {
    key: "final_chapter",
    label: "终章摩托帮据点",
    shortLabel: "终章",
    chapterHint: "CH5 终章开放",
    desc: "3 处 Final Chapter 终章限定帮派据点",
    minChapter: 5,
  },
];

export const INFO_KEY_META: Record<Exclude<UnlockKey, MilestoneKey>, { label: string; tone: "amber" | "rose" }> = {
  crowbar: { label: "需撬棍 Crowbar", tone: "amber" },
  lockpick: { label: "需开锁枪 Lockpick Gun", tone: "amber" },
  key_cloner: { label: "需密钥克隆器 Key Cloner（CH3「Clonin' Keys, Makin' Gs」）", tone: "amber" },
  secret_mission: { label: "秘密任务触发（注意可错过）", tone: "rose" },
};

export function normalizeChapter(ch: ChapterNum | 0 | undefined): ChapterNum | 0 {
  if (!ch || ch < 1) return 0;
  if (ch === 4) return 3;
  if (ch > 5) return 5;
  return ch;
}

export function recommendedMilestonesForChapter(ch: ChapterNum | 0): StoryMilestones {
  if (ch === 0 || ch >= 5) {
    return { diving: true, cut_off_tool: true, kitty_labs: true, final_chapter: true };
  }
  if (ch === 1) {
    return { diving: false, cut_off_tool: false, kitty_labs: false, final_chapter: false };
  }
  if (ch === 2) {
    return { diving: true, cut_off_tool: false, kitty_labs: false, final_chapter: false };
  }
  // CH3–4: diving is unlocked from CH1, but Cut-Off Tool & Kitty labs unlock mid-CH3
  return { diving: true, cut_off_tool: false, kitty_labs: false, final_chapter: false };
}

export function getItemUnlockKeys(item: HiddenLocation): UnlockKey[] {
  if (item.unlockKeys && item.unlockKeys.length > 0) return item.unlockKeys;
  const keys = new Set<UnlockKey>();
  if (item.category === "scoop" || (item.requiresTool && /cut-?off/i.test(item.requiresTool))) {
    keys.add("cut_off_tool");
  }
  if (item.requiresTool && /潜水|金属探测|scuba|diving|metal\s*detector/i.test(item.requiresTool)) {
    keys.add("diving");
  }
  if (item.category === "lab") keys.add("kitty_labs");
  if (item.minChapter >= 5) keys.add("final_chapter");
  return [...keys];
}

export interface UnlockStatus {
  unlocked: boolean;
  missingChapter: ChapterNum | null;
  missingMilestones: MilestoneKey[];
  infoKeys: Array<Exclude<UnlockKey, MilestoneKey>>;
  reasons: string[];
  shortReason: string;
}

export function getUnlockStatus(
  item: HiddenLocation,
  chapter: ChapterNum | 0,
  milestones: StoryMilestones,
): UnlockStatus {
  const keys = getItemUnlockKeys(item);
  const infoKeys = keys.filter(
    (k): k is Exclude<UnlockKey, MilestoneKey> =>
      k === "crowbar" || k === "lockpick" || k === "key_cloner" || k === "secret_mission",
  );

  if (chapter === 0) {
    return {
      unlocked: true,
      missingChapter: null,
      missingMilestones: [],
      infoKeys,
      reasons: [],
      shortReason: "",
    };
  }

  // CH3–4 share Vice City unlocks in data; treat chapter 3 as allowing up to 4
  const effectiveChapter = chapter === 3 ? 4 : chapter;
  const missingChapter: ChapterNum | null = item.minChapter > effectiveChapter ? item.minChapter : null;
  const missingMilestones: MilestoneKey[] = [];
  const reasons: string[] = [];
  const shortParts: string[] = [];

  if (missingChapter) {
    const chLabel = missingChapter === 5 ? "第 5 章（终章）" : missingChapter >= 3 ? "第 3–4 章（罪恶都市）" : `第 ${missingChapter} 章`;
    reasons.push(`需推进至${chLabel}`);
    shortParts.push(missingChapter === 5 ? "CH5" : missingChapter >= 3 ? "CH3+" : `CH${missingChapter}`);
  }

  for (const m of MILESTONE_META) {
    if (!keys.includes(m.key)) continue;
    if (milestones[m.key]) continue;
    // Avoid duplicate final_chapter wording if CH5 chapter gate already explained it
    if (m.key === "final_chapter" && missingChapter === 5) continue;
    missingMilestones.push(m.key);
    reasons.push(`需${m.label}（${m.chapterHint}）`);
    shortParts.push(m.shortLabel);
  }

  return {
    unlocked: !missingChapter && missingMilestones.length === 0,
    missingChapter,
    missingMilestones,
    infoKeys,
    reasons,
    shortReason: shortParts.join(" + "),
  };
}

export function formatStoryBadge(chapter: ChapterNum | 0, milestones: StoryMilestones): string {
  if (chapter === 0) return "进度";
  if (chapter === 5) return milestones.final_chapter ? "CH5" : "CH5·未终";
  if (chapter === 3 || chapter === 4) {
    const doneCount = [milestones.cut_off_tool, milestones.kitty_labs].filter(Boolean).length;
    if (doneCount === 2) return "CH3–4";
    if (milestones.cut_off_tool) return "CH3·切";
    if (milestones.kitty_labs) return "CH3·坊";
    return "CH3–4";
  }
  if (chapter === 2) return milestones.diving ? "CH2" : "CH2·无潜";
  return milestones.diving ? "CH1·潜" : "CH1";
}
