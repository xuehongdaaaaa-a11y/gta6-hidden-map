import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Car,
  Check,
  CheckCircle2,
  Copy,
  Crosshair,
  Link2,
  Lock,
  MapPin,
  Navigation,
  Shield,
  Sparkles,
  Star,
  Store,
  Trash2,
  Watch,
  Wrench,
  X,
} from "lucide-react";
import { CATEGORY_META, COMBAT_META, PAYOUT_LABEL, REGION_META, formatExactRange } from "../constants";
import { INFO_KEY_META, type UnlockStatus } from "../progression";
import type { ChapterNum, FenceContact, HiddenLocation, MilestoneKey } from "../types";

interface DetailDrawerProps {
  location: HiddenLocation | null;
  fence: FenceContact | null;
  collected: boolean;
  starred: boolean;
  currentChapter: ChapterNum | 0;
  unlockStatus?: UnlockStatus;
  onToggleCollected: (id: string) => void;
  onToggleStarred: (id: string) => void;
  onNextNearby: (item: HiddenLocation) => void;
  onEnableFences: () => void;
  onOpenProgress?: () => void;
  onUnlockMilestones?: (keys: MilestoneKey[]) => void;
  onDeleteCustom?: (id: string) => void;
  onStartRelocate?: (item: HiddenLocation) => void;
  onClose: () => void;
}

function CopyButton({ value, label }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      // fallback
    }
  };
  return (
    <button
      type="button"
      onClick={handleCopy}
      className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1.5 font-mono text-[13px] font-bold text-amber-200 hover:bg-amber-500/25 active:scale-95 transition"
    >
      {label && <span className="font-sans text-[11px] font-normal text-amber-300/80">{label}</span>}
      <span>{value}</span>
      {copied ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5 opacity-80" />}
    </button>
  );
}

export function DetailDrawer({
  location,
  fence,
  collected,
  starred,
  currentChapter,
  unlockStatus,
  onToggleCollected,
  onToggleStarred,
  onNextNearby,
  onEnableFences,
  onOpenProgress,
  onUnlockMilestones,
  onDeleteCustom,
  onStartRelocate,
  onClose,
}: DetailDrawerProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  useEffect(() => {
    setImgFailed(false);
    setLinkCopied(false);
  }, [location?.id]);

  if (!location && !fence) return null;

  if (fence) {
    return (
      <div className="flex flex-col flex-1 min-h-0">
        <div className="flex items-start justify-between gap-3 px-4 pt-3.5 pb-3 border-b border-white/10 shrink-0">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 rounded-md bg-slate-500/20 border border-slate-400/30 px-2 py-0.5 text-[10.5px] font-semibold text-slate-200">
              <Store className="h-3 w-3" /> 辅助参考 · {fence.fenceKind === "goods" ? "赃物销赃点" : fence.fenceKind === "vehicle" ? "黑车买家" : "海底宝藏买家"}
            </div>
            <h2 className="mt-1.5 text-[16px] font-bold text-[#f5efe6] leading-snug">{fence.name}</h2>
            <p className="text-[11.5px] text-slate-400">
              {REGION_META[fence.region].label} · {fence.district} · 第 {fence.minChapter} 章起
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭详情"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto nice-scroll px-4 py-3 pb-10 sm:pb-4 space-y-3 text-[12.5px]">
          {currentChapter > 0 && fence.minChapter > (currentChapter === 3 ? 4 : currentChapter) && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-400/35 bg-rose-500/10 p-2.5 text-[11.5px] text-rose-200">
              <Lock className="h-4 w-4 shrink-0 mt-0.5 text-rose-300" />
              <span>当前进度（CH{currentChapter === 3 ? "3–4" : currentChapter}）尚未解锁该联系人，需推进至第 {fence.minChapter} 章。</span>
            </div>
          )}
          <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3 text-slate-200 leading-relaxed">
            {fence.availabilityNote}
            {fence.doorCode && (
              <div className="mt-2 flex items-center gap-2">
                <CopyButton value={fence.doorCode} label="门禁" />
              </div>
            )}
          </div>

          {fence.fenceKind === "goods" && (
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ["毒品", fence.ratings.narcotics],
                  ["珠宝", fence.ratings.jewelry],
                  ["标记钞票", fence.ratings.marked_bills],
                ] as const
              ).map(([label, rating]) =>
                rating ? (
                  <div
                    key={label}
                    className={`rounded-xl border px-2 py-2 text-center ${PAYOUT_LABEL[rating].color}`}
                  >
                    <div className="text-[10.5px] opacity-85">{label}</div>
                    <div className="mt-0.5 text-[12px] font-bold">{PAYOUT_LABEL[rating].text}</div>
                  </div>
                ) : null,
              )}
            </div>
          )}

          {fence.ratings.vehicles && (
            <div className="rounded-xl border border-yellow-400/25 bg-yellow-500/10 p-3 text-yellow-100 leading-relaxed">
              🚗 {fence.ratings.vehicles}
            </div>
          )}

          {fence.ratings.artifacts && (
            <div className="rounded-xl border border-cyan-400/25 bg-cyan-500/10 p-3 text-cyan-100 leading-relaxed">
              ⚓ {fence.ratings.artifacts}
            </div>
          )}

          <p className="text-slate-300 leading-relaxed">{fence.tip}</p>
          <div className="text-[10.5px] text-slate-500 font-mono">
            地图坐标 ({fence.x.toFixed(1)}, {fence.y.toFixed(1)}) · Open GTA 6 Map (CC BY 4.0)
          </div>
        </div>
      </div>
    );
  }

  const item = location!;
  const catMeta = CATEGORY_META[item.category];
  const combatMeta = COMBAT_META[item.combat];
  const hasCodes = Boolean(item.clues?.safeCodes?.length || item.clues?.pcPassword || item.clues?.keypadCode);

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* Header */}
      <div className="flex items-start justify-between gap-2 px-4 pt-3.5 pb-3 border-b border-white/10 shrink-0">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className="inline-flex items-center rounded-md px-2 py-0.5 text-[10.5px] font-semibold"
              style={{ backgroundColor: catMeta.bgSoft, color: catMeta.color }}
            >
              {catMeta.label}
            </span>
            <span className="rounded-md bg-white/10 px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-cyan-200">
              CH{item.minChapter}+
            </span>
            <span
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold"
              style={{ backgroundColor: `${combatMeta.color}22`, color: combatMeta.color }}
            >
              <Shield className="h-3 w-3" /> {combatMeta.short}
            </span>
            {item.isCustom && (
              <span className="rounded-md bg-amber-500/20 px-1.5 py-0.5 text-[10.5px] font-semibold text-amber-300">
                自定义
              </span>
            )}
          </div>

          <h2 className="mt-1.5 text-[16px] font-bold text-[#f5efe6] leading-snug">{item.name}</h2>
          <p className="text-[11.5px] text-slate-400 truncate">
            {item.nameEn} · {REGION_META[item.region].label}（{item.district}）
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭详情"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Primary action bar */}
      <div className="grid grid-cols-[1fr_auto_auto] gap-2 px-4 py-2.5 border-b border-white/10 bg-white/[0.02] shrink-0">
        <button
          type="button"
          onClick={() => onToggleCollected(item.id)}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-[13px] font-semibold transition active:scale-[0.98] ${
            collected
              ? "bg-emerald-500/25 border border-emerald-400/50 text-emerald-200"
              : "bg-gradient-to-r from-[#ff6b4a] to-[#f59e0b] text-[#081220] shadow-lg"
          }`}
        >
          <CheckCircle2 className="h-4 w-4" />
          {collected ? "已获取（点击撤销）" : "标记为已获取"}
        </button>
        <button
          type="button"
          onClick={() => onToggleStarred(item.id)}
          title={starred ? "取消收藏" : "收藏"}
          className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border transition ${
            starred
              ? "border-yellow-400/60 bg-yellow-400/20 text-yellow-300"
              : "border-white/10 bg-white/[0.05] text-slate-300 hover:bg-white/10"
          }`}
        >
          <Star className={`h-4 w-4 ${starred ? "fill-yellow-300" : ""}`} />
        </button>
        <button
          type="button"
          onClick={() => onNextNearby(item)}
          title="跳到最近未收集的同类型点位"
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.05] text-cyan-300 hover:bg-white/10 transition"
        >
          <Navigation className="h-4 w-4" />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-y-auto nice-scroll px-4 py-3 pb-10 sm:pb-4 space-y-3 text-[12.5px]">
        {/* Progress unlock lock banner */}
        {unlockStatus && !unlockStatus.unlocked && (
          <div className="rounded-xl border border-rose-400/40 bg-rose-500/12 p-3 space-y-2 text-[11.5px]">
            <div className="flex items-center gap-1.5 font-bold text-rose-200">
              <Lock className="h-3.5 w-3.5 shrink-0 text-rose-300" />
              <span>当前主线进度尚未解锁此点位</span>
            </div>
            <ul className="space-y-1 text-rose-100/90 pl-5 list-disc">
              {unlockStatus.reasons.map((r, idx) => (
                <li key={idx}>{r}</li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2 pt-0.5">
              {!unlockStatus.missingChapter && unlockStatus.missingMilestones.length > 0 && onUnlockMilestones && (
                <button
                  type="button"
                  onClick={() => onUnlockMilestones(unlockStatus.missingMilestones)}
                  className="rounded-lg border border-emerald-400/40 bg-emerald-500/20 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/30 transition"
                >
                  我已解锁该能力
                </button>
              )}
              {onOpenProgress && (
                <button
                  type="button"
                  onClick={onOpenProgress}
                  className="rounded-lg border border-white/15 bg-white/[0.06] px-2.5 py-1 text-[11px] text-slate-200 hover:bg-white/10 transition"
                >
                  调整主线进度
                </button>
              )}
            </div>
          </div>
        )}

        {/* Secondary tool & missable secret mission tags */}
        {unlockStatus && unlockStatus.infoKeys.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {unlockStatus.infoKeys.map((k) => {
              const info = INFO_KEY_META[k];
              return (
                <span
                  key={k}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10.5px] font-semibold ${
                    info.tone === "rose"
                      ? "border-rose-400/40 bg-rose-500/15 text-rose-200"
                      : "border-amber-400/35 bg-amber-500/12 text-amber-200"
                  }`}
                >
                  <AlertTriangle className="h-3 w-3 shrink-0" />
                  {info.label}
                </span>
              );
            })}
          </div>
        )}

        {currentChapter === 1 && item.totalMax >= 5000 && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-400/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-200 leading-relaxed">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-300" />
            <span>CH1→CH2 有现金重置风险，若还没准备过章，高额现金点可先收藏等 CH2+ 再取。</span>
          </div>
        )}

        {/* Value breakdown */}
        {item.totalMax > 0 && (
          <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/[0.07] p-3 space-y-1.5">
            <div className="flex items-baseline justify-between">
              <span className="text-[11px] font-semibold text-emerald-300">预估收益金额</span>
              <span className="font-mono text-[16px] font-extrabold text-amber-300">
                {formatExactRange(item.totalMin, item.totalMax)}
              </span>
            </div>
            {(item.cashMax > 0 || item.lootMax > 0) && (
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-300">
                {item.cashMax > 0 && (
                  <span>现金/总估：<strong className="font-mono text-white">{formatExactRange(item.cashMin, item.cashMax)}</strong></span>
                )}
                {item.lootMax > 0 && (
                  <span>赃物销赃：<strong className="font-mono text-emerald-200">{formatExactRange(item.lootMin, item.lootMax)}</strong></span>
                )}
              </div>
            )}
            {item.lootItems.some((l) => l.fenceTip) && (
              <button
                type="button"
                onClick={onEnableFences}
                className="mt-1 inline-flex items-center gap-1 text-[11px] text-cyan-300 hover:underline"
              >
                <Store className="h-3 w-3" /> 一键开启销赃联系人图层查看高价买家
              </button>
            )}
          </div>
        )}

        {/* Safe codes / passwords */}
        {hasCodes && (
          <div className="rounded-xl border border-amber-400/30 bg-amber-500/[0.07] p-3 space-y-2">
            <div className="text-[11px] font-semibold text-amber-300">密码与门禁（点击复制）</div>
            <div className="flex flex-wrap gap-2">
              {item.clues?.pcPassword && <CopyButton value={item.clues.pcPassword} label="电脑" />}
              {item.clues?.safeCodes?.map((code) => (
                <CopyButton key={code} value={code} label="保险箱" />
              ))}
              {item.clues?.keypadCode && <CopyButton value={item.clues.keypadCode} label="门禁" />}
            </div>
            {item.clues?.codeNote && <p className="text-[11px] text-amber-100/75">{item.clues.codeNote}</p>}
          </div>
        )}

        {/* Weapons */}
        {item.weapons.length > 0 && (
          <div className="rounded-xl border border-orange-400/25 bg-orange-500/[0.07] p-3 space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-orange-300">
              <Crosshair className="h-3.5 w-3.5" /> 可获武器
            </div>
            {item.weapons.map((w) => (
              <div key={w.name} className="flex items-start justify-between gap-2 text-[12px]">
                <div>
                  <span className="font-semibold text-[#f5efe6]">{w.name}</span>
                  {w.weaponClass && <span className="ml-1.5 text-[11px] text-slate-400">({w.weaponClass})</span>}
                  {w.note && <div className="text-[11px] text-slate-400">{w.note}</div>}
                </div>
                {w.isPermanentVariant && (
                  <span className="shrink-0 rounded bg-yellow-400/20 px-1.5 py-0.5 text-[10px] font-semibold text-yellow-300">
                    永久金标
                  </span>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Bonus vehicle / watch */}
        {(item.bonusVehicle || item.bonusWatch) && (
          <div className="flex flex-col gap-1.5 rounded-xl bg-white/[0.04] border border-white/10 p-2.5 text-[12px]">
            {item.bonusVehicle && (
              <div className="flex items-center gap-2 text-slate-200">
                <Car className="h-3.5 w-3.5 text-yellow-300 shrink-0" />
                <span>附加稀有载具：<strong>{item.bonusVehicle}</strong></span>
              </div>
            )}
            {item.bonusWatch && (
              <div className="flex items-center gap-2 text-slate-200">
                <Watch className="h-3.5 w-3.5 text-cyan-300 shrink-0" />
                <span>附加奢华腕表：<strong>{item.bonusWatch}</strong></span>
              </div>
            )}
          </div>
        )}

        {/* Summary & Access Guide */}
        <div className="space-y-2">
          <div>
            <div className="text-[11px] font-semibold text-slate-400 mb-0.5">点位说明</div>
            <p className="text-slate-200 leading-relaxed">{item.summary}</p>
          </div>
          <div>
            <div className="text-[11px] font-semibold text-slate-400 mb-0.5">获取路线 / 技巧</div>
            <p className="text-slate-300 leading-relaxed">{item.accessGuide}</p>
          </div>
        </div>

        {/* Combat & Tool requirement */}
        <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3 space-y-1.5 text-[12px]">
          <div className="flex items-center gap-2 font-medium" style={{ color: combatMeta.color }}>
            <Shield className="h-3.5 w-3.5 shrink-0" />
            <span>{combatMeta.label}</span>
          </div>
          <p className="text-[11.5px] text-slate-300 leading-relaxed">{item.combatNote}</p>
          {item.requiresTool && (
            <div className="flex items-start gap-2 pt-1.5 border-t border-white/10 text-amber-200 text-[11.5px]">
              <Wrench className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              <span>前置工具：<strong>{item.requiresTool}</strong></span>
            </div>
          )}
        </div>

        {/* Warnings */}
        {item.warnings.length > 0 && (
          <div className="space-y-1.5">
            {item.warnings.map((w, i) => (
              <div
                key={i}
                className="flex items-start gap-2 rounded-xl border border-amber-400/30 bg-amber-500/10 p-2.5 text-[11.5px] leading-relaxed text-amber-200"
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-300" />
                <span>{w}</span>
              </div>
            ))}
          </div>
        )}

        {/* Screenshot if available from Open GTA 6 Map */}
        {item.screenshotUrl && !imgFailed && (
          <div className="space-y-1">
            <div className="text-[11px] font-semibold text-slate-400">社区实拍参考（CC BY 4.0）</div>
            <img
              src={item.screenshotUrl}
              alt={item.name}
              loading="lazy"
              className="w-full rounded-xl border border-white/10 bg-slate-900 object-cover max-h-48"
              onError={() => setImgFailed(true)}
            />
          </div>
        )}

        {/* Original description & metadata */}
        <div className="rounded-xl bg-white/[0.03] border border-white/[0.08] p-2.5 text-[10.5px] text-slate-400 space-y-1">
          <div className="flex items-center gap-1.5 text-slate-300">
            <Sparkles className="h-3 w-3 text-cyan-300" />
            <span>
              置信度：{item.verificationStatus === "verified" ? "多源核验 (Verified)" : "社区反馈 (Community)"}
            </span>
          </div>
          <div>收录原因：{item.hiddenReason}</div>
          {item.originalDescription && (
            <div className="text-slate-500 break-words">原文参考：{item.originalDescription}</div>
          )}
          <div className="flex flex-col gap-0.5 pt-1 font-mono text-slate-500">
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3 w-3 shrink-0" /> ({item.x.toFixed(1)}, {item.y.toFixed(1)})
            </span>
            <span className="font-sans">{item.sourceRef}</span>
          </div>
        </div>

        {/* Calibration & Custom controls */}
        <div className="flex flex-wrap gap-2 pb-1">
          <button
            type="button"
            onClick={async () => {
              const url = `${window.location.origin}${window.location.pathname}?loc=${encodeURIComponent(item.id)}`;
              try {
                await navigator.clipboard.writeText(url);
                setLinkCopied(true);
                setTimeout(() => setLinkCopied(false), 1400);
              } catch {
                // ignore
              }
            }}
            className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-cyan-400/25 bg-cyan-500/10 py-2 text-[11.5px] text-cyan-200 hover:bg-cyan-500/20 transition"
          >
            {linkCopied ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Link2 className="h-3.5 w-3.5" />}
            {linkCopied ? "已复制链接" : "复制直达链接"}
          </button>
          {onStartRelocate && (
            <button
              type="button"
              onClick={() => onStartRelocate(item)}
              className="flex-1 rounded-lg border border-white/10 bg-white/[0.04] py-2 text-[11.5px] text-slate-300 hover:bg-white/10 transition"
            >
              📍 微调坐标
            </button>
          )}
          {item.isCustom && onDeleteCustom && (
            <button
              type="button"
              onClick={() => onDeleteCustom(item.id)}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-[11.5px] text-rose-300 hover:bg-rose-500/20 transition"
            >
              <Trash2 className="h-3.5 w-3.5" /> 删除
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
