import { useState } from "react";
import { X } from "lucide-react";
import { CATEGORY_META, COMBAT_META, REGION_META } from "../constants";
import type { CategoryId, ChapterNum, CombatLevel, HiddenLocation, RegionId } from "../types";

interface CustomPinModalProps {
  coords: { x: number; y: number };
  onSave: (item: HiddenLocation) => void;
  onCancel: () => void;
}

const PIN_CATS: Array<Exclude<CategoryId, "fence">> = ["stash", "weapon", "safe", "gang", "lab", "treasure"];

function guessRegion(x: number, y: number): RegionId {
  if (y < 325) return "mount_kalaga";
  if (y > 670) return "leonida_keys";
  if (x < 355 && y >= 325 && y <= 465) return "port_gellhorn";
  if (x >= 355 && x <= 515 && y >= 325 && y <= 430) return "ambrosia";
  if (x >= 445 && y >= 425 && y <= 615) return "vice_city";
  return "grassrivers";
}

export function CustomPinModal({ coords, onSave, onCancel }: CustomPinModalProps) {
  const [name, setName] = useState("");
  const [category, setCategory] = useState<Exclude<CategoryId, "fence">>("stash");
  const [region, setRegion] = useState<RegionId>(guessRegion(coords.x, coords.y));
  const [minChapter, setMinChapter] = useState<ChapterNum>(1);
  const [combat, setCombat] = useState<CombatLevel>("none");
  const [amount, setAmount] = useState("");
  const [code, setCode] = useState("");
  const [weapon, setWeapon] = useState("");
  const [note, setNote] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const val = Math.max(0, Number(amount) || 0);
    const item: HiddenLocation = {
      id: `custom-${Date.now()}`,
      name: name.trim(),
      nameEn: name.trim(),
      category,
      tags: [
        ...(val > 0 ? (["cash"] as const) : []),
        ...(weapon.trim() ? (["weapon", "permanent_weapon"] as const) : []),
        ...(code.trim() ? (["code"] as const) : []),
      ],
      region,
      district: REGION_META[region].label,
      x: coords.x,
      y: coords.y,
      minChapter,
      requiresTool: null,
      combat,
      combatNote: COMBAT_META[combat].label,
      cashMin: val,
      cashMax: val,
      lootMin: 0,
      lootMax: 0,
      totalMin: val,
      totalMax: val,
      weapons: weapon.trim() ? [{ name: weapon.trim(), isPermanentVariant: true }] : [],
      lootItems: [],
      clues: code.trim() ? { safeCodes: [code.trim()] } : undefined,
      summary: note.trim() || "玩家自建隐藏点记录。",
      accessGuide: note.trim() || "实机探索补点。",
      warnings: [],
      isHidden: true,
      hiddenReason: "用户实机手动补录隐藏点。",
      verificationStatus: "verified",
      sourceRef: "个人实机补点",
      isCustom: true,
    };
    onSave(item);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4">
      <form
        onSubmit={handleSubmit}
        className="glass-panel w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl overflow-hidden max-h-[88dvh] flex flex-col"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 shrink-0">
          <div>
            <h3 className="text-[15px] font-bold text-[#f5efe6]">新增自定义隐藏点</h3>
            <p className="text-[11px] font-mono text-amber-300">
              地图坐标 ({coords.x.toFixed(1)}, {coords.y.toFixed(1)})
            </p>
          </div>
          <button type="button" onClick={onCancel} className="p-1.5 text-slate-400 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto nice-scroll p-4 space-y-3 text-[12.5px]">
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">点位名称 *</label>
            <input
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="例如：海边破屋床底现金堆"
              className="w-full rounded-xl bg-white/[0.06] border border-white/10 px-3 py-2 text-white focus:border-cyan-400/60 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">类型</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as Exclude<CategoryId, "fence">)}
                className="w-full rounded-xl bg-[#0e1b2f] border border-white/10 px-3 py-2 text-white focus:outline-none"
              >
                {PIN_CATS.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_META[c].label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">区域</label>
              <select
                value={region}
                onChange={(e) => setRegion(e.target.value as RegionId)}
                className="w-full rounded-xl bg-[#0e1b2f] border border-white/10 px-3 py-2 text-white focus:outline-none"
              >
                {(Object.keys(REGION_META) as RegionId[]).map((r) => (
                  <option key={r} value={r}>
                    {REGION_META[r].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">解锁章节</label>
              <select
                value={minChapter}
                onChange={(e) => setMinChapter(Number(e.target.value) as ChapterNum)}
                className="w-full rounded-xl bg-[#0e1b2f] border border-white/10 px-3 py-2 text-white focus:outline-none"
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    CH{n}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">是否需要战斗</label>
              <select
                value={combat}
                onChange={(e) => setCombat(e.target.value as CombatLevel)}
                className="w-full rounded-xl bg-[#0e1b2f] border border-white/10 px-3 py-2 text-white focus:outline-none"
              >
                <option value="none">无战斗</option>
                <option value="optional">可潜行</option>
                <option value="required">必战</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">预估金额（USD）</label>
              <input
                type="number"
                min={0}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="如 5000"
                className="w-full rounded-xl bg-white/[0.06] border border-white/10 px-3 py-2 font-mono text-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">保险箱/门禁码</label>
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="如 4242"
                className="w-full rounded-xl bg-white/[0.06] border border-white/10 px-3 py-2 font-mono text-white focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">可获武器（选填）</label>
            <input
              value={weapon}
              onChange={(e) => setWeapon(e.target.value)}
              placeholder="武器英文或中文名称"
              className="w-full rounded-xl bg-white/[0.06] border border-white/10 px-3 py-2 text-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">路线/备注</label>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="入口方位、敌情、防踩坑提示..."
              className="w-full rounded-xl bg-white/[0.06] border border-white/10 px-3 py-2 text-white focus:outline-none resize-none"
            />
          </div>
        </div>

        <div className="flex gap-2 p-4 border-t border-white/10 pb-safe shrink-0">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 rounded-xl border border-white/10 bg-white/[0.05] py-2.5 text-[13px] text-slate-300"
          >
            取消
          </button>
          <button
            type="submit"
            className="flex-1 rounded-xl bg-gradient-to-r from-[#ff6b4a] to-[#f59e0b] py-2.5 text-[13px] font-bold text-[#081220]"
          >
            保存点位
          </button>
        </div>
      </form>
    </div>
  );
}
