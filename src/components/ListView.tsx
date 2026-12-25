import { useMemo, useState } from "react";
import { Check, CheckCircle2, Copy, KeyRound, Lock, MapPin, Shield } from "lucide-react";
import { CATEGORY_META, COMBAT_META, REGION_META, formatMoneyRange } from "../constants";
import type { UnlockStatus } from "../progression";
import type { HiddenLocation } from "../types";

interface ListViewProps {
  mode: "list" | "codes";
  items: HiddenLocation[];
  collectedSet: Set<string>;
  unlockStatusMap: Map<string, UnlockStatus>;
  centerUnits: { x: number; y: number };
  onSelect: (item: HiddenLocation) => void;
  onToggleCollected: (id: string) => void;
}

type SortKey = "value" | "distance" | "chapter" | "safe";

function CopyCodePill({ value, label }: { value: string; label?: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      type="button"
      onClick={async (e) => {
        e.stopPropagation();
        try {
          await navigator.clipboard.writeText(value);
          setOk(true);
          setTimeout(() => setOk(false), 1200);
        } catch {
          // ignore
        }
      }}
      className="inline-flex items-center gap-1 rounded-md border border-amber-400/35 bg-amber-500/15 px-2 py-1 font-mono text-[11.5px] font-bold text-amber-200 hover:bg-amber-500/25 active:scale-95 transition"
    >
      {label && <span className="font-sans text-[10px] font-normal text-amber-300/75">{label}</span>}
      {value}
      {ok ? <Check className="h-3 w-3 text-emerald-300" /> : <Copy className="h-3 w-3 opacity-75" />}
    </button>
  );
}

const COMBAT_RANK = { none: 0, optional: 1, required: 2 };

export function ListView({ mode, items, collectedSet, unlockStatusMap, centerUnits, onSelect, onToggleCollected }: ListViewProps) {
  const [sort, setSort] = useState<SortKey>("value");
  const [limit, setLimit] = useState(80);

  const sorted = useMemo(() => {
    const base =
      mode === "codes"
        ? items.filter((i) => i.clues?.safeCodes?.length || i.clues?.pcPassword || i.clues?.keypadCode)
        : items;

    const copy = [...base];
    copy.sort((a, b) => {
      // Push collected and locked items down so unlocked uncollected items shine first
      const aDone = collectedSet.has(a.id) ? 1 : 0;
      const bDone = collectedSet.has(b.id) ? 1 : 0;
      if (mode === "list" && aDone !== bDone) return aDone - bDone;
      const aLock = unlockStatusMap.get(a.id)?.unlocked === false ? 1 : 0;
      const bLock = unlockStatusMap.get(b.id)?.unlocked === false ? 1 : 0;
      if (aLock !== bLock) return aLock - bLock;

      if (sort === "value") return b.totalMax - a.totalMax || a.minChapter - b.minChapter;
      if (sort === "chapter") return a.minChapter - b.minChapter || b.totalMax - a.totalMax;
      if (sort === "safe") return COMBAT_RANK[a.combat] - COMBAT_RANK[b.combat] || b.totalMax - a.totalMax;
      const da = Math.hypot(a.x - centerUnits.x, a.y - centerUnits.y);
      const db = Math.hypot(b.x - centerUnits.x, b.y - centerUnits.y);
      return da - db;
    });
    return copy;
  }, [items, mode, sort, collectedSet, unlockStatusMap, centerUnits]);

  const shown = sorted.slice(0, limit);

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Sort pills */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-1 overflow-x-auto nice-scroll">
          {(
            [
              ["value", "金额↓"],
              ["distance", "最近"],
              ["chapter", "章节"],
              ["safe", "无战优先"],
            ] as Array<[SortKey, string]>
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setSort(k)}
              className={`rounded-lg px-2 py-1 text-[11px] font-medium whitespace-nowrap transition ${
                sort === k ? "bg-[#22d3ee]/20 text-cyan-200 border border-cyan-400/40" : "text-slate-400 hover:bg-white/[0.06] border border-transparent"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="font-mono text-[10.5px] text-slate-400 shrink-0">{sorted.length} 条</span>
      </div>

      {/* Scrollable list */}
      <div className="flex-1 overflow-y-auto nice-scroll p-2.5 space-y-1.5">
        {mode === "codes" && sorted.length === 0 && (
          <div className="rounded-xl bg-white/[0.03] border border-white/10 p-4 text-center text-[12px] text-slate-400">
            当前筛选条件下暂无已知固定密码点位（可在筛选栏打开「保险箱/据点」或重置筛选）。
          </div>
        )}
        {mode === "list" && sorted.length === 0 && (
          <div className="rounded-xl bg-white/[0.03] border border-white/10 p-4 text-center text-[12px] text-slate-400">
            当前筛选无匹配点位。
          </div>
        )}

        {shown.map((item) => {
          const done = collectedSet.has(item.id);
          const uStatus = unlockStatusMap.get(item.id);
          const locked = uStatus ? !uStatus.unlocked : false;
          const catMeta = CATEGORY_META[item.category];
          const combatMeta = COMBAT_META[item.combat];
          const hasValue = item.totalMax > 0;
          return (
            <div
              key={item.id}
              onClick={() => onSelect(item)}
              className={`group rounded-xl border p-2.5 cursor-pointer transition ${
                done
                  ? "border-white/5 bg-white/[0.02] opacity-60 hover:opacity-85"
                  : locked
                    ? "border-rose-400/20 bg-rose-500/[0.04] opacity-75 hover:opacity-100"
                    : "border-white/10 bg-white/[0.04] hover:bg-white/[0.08] hover:border-white/20"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1">
                    <span
                      className="inline-block h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: done ? "#64748b" : catMeta.color }}
                    />
                    <span className="text-[12.5px] font-semibold text-[#f5efe6] truncate">{item.name}</span>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] text-slate-400">
                    <span className="font-mono text-cyan-200/90">CH{item.minChapter}</span>
                    {locked && uStatus?.shortReason && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-rose-500/20 px-1 py-0.2 text-[9.5px] font-semibold text-rose-200">
                        <Lock className="h-2.5 w-2.5" /> 缺 {uStatus.shortReason}
                      </span>
                    )}
                    <span style={{ color: combatMeta.color }} className="inline-flex items-center gap-0.5">
                      <Shield className="h-2.5 w-2.5" /> {combatMeta.short}
                    </span>
                    <span className="inline-flex items-center gap-0.5 truncate">
                      <MapPin className="h-2.5 w-2.5 shrink-0" /> {REGION_META[item.region].label}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {hasValue && (
                    <span className="font-mono text-[11.5px] font-bold text-amber-300">
                      {formatMoneyRange(item.totalMin, item.totalMax)}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleCollected(item.id);
                    }}
                    title={done ? "取消已获取" : "标记已获取"}
                    className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border transition ${
                      done
                        ? "border-emerald-400/50 bg-emerald-500/20 text-emerald-300"
                        : "border-white/10 bg-white/[0.04] text-slate-400 hover:text-emerald-300"
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {(mode === "codes" || item.clues?.safeCodes?.length || item.clues?.pcPassword) && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {mode === "codes" && <KeyRound className="h-3 w-3 text-amber-300/70" />}
                  {item.clues?.pcPassword && <CopyCodePill value={item.clues.pcPassword} label="PC" />}
                  {item.clues?.safeCodes?.map((c) => (
                    <CopyCodePill key={c} value={c} />
                  ))}
                  {item.clues?.keypadCode && <CopyCodePill value={item.clues.keypadCode} label="门禁" />}
                </div>
              )}

              {mode === "list" && item.weapons.length > 0 && (
                <div className="mt-1.5 text-[10.5px] text-orange-200/90 truncate">
                  🔫 {item.weapons.map((w) => w.name).join(" · ")}
                </div>
              )}
            </div>
          );
        })}

        {sorted.length > limit && (
          <button
            type="button"
            onClick={() => setLimit((n) => n + 80)}
            className="w-full rounded-xl border border-white/10 bg-white/[0.04] py-2 text-[11.5px] text-cyan-200 hover:bg-white/10"
          >
            加载更多（剩余 {sorted.length - limit} 条）
          </button>
        )}
      </div>
    </div>
  );
}
