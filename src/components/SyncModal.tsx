import { useRef, useState } from "react";
import { Check, Copy, Download, ExternalLink, Link2, Loader2, RefreshCw, Smartphone, Upload, X } from "lucide-react";
import { LICENSE_URL, REPO_URL } from "../constants";
import type { ChangelogEntry } from "../liveSync";
import { encodeProgressToHash, sanitizeStorySnapshot } from "../storage";
import type { StoryProgressSnapshot, UserProgress } from "../types";
import type { DataMetaSummary } from "./FilterPanel";

interface SyncModalProps {
  progress: UserProgress;
  storyProgress: StoryProgressSnapshot;
  totalLocations: number;
  meta: DataMetaSummary | null;
  changelog: ChangelogEntry[];
  upstreamAvailable: boolean;
  remoteLastModified: string | null;
  liveDeltaCount: number;
  onLivePull: () => Promise<string>;
  onClearLiveDelta: () => void;
  onImport: (data: UserProgress, story?: StoryProgressSnapshot) => void;
  onClearCollected: () => void;
  onClose: () => void;
}

export function SyncModal({
  progress,
  storyProgress,
  totalLocations,
  meta,
  changelog,
  upstreamAvailable,
  remoteLastModified,
  liveDeltaCount,
  onLivePull,
  onClearLiveDelta,
  onImport,
  onClearCollected,
  onClose,
}: SyncModalProps) {
  const [copiedLink, setCopiedLink] = useState(false);
  const [pulling, setPulling] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const shareUrl = encodeProgressToHash(progress.collected, progress.starred, storyProgress);

  const copyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setMsg("已复制进度链接！发送到手机浏览器打开即可同步「已获取/收藏/主线进度」。");
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      setMsg("复制失败，请手动复制下方链接。");
    }
  };

  const handleLivePull = async () => {
    setPulling(true);
    try {
      const summary = await onLivePull();
      setMsg(summary);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "在线检测失败，请稍后重试。");
    } finally {
      setPulling(false);
    }
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify({ ...progress, storyProgress }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `leonida-hidden-map-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMsg("已导出完整备份（含已收集、收藏、主线进度、自定义补点与坐标微调）。");
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<UserProgress> & { storyProgress?: unknown };
      if (!Array.isArray(parsed.collected) || !Array.isArray(parsed.starred)) {
        setMsg("导入失败：JSON 格式不符合进度备份结构。");
        return;
      }
      const importedStory = sanitizeStorySnapshot(parsed.storyProgress);
      onImport(
        {
          collected: parsed.collected,
          starred: parsed.starred,
          customLocations: Array.isArray(parsed.customLocations) ? parsed.customLocations : [],
          coordOverrides: parsed.coordOverrides && typeof parsed.coordOverrides === "object" ? parsed.coordOverrides : {},
        },
        importedStory,
      );
      setMsg(`导入成功！已恢复 ${parsed.collected.length} 条收集进度${importedStory ? "及主线进度设置" : ""}。`);
    } catch {
      setMsg("导入失败：文件无法解析为 JSON。");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4">
      <div className="glass-panel w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl overflow-hidden max-h-[88dvh] flex flex-col">
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-cyan-300" />
            <h3 className="text-[15px] font-bold text-[#f5efe6]">更新中心与跨设备同步</h3>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 text-slate-400 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto nice-scroll p-4 pb-8 sm:pb-4 space-y-4 text-[12.5px] pb-safe">
          {/* Current stats */}
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-white/[0.04] border border-white/10 p-2.5">
              <div className="font-mono text-[17px] font-bold text-emerald-300">{progress.collected.length}</div>
              <div className="text-[10.5px] text-slate-400">已获取 / {totalLocations}</div>
            </div>
            <div className="rounded-xl bg-white/[0.04] border border-white/10 p-2.5">
              <div className="font-mono text-[17px] font-bold text-yellow-300">{progress.starred.length}</div>
              <div className="text-[10.5px] text-slate-400">已收藏</div>
            </div>
            <div className="rounded-xl bg-white/[0.04] border border-white/10 p-2.5">
              <div className="font-mono text-[17px] font-bold text-orange-300">{progress.customLocations.length + liveDeltaCount}</div>
              <div className="text-[10.5px] text-slate-400">补点/增量</div>
            </div>
          </div>

          {/* Auto-update & Live Supplement Card */}
          <div className="space-y-2 rounded-xl bg-white/[0.04] border border-white/10 p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-semibold text-amber-200">
                <RefreshCw className={`h-4 w-4 ${pulling ? "animate-spin" : ""}`} /> 自动更新与即时补充
              </div>
              {upstreamAvailable && (
                <span className="rounded-full bg-cyan-500/25 border border-cyan-400/40 px-2 py-0.5 text-[10px] font-semibold text-cyan-200">
                  发现上游新数据
                </span>
              )}
            </div>
            <div className="text-[11px] text-slate-400 space-y-0.5 leading-relaxed">
              <div>云端 GitHub Actions 自动同步：每日 <strong className="text-slate-200">09:00 / 21:00</strong> 检测上游并自动校验重新部署</div>
              <div>当前数据版本：<span className="font-mono text-slate-300">{meta?.updatedAt || "—"}</span> · 上游快照：<span className="font-mono text-slate-300">{meta?.upstreamLastModified ? new Date(meta.upstreamLastModified).toLocaleString("zh-CN", { hour12: false }) : "待首次同步"}</span></div>
              {remoteLastModified && upstreamAvailable && (
                <div className="text-cyan-300">
                  上游最新：{new Date(remoteLastModified).toLocaleString("zh-CN", { hour12: false })}
                </div>
              )}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={pulling}
                onClick={handleLivePull}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-500/20 border border-amber-400/40 py-2 font-semibold text-amber-200 hover:bg-amber-500/30 disabled:opacity-60 transition"
              >
                {pulling ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                {pulling ? "正在对比上游…" : "立即在线检查并补充新点位"}
              </button>
              {liveDeltaCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onClearLiveDelta();
                    setMsg("已清除浏览器临时补充缓存。");
                  }}
                  className="rounded-xl border border-white/10 bg-white/[0.04] px-2.5 text-[11px] text-slate-300 hover:bg-white/10"
                >
                  清增量({liveDeltaCount})
                </button>
              )}
            </div>

            {changelog.length > 0 && (
              <div className="pt-2 border-t border-white/10 space-y-1.5">
                <div className="text-[10.5px] font-semibold text-slate-300">最近自动同步记录</div>
                <div className="max-h-28 overflow-y-auto nice-scroll space-y-1">
                  {changelog.slice(0, 5).map((entry, idx) => (
                    <div key={idx} className="rounded-lg bg-white/[0.03] px-2.5 py-1.5 text-[10.5px] text-slate-400">
                      <div className="flex items-center justify-between gap-2 text-slate-300">
                        <span className="font-mono">{new Date(entry.syncedAt).toLocaleString("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false })}</span>
                        <span className="font-mono text-emerald-300">
                          核心+{entry.addedCoreCount} · 扩展+{entry.addedExtraCount}（共 {entry.grandTotal}）
                        </span>
                      </div>
                      {entry.addedCoreSamples.length > 0 && (
                        <div className="mt-0.5 truncate text-slate-500">
                          新增：{entry.addedCoreSamples.slice(0, 3).map((s) => s.name).join("、")}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Link sync */}
          <div className="space-y-2 rounded-xl bg-white/[0.04] border border-white/10 p-3">
            <div className="flex items-center gap-1.5 font-semibold text-cyan-200">
              <Link2 className="h-4 w-4" /> 电脑 ⇄ 手机免登录进度同步
            </div>
            <p className="text-[11.5px] text-slate-400 leading-relaxed">
              无需服务器与账号。复制进度链接并在手机打开即可合并「已获取/收藏」。
            </p>
            <button
              type="button"
              onClick={copyShareLink}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-500/20 border border-cyan-400/40 py-2.5 font-semibold text-cyan-200 hover:bg-cyan-500/30 transition"
            >
              {copiedLink ? <Check className="h-4 w-4 text-emerald-300" /> : <Copy className="h-4 w-4" />}
              {copiedLink ? "已复制进度链接" : "复制当前进度同步链接"}
            </button>
          </div>

          {/* Backup JSON */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={exportJson}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] py-2.5 font-medium text-white hover:bg-white/10 transition"
            >
              <Download className="h-4 w-4" /> 导出 JSON 备份
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] py-2.5 font-medium text-white hover:bg-white/10 transition"
            >
              <Upload className="h-4 w-4" /> 导入 JSON 备份
            </button>
            <input ref={fileRef} type="file" accept="application/json" onChange={handleFile} className="hidden" />
          </div>

          {msg && (
            <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3 py-2 text-[11.5px] text-emerald-200">
              {msg}
            </div>
          )}

          {/* Attribution & Mobile Access tip */}
          <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3 space-y-2 text-[11px] text-slate-400 leading-relaxed">
            <div className="font-semibold text-slate-200">🏠 手机访问与离线建议</div>
            <p>
              本工具已启用 PWA 与离线瓦片缓存：用手机打开外网 HTTPS 地址或家庭局域网地址后，在 iOS Safari / Android Chrome 点「添加到主屏幕」即可全屏当 App 用，浏览过的地图区域自动缓存。
            </p>
            <div className="pt-1.5 border-t border-white/10">
              底图瓦片与基础坐标来自{" "}
              <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className="text-amber-300 inline-flex items-center gap-0.5 hover:underline">
                Open GTA 6 Map <ExternalLink className="h-2.5 w-2.5" />
              </a>
              （<a href={LICENSE_URL} target="_blank" rel="noopener noreferrer" className="text-amber-300 hover:underline">CC BY 4.0</a>）。所有数据均为非商业玩家攻略整理，已严格排除武器店购买、银行及明面便利店抢劫。
            </div>
          </div>

          {progress.collected.length > 0 && (
            <button
              type="button"
              onClick={() => {
                if (confirm("确定清空所有已获取记录吗？（收藏与自定义补点将保留）")) {
                  onClearCollected();
                  setMsg("已清空收集记录。");
                }
              }}
              className="w-full rounded-xl border border-rose-400/25 bg-rose-500/10 py-2 text-[11.5px] text-rose-300 hover:bg-rose-500/20 transition"
            >
              清空已获取记录
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
