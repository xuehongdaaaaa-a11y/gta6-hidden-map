import type { CategoryId, CombatLevel, CoreCategoryId, ExtraCategoryId, PayoutRating, RegionId } from "./types";

export const TILE_ASSET_BASE = "https://gta6.fbritoferreira.com/";
export const REPO_URL = "https://github.com/fbritoferreira/gta6";
export const LICENSE_URL = "https://creativecommons.org/licenses/by/4.0/";

export const CORE_CATEGORIES: CoreCategoryId[] = ["weapon", "gang", "safe", "stash", "lab", "treasure", "vehicle"];
export const EXTRA_CATEGORIES: ExtraCategoryId[] = [
  "watch",
  "scoop",
  "flamingo",
  "doubloon",
  "extra_safe",
  "extra_stash",
  "extra_vehicle",
  "lootbox",
];

export const CATEGORY_META: Record<
  CategoryId,
  { label: string; shortLabel: string; color: string; bgSoft: string; desc: string }
> = {
  weapon: {
    label: "隐藏武器（含重武器拾取）",
    shortLabel: "武器",
    color: "#ff6b4a",
    bgSoft: "rgba(255, 107, 74, 0.16)",
    desc: "免费独特武器 + 野外火箭筒/狙击/霰弹/爆炸物（已剔除商店购买与主线必得）",
  },
  gang: {
    label: "帮派暗点/非法行动",
    shortLabel: "据点",
    color: "#ef4444",
    bgSoft: "rgba(239, 68, 68, 0.16)",
    desc: "全部 41 处高回报隐藏帮派据点，汇总收益、密码与掉落武器",
  },
  safe: {
    label: "高值/已知密码保险箱",
    shortLabel: "保险箱",
    color: "#f59e0b",
    bgSoft: "rgba(245, 158, 11, 0.16)",
    desc: "含固定密码/明确金额/密室沉船的隐藏保险箱（已剔除银行与商店）",
  },
  stash: {
    label: "高值现金/赃物/珠宝包",
    shortLabel: "赃物",
    color: "#10b981",
    bgSoft: "rgba(16, 185, 129, 0.16)",
    desc: "已标明金额或高价值线索的隐藏现金、跑路包、毒品包与珠宝箱",
  },
  lab: {
    label: "制毒暗坊 (Kitty)",
    shortLabel: "暗坊",
    color: "#d946ef",
    bgSoft: "rgba(217, 70, 239, 0.16)",
    desc: "全部 20 处隐藏制毒暗坊，销毁合计 $40,000（CH3+）",
  },
  treasure: {
    label: "海底沉船/水下发现",
    shortLabel: "沉船",
    color: "#06b6d4",
    bgSoft: "rgba(6, 182, 212, 0.16)",
    desc: "聚合深海宝藏站点 + 全部水下沉船/潜艇/神秘浮标基地",
  },
  vehicle: {
    label: "特殊载具（含组装车/军事）",
    shortLabel: "载具",
    color: "#38bdf8",
    bgSoft: "rgba(56, 189, 248, 0.16)",
    desc: "Wyman 隐藏组装车零件、绝版套装名车、秘密坦克/战斗机/直升机与奖励超跑（已剔除车行与售卖）",
  },
  watch: {
    label: "奢华腕表（高价销赃）",
    shortLabel: "腕表",
    color: "#eab308",
    bgSoft: "rgba(234, 179, 8, 0.16)",
    desc: "隐藏在豪宅/别墅/公寓中的全部奢华名表",
  },
  scoop: {
    label: "黄色 SCOOP 集装箱",
    shortLabel: "集装箱",
    color: "#f97316",
    bgSoft: "rgba(249, 115, 22, 0.16)",
    desc: "全部 412 个需切割工具开启的黄色集装箱（标亮高值枪/车/现金箱）",
  },
  flamingo: {
    label: "可卡因火烈鸟",
    shortLabel: "火烈鸟",
    color: "#f472b6",
    bgSoft: "rgba(244, 114, 182, 0.16)",
    desc: "隐藏在庭院/草坪中的全部 132 只藏毒火烈鸟",
  },
  doubloon: {
    label: "海底/岛礁金币",
    shortLabel: "金币",
    color: "#fde047",
    bgSoft: "rgba(253, 224, 71, 0.16)",
    desc: "全部 90 枚沉船古金币（可卖给 Kenton）",
  },
  extra_safe: {
    label: "其余隐藏保险箱（待补码）",
    shortLabel: "其余箱",
    color: "#d97706",
    bgSoft: "rgba(217, 119, 6, 0.15)",
    desc: "未标固定密码或金额的其余非银行/非商店隐藏保险箱",
  },
  extra_stash: {
    label: "其余隐藏包裹/小额藏点",
    shortLabel: "其余包",
    color: "#059669",
    bgSoft: "rgba(5, 150, 105, 0.15)",
    desc: "未标明确金额的其余隐藏包裹与零散违禁品",
  },
  extra_vehicle: {
    label: "其余路边稀车/游艇/飞行器",
    shortLabel: "其余车",
    color: "#0ea5e9",
    bgSoft: "rgba(14, 165, 233, 0.15)",
    desc: "非套装/非军事的其余野生罕见车辆与船只刷新点",
  },
  lootbox: {
    label: "黄色战利品箱（随机）",
    shortLabel: "黄箱",
    color: "#a3e635",
    bgSoft: "rgba(163, 230, 53, 0.15)",
    desc: "全部 1,140 个随机现金/珠宝/收藏卡黄色箱（数量庞大，按需开启）",
  },
  fence: {
    label: "销赃联系人（参考）",
    shortLabel: "销赃",
    color: "#94a3b8",
    bgSoft: "rgba(148, 163, 184, 0.16)",
    desc: "默认关闭辅助层：展示各销赃人位置与高溢价收货偏好",
  },
};

export const COMBAT_META: Record<CombatLevel, { label: string; short: string; color: string; ring: string }> = {
  none: { label: "无战斗（安全直拿）", short: "无战", color: "#34d399", ring: "#f5efe6" },
  optional: { label: "可潜行规避 / 通缉风险", short: "可潜", color: "#fbbf24", ring: "#fbbf24" },
  required: { label: "必战清场 / 守卫据点", short: "必战", color: "#fb7185", ring: "#ef4444" },
};

export const CHAPTER_META: Array<{ num: 0 | 1 | 2 | 3 | 5; label: string; short: string; sub: string }> = [
  { num: 0, label: "全章", short: "全章", sub: "全部 5 章" },
  { num: 1, label: "CH1", short: "CH1", sub: "莱昂尼达群岛" },
  { num: 2, label: "CH2", short: "CH2", sub: "盖尔霍恩港" },
  { num: 3, label: "CH3–4", short: "CH3–4", sub: "罪恶都市阶段" },
  { num: 5, label: "CH5", short: "CH5", sub: "终章全面开放" },
];

export const REGION_META: Record<
  RegionId,
  { label: string; en: string; center: [number, number]; zoom: number }
> = {
  vice_city: { label: "罪恶都市", en: "Vice City", center: [500, 488], zoom: 1.8 },
  port_gellhorn: { label: "盖尔霍恩港", en: "Port Gellhorn", center: [308, 392], zoom: 2.1 },
  ambrosia: { label: "安布罗西亚", en: "Ambrosia", center: [438, 386], zoom: 1.9 },
  leonida_keys: { label: "莱昂尼达群岛", en: "Leonida Keys", center: [418, 706], zoom: 1.9 },
  grassrivers: { label: "草河沼泽", en: "Grassrivers", center: [375, 585], zoom: 1.5 },
  mount_kalaga: { label: "卡拉加山", en: "Mount Kalaga", center: [425, 272], zoom: 1.6 },
};

export const PAYOUT_LABEL: Record<PayoutRating, { text: string; color: string }> = {
  high: { text: "高溢价", color: "text-emerald-300 bg-emerald-500/20 border-emerald-400/30" },
  medium: { text: "中等", color: "text-amber-300 bg-amber-500/20 border-amber-400/30" },
  low: { text: "偏低", color: "text-orange-300 bg-orange-500/20 border-orange-400/30" },
  very_low: { text: "极低", color: "text-rose-300 bg-rose-500/20 border-rose-400/30" },
  special: { text: "专收", color: "text-cyan-300 bg-cyan-500/20 border-cyan-400/30" },
};

export function formatMoney(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2).replace(/\.?0+$/, "")}M`;
  if (n >= 10_000) return `$${(n / 1000).toFixed(n % 1000 === 0 ? 0 : 1)}k`;
  return `$${n.toLocaleString("en-US")}`;
}

export function formatMoneyRange(min: number, max: number): string {
  if (max <= 0) return "—";
  if (min === max || min <= 0) return formatMoney(max);
  return `${formatMoney(min)}–${formatMoney(max)}`;
}

export function formatExactRange(min: number, max: number): string {
  if (max <= 0) return "—";
  if (min === max || min <= 0) return `$${max.toLocaleString("en-US")}`;
  return `$${min.toLocaleString("en-US")} – $${max.toLocaleString("en-US")}`;
}
