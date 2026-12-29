import { AlertTriangle, CheckCircle2, Compass, Eye, EyeOff, Lock, Sparkles, X } from "lucide-react";
import { CHAPTER_META } from "../constants";
import { MILESTONE_META, recommendedMilestonesForChapter } from "../progression";
import type { ChapterNum, FilterState, MilestoneKey } from "../types";

interface ProgressModalProps {
  filters: FilterState;
  unlockedVisibleCount: number;
  lockedCountTotal: number;
  milestoneCounts: Record<MilestoneKey, number>;
  chapterCounts: Record<number, number>;
  extraLoaded: boolean;
  onChange: (patch: Partial<FilterState>) => void;
  onChapterPick: (ch: ChapterNum | 0) => void;
  onClose: () => void;
}

export function ProgressModal({
  filters,
  unlockedVisibleCount,
  lockedCountTotal,
  milestoneCounts,
  chapterCounts,
  extraLoaded,
  onChange,
  onChapterPick,
  onClose,
}: ProgressModalProps) {
  const modeKey: "only_unlocked" | "preview" | "exact" =
    filters.chapterMode === "exact" ? "exact" : filters.hideLockedByChapter ? "only_unlocked" : "preview";

  const setMode = (mode: "only_unlocked" | "preview" | "exact") => {
    if (mode === "only_unlocked") {
      onChange({ chapterMode: "up_to", hideLockedByChapter: true });
    } else if (mode === "preview") {
      onChange({ chapterMode: "up_to", hideLockedByChapter: false });
    } else {
      onChange({ chapterMode: "exact", hideLockedByChapter: false });
    }
  };

  const toggleMilestone = (key: MilestoneKey) => {
    onChange({
      milestones: { ...filters.milestones, [key]: !filters.milestones[key] },
    });
  };

  const handleResetRecommended = () => {
    onChange({ milestones: recommendedMilestonesForChapter(filters.chapter) });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4" onClick={onClose}>
      <div
        className="glass-panel w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl overflow-hidden max-h-[88dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2">
            <Compass className="h-4 w-4 text-cyan-300" />
            <h3 className="text-[15px] font-bold text-[#f5efe6]">我的主线进度</h3>
          </div>
          <button type="button" onClick={onClose} aria-label="关闭进度设置" className="p-1.5 text-slate-400 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto nice-scroll p-4 pb-8 sm:pb-4 space-y-4 text-[12.5px] pb-safe">
          {/* Chapter picker */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold tracking-wider text-slate-400">当前打到哪一章</span>
              <span className="text-[10.5px] text-slate-500">切换后自动匹配推荐工具状态</span>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {CHAPTER_META.map((ch) => {
                const active = filters.chapter === ch.num;
                const cnt = chapterCounts[ch.num] ?? 0;
                return (
                  <button
                    key={ch.num}
                    type="button"
                    onClick={() => onChapterPick(ch.num)}
                    className={`rounded-xl border px-1.5 py-2 text-center transition ${
                      active
                        ? "border-[#22d3ee]/80 bg-[#22d3ee]/20 text-white shadow-[0_0_12px_rgba(34,211,238,0.2)]"
                        : "border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.08]"
                    }`}
                  >
                    <div className="text-[11.5px] font-bold leading-tight">{ch.short}</div>
                    <div className="mt-0.5 text-[9.5px] font-mono text-slate-400">{cnt}</div>
                  </button>
                );
              })}
            </div>
            {filters.chapter > 0 && (
              <p className="text-[11px] text-slate-400">
                当前阶段：{CHAPTER_META.find((c) => c.num === filters.chapter)?.sub ?? ""}
                {filters.chapter === 3 ? "（罪恶都市主线阶段统一归类于 CH3–4）" : ""}
              </p>
            )}
          </div>

          {/* CH1 Cash reset alert */}
          {filters.chapter === 1 && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-[11.5px] text-amber-200 leading-relaxed">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-300" />
              <span>CH1→CH2 存在资产/现金重置风险，现阶段建议优先拿<strong>永久独特武器</strong>，大额现金/赃物可先规划路线等进 CH2/CH3 再扫。</span>
            </div>
          )}

          {/* Display mode */}
          {filters.chapter > 0 && (
            <div className="space-y-2">
              <span className="text-[11px] font-semibold tracking-wider text-slate-400">未解锁点位怎么显示</span>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ["only_unlocked", "只看能拿", EyeOff],
                    ["preview", "置灰预览", Eye],
                    ["exact", "仅看本章", Sparkles],
                  ] as const
                ).map(([key, label, Icon]) => {
                  const active = modeKey === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setMode(key)}
                      className={`inline-flex items-center justify-center gap-1 rounded-xl border py-2 px-1 text-[11.5px] font-medium transition ${
                        active
                          ? "border-emerald-400/60 bg-emerald-500/20 text-emerald-200"
                          : "border-white/10 bg-white/[0.03] text-slate-400 hover:bg-white/[0.07]"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 4 Key Mission / Tool Milestones */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold tracking-wider text-slate-400">已解锁的关键任务 / 工具</span>
              {filters.chapter > 0 && (
                <button
                  type="button"
                  onClick={handleResetRecommended}
                  className="text-[10.5px] text-cyan-300 hover:underline"
                >
                  恢复本章默认
                </button>
              )}
            </div>

            {filters.chapter === 0 ? (
              <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-[11.5px] text-slate-400 leading-relaxed">
                当前处于「全章自由浏览」模式，所有点位均已展开。选择你当前打到的章节后，可精准勾选已解锁的潜水装备、切割工具和制毒暗坊线。
              </div>
            ) : (
              <div className="space-y-1.5">
                {filters.chapter === 3 && (
                  <p className="text-[11px] text-cyan-200/85">
                    刚进第 3 章时切割工具与暗坊线尚未开启，做完对应主线后再手动勾选即可。
                  </p>
                )}
                {MILESTONE_META.map((m) => {
                  const on = filters.milestones[m.key];
                  const chTooLow = filters.chapter < m.minChapter;
                  const affected = milestoneCounts[m.key] ?? 0;
                  return (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => toggleMilestone(m.key)}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition ${
                        on
                          ? "border-emerald-400/40 bg-emerald-500/10 text-[#f5efe6]"
                          : "border-white/10 bg-white/[0.025] text-slate-400 hover:bg-white/[0.06]"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-[12.5px] font-semibold">
                          {on ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300 shrink-0" />
                          ) : (
                            <Lock className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                          )}
                          <span className="truncate">{m.label}</span>
                          {chTooLow && !on && (
                            <span className="rounded bg-white/10 px-1 py-0.5 text-[9.5px] font-normal text-slate-400 shrink-0">
                              通常CH{m.minChapter}+
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-[10.5px] text-slate-400">
                          {m.chapterHint} · {m.desc}
                        </div>
                      </div>
                      <span className="font-mono text-[10.5px] px-1.5 py-0.5 rounded bg-white/[0.06] text-slate-300 shrink-0">
                        {affected}
                      </span>
                    </button>
                  );
                })}
                {!extraLoaded && (
                  <p className="text-[10px] text-slate-500">
                    注：右侧数字仅统计已加载的核心库（开启「全量扩展隐藏收集」后，切割工具将同步控制 419+ 个集装箱与箱内藏品）。
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Live summary & CTA */}
          <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3 flex items-center justify-between gap-2 text-[12px]">
            <div className="min-w-0">
              <div className="text-slate-200">
                当前筛下可拿 <strong className="font-mono text-emerald-300">{unlockedVisibleCount}</strong> 处
              </div>
              {filters.chapter > 0 && lockedCountTotal > 0 && (
                <div className="text-[10.5px] text-slate-400">
                  另有 <span className="font-mono text-amber-300">{lockedCountTotal}</span> 处未解锁
                  {filters.chapterMode === "exact" ? "（非本章阶段）" : filters.hideLockedByChapter ? "（已隐藏）" : "（已置灰）"}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-gradient-to-r from-[#22d3ee] to-[#10b981] px-4 py-2 text-[12.5px] font-bold text-[#061522] shrink-0 active:scale-95 transition"
            >
              完成
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
