import { useState } from "react";
import {
  Anchor,
  Box,
  Car,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Coins,
  Crosshair,
  FlaskConical,
  KeyRound,
  Loader2,
  Lock,
  Package,
  Search,
  ShieldAlert,
  Sparkles,
  Star,
  Store,
  Watch,
  X,
} from "lucide-react";
import { CATEGORY_META, CHAPTER_META, COMBAT_META, CORE_CATEGORIES, EXTRA_CATEGORIES, REGION_META, formatMoney } from "../constants";
import { MILESTONE_META } from "../progression";
import type { ChapterNum, CombatLevel, CoreCategoryId, ExtraCategoryId, FilterState, MilestoneKey, RegionId } from "../types";

export interface DataMetaSummary {
  updatedAt: string;
  upstreamLastModified?: string | null;
  upstreamEtag?: string | null;
  coreTotal: number;
  extraTotal: number;
  grandTotal: number;
  richScoopCount: number;
  coreCounts: Record<string, number>;
  extraCounts: Record<string, number>;
}

interface FilterPanelProps {
  filters: FilterState;
  meta: DataMetaSummary | null;
  totalLoadedCount: number;
  visibleCount: number;
  collectedInVisible: number;
  remainingValueMax: number;
  categoryCounts: Record<CoreCategoryId, number>;
  extraLoading: boolean;
  lockedHiddenCount: number;
  onChange: (next: Partial<FilterState>) => void;
  onChapterPick: (ch: ChapterNum | 0) => void;
  onOpenProgress: () => void;
  onFlyRegion: (region: RegionId | "all") => void;
  onQuickPreset: (preset: "safe_early" | "big_cash" | "free_weapons" | "free_vehicles" | "all") => void;
}

const CORE_ICON: Record<CoreCategoryId, typeof Crosshair> = {
  weapon: Crosshair,
  gang: ShieldAlert,
  safe: Lock,
  stash: Sparkles,
  lab: FlaskConical,
  treasure: Anchor,
  vehicle: Car,
};

const EXTRA_ICON: Record<ExtraCategoryId, typeof Box> = {
  watch: Watch,
  scoop: Box,
  flamingo: Sparkles,
  doubloon: Coins,
  extra_safe: Lock,
  extra_stash: Package,
  extra_vehicle: Car,
  lootbox: Box,
};

const VALUE_STEPS = [
  { val: 0, label: "不限" },
  { val: 1000, label: "≥$1k" },
  { val: 5000, label: "≥$5k" },
  { val: 15000, label: "≥$15k" },
  { val: 30000, label: "≥$30k" },
];

export function FilterPanel({
  filters,
  meta,
  totalLoadedCount,
  visibleCount,
  collectedInVisible,
  remainingValueMax,
  categoryCounts,
  extraLoading,
  lockedHiddenCount,
  onChange,
  onChapterPick,
  onOpenProgress,
  onFlyRegion,
  onQuickPreset,
}: FilterPanelProps) {
  const [extrasOpen, setExtrasOpen] = useState(() => EXTRA_CATEGORIES.some((k) => filters.extras[k]));

  const toggleCategory = (cat: CoreCategoryId) => {
    onChange({ categories: { ...filters.categories, [cat]: !filters.categories[cat] } });
  };

  const toggleExtra = (cat: ExtraCategoryId) => {
    onChange({ extras: { ...filters.extras, [cat]: !filters.extras[cat] } });
  };

  const toggleCombat = (c: CombatLevel) => {
    onChange({ combat: { ...filters.combat, [c]: !filters.combat[c] } });
  };

  const pct = visibleCount > 0 ? Math.round((collectedInVisible / visibleCount) * 100) : 0;
  const activeExtraCount = EXTRA_CATEGORIES.filter((k) => filters.extras[k]).length;

  return (
    <div className="flex-1 overflow-y-auto nice-scroll px-3.5 py-3 space-y-4">
      {/* Progress summary */}
      <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3">
        <div className="flex items-baseline justify-between">
          <span className="text-[11px] text-slate-400">当前筛选进度</span>
          <span className="font-mono text-xs font-semibold text-emerald-300">
            {collectedInVisible} / {visibleCount} ({pct}%)
          </span>
        </div>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#22d3ee] via-[#10b981] to-[#facc15] transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
        <div className="mt-2 flex items-center justify-between text-[11px]">
          <span className="text-slate-400">剩余最高估值</span>
          <span className="font-mono font-semibold text-amber-300">{formatMoney(remainingValueMax)}</span>
        </div>
        {meta && (
          <div className="mt-1.5 pt-1.5 border-t border-white/[0.07] text-[10px] text-slate-500 flex justify-between">
            <span>全库共 {meta.grandTotal.toLocaleString()} 处隐藏点</span>
            <span>更新 {meta.updatedAt}</span>
          </div>
        )}
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
        <input
          type="text"
          value={filters.search}
          onChange={(e) => onChange({ search: e.target.value })}
          placeholder="搜武器 / 地名 / 密码（如 6969）..."
          className="w-full rounded-xl bg-white/[0.06] border border-white/10 py-2.5 pl-9 pr-8 text-[13px] text-[#f5efe6] placeholder:text-slate-500 focus:border-[#22d3ee]/60 focus:outline-none focus:ring-1 focus:ring-[#22d3ee]/40"
        />
        {filters.search && (
          <button
            type="button"
            onClick={() => onChange({ search: "" })}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Quick presets */}
      <div className="space-y-1.5">
        <span className="text-[11px] font-semibold tracking-wider text-slate-400">快捷场景</span>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onQuickPreset("safe_early")}
            className="rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-2 text-left text-[11.5px] font-medium text-emerald-200 hover:bg-emerald-500/20 transition"
          >
            🛡️ 前期无战白嫖
          </button>
          <button
            type="button"
            onClick={() => onQuickPreset("free_weapons")}
            className="rounded-lg border border-orange-400/25 bg-orange-500/10 px-2.5 py-2 text-left text-[11.5px] font-medium text-orange-200 hover:bg-orange-500/20 transition"
          >
            🔫 全图隐藏武器
          </button>
          <button
            type="button"
            onClick={() => onQuickPreset("big_cash")}
            className="rounded-lg border border-amber-400/25 bg-amber-500/10 px-2.5 py-2 text-left text-[11.5px] font-medium text-amber-200 hover:bg-amber-500/20 transition"
          >
            💰 大额点位 ≥$10k
          </button>
          <button
            type="button"
            onClick={() => onQuickPreset("free_vehicles")}
            className="rounded-lg border border-sky-400/25 bg-sky-500/10 px-2.5 py-2 text-left text-[11.5px] font-medium text-sky-200 hover:bg-sky-500/20 transition"
          >
            🏎️ 特殊载具/组装车
          </button>
          <button
            type="button"
            onClick={() => onQuickPreset("all")}
            className="col-span-2 rounded-lg border border-white/10 bg-white/[0.05] px-2.5 py-1.5 text-center text-[11.5px] font-medium text-slate-200 hover:bg-white/10 transition"
          >
            🗺️ 恢复全部核心隐藏点
          </button>
        </div>
      </div>

      {/* Chapter Filter */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold tracking-wider text-slate-400">主线章节与解锁</span>
          <button
            type="button"
            onClick={onOpenProgress}
            className="text-[10.5px] text-cyan-300 hover:underline"
          >
            细调任务/工具 ›
          </button>
        </div>
        <div className="grid grid-cols-5 gap-1">
          {CHAPTER_META.map((ch) => {
            const active = filters.chapter === ch.num;
            return (
              <button
                key={ch.num}
                type="button"
                onClick={() => onChapterPick(ch.num)}
                className={`rounded-lg border px-1 py-1.5 text-center transition ${
                  active
                    ? "border-[#22d3ee]/70 bg-[#22d3ee]/20 text-white"
                    : "border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.08]"
                }`}
              >
                <div className="text-[11px] font-bold">{ch.short}</div>
              </button>
            );
          })}
        </div>
        {filters.chapter > 0 && (
          <div className="space-y-1.5 pt-0.5">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex rounded-lg bg-white/[0.05] p-0.5 text-[10.5px]">
                <button
                  type="button"
                  onClick={() => onChange({ chapterMode: "up_to" })}
                  className={`rounded-md px-2 py-0.5 transition ${filters.chapterMode === "up_to" ? "bg-[#22d3ee]/25 text-cyan-200 font-medium" : "text-slate-400"}`}
                >
                  截止本章
                </button>
                <button
                  type="button"
                  onClick={() => onChange({ chapterMode: "exact", hideLockedByChapter: false })}
                  className={`rounded-md px-2 py-0.5 transition ${filters.chapterMode === "exact" ? "bg-[#22d3ee]/25 text-cyan-200 font-medium" : "text-slate-400"}`}
                >
                  仅看本章
                </button>
              </div>
              {filters.chapterMode === "up_to" && (
                <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                  <span>只看能拿</span>
                  <input
                    type="checkbox"
                    checked={filters.hideLockedByChapter}
                    onChange={(e) => onChange({ hideLockedByChapter: e.target.checked })}
                    className="h-3.5 w-3.5 accent-[#22d3ee]"
                  />
                </label>
              )}
            </div>
            <div className="flex flex-wrap gap-1">
              {MILESTONE_META.map((m) => {
                const on = filters.milestones[m.key];
                return (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => onChange({ milestones: { ...filters.milestones, [m.key as MilestoneKey]: !on } })}
                    className={`rounded-md border px-1.5 py-0.5 text-[10px] transition ${
                      on
                        ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
                        : "border-white/10 bg-white/[0.02] text-slate-500 line-through"
                    }`}
                  >
                    {m.shortLabel}
                  </button>
                );
              })}
            </div>
            {lockedHiddenCount > 0 && (
              <div className="text-[10.5px] text-amber-200/80">
                已按当前进度过滤 {lockedHiddenCount} 处未解锁点位
              </div>
            )}
          </div>
        )}
        {filters.chapter === 1 && (
          <div className="rounded-lg border border-amber-400/30 bg-amber-500/10 px-2.5 py-2 text-[11px] leading-relaxed text-amber-200">
            ⚠️ 提示：CH1→CH2 存在资产/现金重置风险，早期建议优先拿<strong>永久独特武器</strong>。
          </div>
        )}
      </div>

      {/* Core Categories */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold tracking-wider text-slate-400">核心高价值隐藏（默认开启）</span>
          <div className="flex gap-2 text-[10.5px]">
            <button
              type="button"
              onClick={() =>
                onChange({ categories: { weapon: true, gang: true, safe: true, stash: true, lab: true, treasure: true, vehicle: true } })
              }
              className="text-cyan-300 hover:underline"
            >
              全选
            </button>
            <button
              type="button"
              onClick={() =>
                onChange({ categories: { weapon: false, gang: false, safe: false, stash: false, lab: false, treasure: false, vehicle: false } })
              }
              className="text-slate-400 hover:underline"
            >
              清空
            </button>
          </div>
        </div>
        <div className="space-y-1">
          {CORE_CATEGORIES.map((cat) => {
            const metaItem = CATEGORY_META[cat];
            const Icon = CORE_ICON[cat];
            const on = filters.categories[cat];
            return (
              <button
                key={cat}
                type="button"
                onClick={() => toggleCategory(cat)}
                className={`flex w-full items-center justify-between rounded-xl border px-2.5 py-2 text-left transition ${
                  on
                    ? "border-white/15 bg-white/[0.06] text-[#f5efe6]"
                    : "border-transparent bg-white/[0.02] text-slate-500 hover:bg-white/[0.04]"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                    style={{ backgroundColor: on ? metaItem.bgSoft : "rgba(255,255,255,0.05)", color: on ? metaItem.color : "#64748b" }}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[12px] font-medium truncate">{metaItem.label}</div>
                    {cat === "weapon" && (
                      <div className="text-[10px] text-slate-400 truncate">自动联动据点内掉落武器</div>
                    )}
                  </div>
                </div>
                <span className="font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded bg-white/[0.06] text-slate-300 shrink-0">
                  {categoryCounts[cat]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Extended Lazy-loaded Hidden Content */}
      <div className="rounded-xl border border-white/10 bg-white/[0.025] overflow-hidden">
        <button
          type="button"
          onClick={() => setExtrasOpen((v) => !v)}
          className="flex w-full items-center justify-between px-3 py-2.5 text-left hover:bg-white/[0.04] transition"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-amber-200">
              <span>全量扩展隐藏收集</span>
              {activeExtraCount > 0 && (
                <span className="rounded bg-amber-500/25 px-1.5 py-0.5 text-[10px] text-amber-200">
                  已开 {activeExtraCount}
                </span>
              )}
              {extraLoading && <Loader2 className="h-3 w-3 animate-spin text-cyan-300" />}
            </div>
            <div className="text-[10px] text-slate-400">
              按需懒加载 · 补齐剩余 {(meta?.extraTotal ?? 2386).toLocaleString()} 处隐藏点
            </div>
          </div>
          {extrasOpen ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
        </button>

        {extrasOpen && (
          <div className="px-2 pb-2.5 space-y-1 border-t border-white/[0.07] pt-2">
            {EXTRA_CATEGORIES.map((cat) => {
              const metaItem = CATEGORY_META[cat];
              const Icon = EXTRA_ICON[cat];
              const on = filters.extras[cat];
              const cnt = meta?.extraCounts?.[cat] ?? 0;
              return (
                <div key={cat}>
                  <button
                    type="button"
                    onClick={() => toggleExtra(cat)}
                    className={`flex w-full items-center justify-between rounded-lg border px-2 py-1.5 text-left transition ${
                      on
                        ? "border-white/15 bg-white/[0.07] text-[#f5efe6]"
                        : "border-transparent bg-transparent text-slate-400 hover:bg-white/[0.04]"
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md"
                        style={{ backgroundColor: on ? metaItem.bgSoft : "rgba(255,255,255,0.04)", color: on ? metaItem.color : "#64748b" }}
                      >
                        <Icon className="h-3 w-3" />
                      </span>
                      <span className="text-[11.5px] font-medium truncate">{metaItem.label}</span>
                    </div>
                    <span className="font-mono text-[10.5px] text-slate-400 shrink-0">{cnt}</span>
                  </button>
                  {cat === "scoop" && on && (
                    <label className="flex items-center justify-between px-3 py-1 text-[10.5px] text-orange-200 cursor-pointer">
                      <span>仅看高价值箱（含枪/车/现金 {meta?.richScoopCount ?? 80} 个）</span>
                      <input
                        type="checkbox"
                        checked={filters.onlyRichScoop}
                        onChange={(e) => onChange({ onlyRichScoop: e.target.checked })}
                        className="h-3.5 w-3.5 accent-orange-400"
                      />
                    </label>
                  )}
                </div>
              );
            })}
            <p className="px-2 pt-1 text-[10px] text-slate-500">
              当前内存已加载 {totalLoadedCount.toLocaleString()} 条点位；默认关闭以保持首屏清爽与手机省电。
            </p>
          </div>
        )}
      </div>

      {/* Combat Filter */}
      <div className="space-y-2">
        <span className="text-[11px] font-semibold tracking-wider text-slate-400">是否需要战斗</span>
        <div className="grid grid-cols-3 gap-1.5">
          {(["none", "optional", "required"] as CombatLevel[]).map((level) => {
            const metaItem = COMBAT_META[level];
            const on = filters.combat[level];
            return (
              <button
                key={level}
                type="button"
                onClick={() => toggleCombat(level)}
                className={`flex items-center justify-center gap-1.5 rounded-lg border py-2 text-[11.5px] font-medium transition ${
                  on ? "border-white/20 bg-white/[0.08] text-white" : "border-transparent bg-white/[0.02] text-slate-500"
                }`}
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: on ? metaItem.color : "#475569" }} />
                {metaItem.short}
              </button>
            );
          })}
        </div>
      </div>

      {/* Minimum value */}
      <div className="space-y-2">
        <span className="text-[11px] font-semibold tracking-wider text-slate-400">最低估值金额</span>
        <div className="flex flex-wrap gap-1.5">
          {VALUE_STEPS.map((s) => (
            <button
              key={s.val}
              type="button"
              onClick={() => onChange({ minValue: s.val })}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-mono transition ${
                filters.minValue === s.val
                  ? "border-amber-400/60 bg-amber-500/20 text-amber-200"
                  : "border-white/10 bg-white/[0.03] text-slate-400 hover:bg-white/[0.07]"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* Region jump */}
      <div className="space-y-2">
        <span className="text-[11px] font-semibold tracking-wider text-slate-400">区域筛选与飞跃</span>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => onFlyRegion("all")}
            className={`rounded-lg border px-2.5 py-1 text-[11px] transition ${
              filters.region === "all"
                ? "border-cyan-400/60 bg-cyan-500/20 text-cyan-200"
                : "border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.07]"
            }`}
          >
            全图
          </button>
          {(Object.keys(REGION_META) as RegionId[]).map((rid) => (
            <button
              key={rid}
              type="button"
              onClick={() => onFlyRegion(rid)}
              className={`rounded-lg border px-2.5 py-1 text-[11px] transition ${
                filters.region === rid
                  ? "border-cyan-400/60 bg-cyan-500/20 text-cyan-200"
                  : "border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.07]"
              }`}
            >
              {REGION_META[rid].label}
            </button>
          ))}
        </div>
      </div>

      {/* Advanced switches */}
      <div className="space-y-1 pt-1 border-t border-white/10">
        <span className="text-[11px] font-semibold tracking-wider text-slate-400">显示与辅助图层</span>

        <label className="flex items-center justify-between py-1.5 text-[12px] text-slate-200 cursor-pointer">
          <span className="flex items-center gap-2">
            <Store className="h-3.5 w-3.5 text-slate-400" /> 显示销赃联系人（参考层）
          </span>
          <input
            type="checkbox"
            checked={filters.showFences}
            onChange={(e) => onChange({ showFences: e.target.checked })}
            className="h-4 w-4 accent-[#22d3ee]"
          />
        </label>

        <label className="flex items-center justify-between py-1.5 text-[12px] text-slate-200 cursor-pointer">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> 隐藏已收集点位
          </span>
          <input
            type="checkbox"
            checked={filters.hideCollected}
            onChange={(e) => onChange({ hideCollected: e.target.checked })}
            className="h-4 w-4 accent-emerald-400"
          />
        </label>

        <label className="flex items-center justify-between py-1.5 text-[12px] text-slate-200 cursor-pointer">
          <span className="flex items-center gap-2">
            <Star className="h-3.5 w-3.5 text-yellow-400" /> 仅看已收藏
          </span>
          <input
            type="checkbox"
            checked={filters.onlyStarred}
            onChange={(e) => onChange({ onlyStarred: e.target.checked })}
            className="h-4 w-4 accent-yellow-400"
          />
        </label>

        <label className="flex items-center justify-between py-1.5 text-[12px] text-slate-200 cursor-pointer">
          <span className="flex items-center gap-2">
            <KeyRound className="h-3.5 w-3.5 text-orange-400" /> 仅看永久独特武器
          </span>
          <input
            type="checkbox"
            checked={filters.onlyPermanentWeapons}
            onChange={(e) => onChange({ onlyPermanentWeapons: e.target.checked })}
            className="h-4 w-4 accent-orange-400"
          />
        </label>

        <label className="flex items-center justify-between py-1.5 text-[12px] text-slate-300 cursor-pointer">
          <span>隐藏需前置工具点位</span>
          <input
            type="checkbox"
            checked={filters.onlyNoToolRequired}
            onChange={(e) => onChange({ onlyNoToolRequired: e.target.checked })}
            className="h-4 w-4 accent-slate-300"
          />
        </label>

        <label className="flex items-center justify-between py-1.5 text-[12px] text-slate-300 cursor-pointer">
          <span>显示分区边界与地名</span>
          <input
            type="checkbox"
            checked={filters.showDistricts}
            onChange={(e) => onChange({ showDistricts: e.target.checked })}
            className="h-4 w-4 accent-slate-300"
          />
        </label>

        <label className="flex items-center justify-between py-1.5 text-[12px] text-slate-300 cursor-pointer">
          <span>包含终极版限定内容</span>
          <input
            type="checkbox"
            checked={filters.showUltimate}
            onChange={(e) => onChange({ showUltimate: e.target.checked })}
            className="h-4 w-4 accent-slate-300"
          />
        </label>
      </div>

      {/* Visual legend */}
      <div className="rounded-xl bg-white/[0.03] border border-white/10 p-2.5 text-[10.5px] text-slate-400 space-y-1">
        <div className="font-semibold text-slate-300">图例速读（核心点外环 = 战斗）</div>
        <div className="flex flex-wrap gap-x-3 gap-y-1">
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full border-2 border-[#f5efe6]" /> 白环：无战斗
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full border-2 border-dashed border-amber-400" /> 黄虚环：可潜行
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full border-2 border-red-500" /> 红环：必战
          </span>
        </div>
      </div>
    </div>
  );
}
