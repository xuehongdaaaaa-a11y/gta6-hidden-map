import type { HiddenLocation, RegionId, UnlockKey } from "./types";

const UPSTREAM_LOCATIONS_URL = "https://gta6.fbritoferreira.com/data/locations.json";
const ASSET_BASE = "https://gta6.fbritoferreira.com/";
const LIVE_DELTA_KEY = "leonida_live_delta_v1";

const TILES = { minX: 160, minY: 160, maxX: 832, maxY: 800 };

// Mirror exclusion rules from scripts/validate-data.mjs & build-curated-data.mjs
const SHOP_OR_MISSION_RE =
  /for sale|sold only|purchas|ammu-?nation|ammo nation|pawn shop|pawn & gun|gun shop|shooting range|hunting supplies|empeños|guns aplenty|black eagle|iron & oak|quickscope|big shots|vice city firearms|tequesta guns|barrage gun|tactical outlet|reward for the main mission|automatically at the end of/i;
const BAD_SAFE_RE =
  /bank|fleeca|liquor|convenience|food mart|food center|cash & carry|gas station|pump n go|pawn|store\b|xero|supermarket|mart\b|shop\b|salon\b|grocer|payline|loan|pharmacy|jeweler/i;
const BAD_STASH_RE = /gas station|pharmacy|xero|money truck|grocery|groceries|shop\b|store\b|bank|fleeca|pawn|liquor/i;
const RICH_SCOOP_RE =
  /weapon|gun|rifle|pistol|smg|shotgun|rpg|launcher|car|vehicle|emerg|money|\$\d|cash|cocaine|drug|gold|jewelry|armory|kit car/i;

export interface ChangelogEntry {
  syncedAt: string;
  upstreamLastModified: string | null;
  upstreamTotal: number;
  coreTotal: number;
  extraTotal: number;
  grandTotal: number;
  addedCoreCount: number;
  addedExtraCount: number;
  removedCoreCount: number;
  removedExtraCount: number;
  addedCoreSamples: Array<{ id: string; name: string; category: string }>;
  addedExtraSamples: Array<{ id: string; name: string; category: string }>;
}

interface RawUpstreamLoc {
  id: string;
  type: string;
  name: string;
  x: number;
  y: number;
  description?: string | null;
  screenshot?: string | null;
}

function inferRegion(x: number, y: number): RegionId {
  if (y < 325) return "mount_kalaga";
  if (y > 670) return "leonida_keys";
  if (x < 355 && y >= 325 && y <= 465) return "port_gellhorn";
  if (x >= 355 && x <= 515 && y >= 325 && y <= 430) return "ambrosia";
  if (x >= 445 && y >= 425 && y <= 615) return "vice_city";
  return "grassrivers";
}

function inferChapter(desc: string, fallback: 1 | 2 | 3 | 4 | 5): 1 | 2 | 3 | 4 | 5 {
  let ch: number = fallback;
  const afterMatch = desc.match(/\bafter\s+chapter\s*([1-4])\b/i);
  if (afterMatch) ch = Math.max(ch, Math.min(5, Number(afterMatch[1]) + 1));
  const inMatch = desc.match(/\b(?:unlocked|require[sd]?|during|from|in)\b[^.;]{0,40}\bchapter\s*([1-5])\b/i);
  if (inMatch) ch = Math.max(ch, Number(inMatch[1]));
  const unlockedCh = desc.match(/\bunlocked\s*:\s*[^;\n]{0,60}\bchapter\s*([1-5])\b/i);
  if (unlockedCh) ch = Math.max(ch, Number(unlockedCh[1]));
  if (
    /\b(?:unlocked|available|found|during|in)\s+(?:in\s+)?the\s+final\s+chapter\b/i.test(desc) ||
    /\bunlocked\s*:\s*final\s+chapter\b/i.test(desc)
  ) {
    ch = 5;
  }
  return ch as 1 | 2 | 3 | 4 | 5;
}

function parseDollarRange(text: string): [number, number] {
  const rm = text.match(/\$\s?([\d,]+)\s*[-–~to]+\s*\$?\s?([\d,]+)/i);
  if (rm) {
    const a = Number(rm[1].replace(/,/g, ""));
    const b = Number(rm[2].replace(/,/g, ""));
    return [Math.min(a, b), Math.max(a, b)];
  }
  const vals = [...text.matchAll(/\$\s?([\d,]+)/g)].map((m) => Number(m[1].replace(/,/g, "")));
  if (!vals.length) return [0, 0];
  const max = Math.max(...vals);
  return [max, max];
}

function extractCodes(text: string): string[] {
  const set = new Set<string>();
  const re = /\bcode[s]?\s*(?:is|are|:|=|\()\s*(?:one of[:\s]*)?(\d{4,6})/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) set.add(m[1]);
  return [...set];
}

export function loadLiveDelta(): HiddenLocation[] {
  try {
    const raw = localStorage.getItem(LIVE_DELTA_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function saveLiveDelta(items: HiddenLocation[]): void {
  try {
    if (items.length === 0) localStorage.removeItem(LIVE_DELTA_KEY);
    else localStorage.setItem(LIVE_DELTA_KEY, JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
}

export async function checkUpstreamLastModified(): Promise<string | null> {
  try {
    const res = await fetch(UPSTREAM_LOCATIONS_URL, { method: "HEAD", cache: "no-store" });
    if (!res.ok) return null;
    return res.headers.get("last-modified");
  } catch {
    return null;
  }
}

export function isUpstreamNewer(remoteLm: string | null, localLm: string | null | undefined): boolean {
  if (!remoteLm) return false;
  if (!localLm) return false; // Avoid false-positive before first baseline sync
  const r = Date.parse(remoteLm);
  const l = Date.parse(localLm);
  if (Number.isNaN(r) || Number.isNaN(l)) return remoteLm !== localLm;
  return r > l + 1000;
}

const NEED_CUTOFF_RE =
  /\b(?:open|inside|in|top of)\s+(?:the\s+|a\s+)?(?:yellow\s+)?scoop\s+container\b|\b(?:need|needs|require|requires|required)\b[^.]{0,40}\b(?:cut-?off|cutting|cutter)\s+tool\b/i;
const NEED_KEY_CLONER_RE = /\bkey\s*cloner\b/i;
const NEED_CROWBAR_RE = /\b(?:need|needs|require|requires)\s+(?:a\s+)?crowbar\b/i;
const NEED_LOCKPICK_RE = /\blockpick\s+gun\b/i;
const SECRET_MISSION_RE = /\bby invitation only\b|\bsecret mission\b|\bquestline\b|\bmissable\b|可错过|秘密任务|秘密支线/i;
const BAD_VEH_RE = /\(for sale\)|for sale for \$|dealership|showroom|you can buy/i;

function applyLiveUnlockKeys(item: HiddenLocation): HiddenLocation {
  const keys = new Set<UnlockKey>(item.unlockKeys ?? []);
  const desc = item.originalDescription || "";
  if (
    item.category === "scoop" ||
    (item.requiresTool && /cut-?off|cutter/i.test(item.requiresTool)) ||
    (!/\bnext\s+to\s+the\s+scoop\s+container\b/i.test(desc) && NEED_CUTOFF_RE.test(desc))
  ) {
    keys.add("cut_off_tool");
    item.minChapter = Math.max(item.minChapter, 3) as 3 | 4 | 5;
    if (!item.requiresTool) item.requiresTool = "Cut-Off Tool（切割工具，第3章「Meet the Heders」解锁）";
  }
  if (NEED_KEY_CLONER_RE.test(desc)) {
    keys.add("key_cloner");
    item.minChapter = Math.max(item.minChapter, 3) as 3 | 4 | 5;
    if (!item.requiresTool) item.requiresTool = "Key Cloner（密钥克隆器，CH3「Clonin' Keys, Makin' Gs」解锁）";
  }
  if (item.requiresTool && /潜水|金属探测|scuba|diving|metal\s*detector/i.test(item.requiresTool)) keys.add("diving");
  if (item.category === "lab") {
    keys.add("kitty_labs");
    item.minChapter = Math.max(item.minChapter, 3) as 3 | 4 | 5;
  }
  if (item.minChapter >= 5) keys.add("final_chapter");
  if (NEED_CROWBAR_RE.test(desc)) {
    keys.add("crowbar");
    if (!item.requiresTool) item.requiresTool = "Crowbar（撬棍）";
  }
  if (NEED_LOCKPICK_RE.test(desc)) {
    keys.add("lockpick");
    if (!item.requiresTool) item.requiresTool = "Lockpick Gun（开锁枪）";
  }
  if (SECRET_MISSION_RE.test(`${desc} ${item.accessGuide}`)) keys.add("secret_mission");
  item.unlockKeys = [...keys];
  return item;
}

export async function fetchNewUpstreamHiddenItems(existingIds: Set<string>): Promise<{
  added: HiddenLocation[];
  upstreamLastModified: string | null;
  upstreamTotal: number;
}> {
  const res = await fetch(UPSTREAM_LOCATIONS_URL, { cache: "no-store" });
  if (!res.ok) throw new Error(`拉取上游失败：HTTP ${res.status}`);
  const upstreamLastModified = res.headers.get("last-modified");
  const rawLocs = (await res.json()) as RawUpstreamLoc[];
  const added: HiddenLocation[] = [];

  for (const raw of rawLocs) {
    if (!raw || typeof raw.id !== "string" || existingIds.has(raw.id)) continue;
    if (typeof raw.x !== "number" || typeof raw.y !== "number") continue;
    if (raw.x < TILES.minX || raw.x > TILES.maxX || raw.y < TILES.minY || raw.y > TILES.maxY) continue;

    const desc = raw.description || "";
    const hay = `${raw.name || ""} ${desc}`;
    const region = inferRegion(raw.x, raw.y);
    const defaultCh: 1 | 2 | 3 = region === "vice_city" ? 3 : region === "leonida_keys" ? 1 : 2;
    const minChapter = inferChapter(desc, defaultCh);
    const baseCommon = {
      id: raw.id,
      nameEn: raw.name,
      region,
      district: region.replace(/_/g, " "),
      x: raw.x,
      y: raw.y,
      minChapter,
      requiresTool: null as string | null,
      weapons: [],
      lootItems: [],
      warnings: ["来自前端在线即时补充（待下次后台同步规范化中文说明）"],
      isHidden: true as const,
      verificationStatus: "community" as const,
      sourceRef: "Open GTA 6 Map 实时补充 (CC BY 4.0)",
      originalDescription: desc,
      screenshotUrl: raw.screenshot ? ASSET_BASE + raw.screenshot : null,
      isCustom: true,
    };

    if (raw.type === "Unique Weapon" && !SHOP_OR_MISSION_RE.test(desc) && !/looted during the .* illegal operation/i.test(desc)) {
      added.push({
        ...baseCommon,
        name: `🆕 隐藏武器 · ${raw.name}`,
        category: "weapon",
        tags: ["weapon", "permanent_weapon"],
        combat: /fight|guard|knock|hostile/i.test(desc) ? "required" : "none",
        combatNote: "实时补充的隐藏独特武器，具体敌情以实机为准。",
        cashMin: 0,
        cashMax: 0,
        lootMin: 0,
        lootMax: 0,
        totalMin: 0,
        totalMax: 0,
        weapons: [{ name: raw.name, isPermanentVariant: true }],
        summary: "社区最新补充的隐藏独特武器。",
        accessGuide: desc || "抵达坐标后开启 Focus 搜寻。",
        hiddenReason: "上游新增非商店/非主线隐藏独特武器。",
      });
    } else if (raw.type === "Gang operation") {
      const [cMin, cMax] = parseDollarRange(desc);
      const codes = extractCodes(desc);
      added.push({
        ...baseCommon,
        name: `🆕 帮派暗点 · ${raw.name}`,
        category: "gang",
        tags: codes.length ? ["cash", "loot", "code"] : ["cash", "loot"],
        combat: "required",
        combatNote: "帮派据点通常需清场或潜行。",
        cashMin: cMin,
        cashMax: cMax,
        lootMin: 0,
        lootMax: 0,
        totalMin: cMin,
        totalMax: cMax,
        clues: codes.length ? { safeCodes: codes } : undefined,
        summary: "社区最新补充的隐藏帮派据点。",
        accessGuide: desc || "搜齐所有金色关键物品即可完成。",
        hiddenReason: "上游新增非法据点。",
      });
    } else if (raw.type === "Safe" && !BAD_SAFE_RE.test(hay)) {
      const [pMin, pMax] = parseDollarRange(hay);
      const codes = extractCodes(desc);
      const isCoreSafe = codes.length > 0 || pMin >= 500;
      added.push({
        ...baseCommon,
        name: `🆕 ${isCoreSafe ? "隐藏保险箱" : "其余保险箱"} · ${raw.name}`,
        category: isCoreSafe ? "safe" : "extra_safe",
        tags: ["code", "cash"],
        combat: /guard|armed|hostile/i.test(desc) ? "optional" : "none",
        combatNote: "请先搜寻现场密码便签静音开启。",
        cashMin: pMin,
        cashMax: Math.max(pMin, pMax),
        lootMin: 0,
        lootMax: 0,
        totalMin: pMin,
        totalMax: Math.max(pMin, pMax),
        clues: codes.length ? { safeCodes: codes } : undefined,
        summary: "社区最新补充的非商业隐藏保险箱。",
        accessGuide: desc || "开启 Focus 寻找密码线索。",
        hiddenReason: "上游新增非银行/商店隐藏保险箱。",
        isExtra: !isCoreSafe,
      });
    } else if (raw.type === "Hidden package" && !BAD_STASH_RE.test(hay)) {
      const [pMin, pMax] = parseDollarRange(hay);
      const isCoreStash = pMin >= 100;
      added.push({
        ...baseCommon,
        name: `🆕 隐藏包裹 · ${raw.name}`,
        category: isCoreStash ? "stash" : "extra_stash",
        tags: ["loot"],
        combat: "none",
        combatNote: "探索拾取点。",
        cashMin: pMin,
        cashMax: Math.max(pMin, pMax),
        lootMin: 0,
        lootMax: 0,
        totalMin: pMin,
        totalMax: Math.max(pMin, pMax),
        summary: "社区最新补充的隐藏包裹。",
        accessGuide: desc || "开启 Focus 扫描高光。",
        hiddenReason: "上游新增隐藏包裹。",
        isExtra: !isCoreStash,
      });
    } else if (raw.type === "Kitty Litter Lab") {
      added.push({
        ...baseCommon,
        name: `🆕 制毒暗坊 · ${raw.name}`,
        category: "lab",
        tags: ["cash", "loot"],
        minChapter: Math.max(minChapter, 3) as 3 | 4 | 5,
        combat: "optional",
        combatNote: "射击粉色化学瓶销毁。",
        cashMin: 2000,
        cashMax: 2400,
        lootMin: 0,
        lootMax: 0,
        totalMin: 2000,
        totalMax: 2400,
        summary: "社区最新补充的 Kitty Litter 制毒暗坊。",
        accessGuide: desc || "寻找冒粉烟的建筑。",
        hiddenReason: "上游新增制毒暗坊。",
      });
    } else if (raw.type === "Scoop Container") {
      const isRich = RICH_SCOOP_RE.test(hay);
      added.push({
        ...baseCommon,
        name: `🆕 SCOOP · ${raw.name}`,
        category: "scoop",
        tags: isRich ? ["scoop", "rich_scoop", "loot"] : ["scoop", "loot"],
        minChapter: Math.max(minChapter, 3) as 3 | 4 | 5,
        requiresTool: "Cut-Off Tool（切割工具，第3章解锁）",
        combat: "optional",
        combatNote: "切割噪音大，建议戴面罩。",
        cashMin: 0,
        cashMax: 0,
        lootMin: isRich ? 1000 : 200,
        lootMax: isRich ? 8000 : 1200,
        totalMin: isRich ? 1000 : 200,
        totalMax: isRich ? 8000 : 1200,
        summary: "社区最新补充的黄色 SCOOP 集装箱。",
        accessGuide: desc || "第 3 章切割工具破锁。",
        hiddenReason: "上游新增 SCOOP 集装箱。",
        isExtra: true,
      });
    } else if (raw.type === "Luxury Watch") {
      added.push({
        ...baseCommon,
        name: `🆕 奢华腕表 · ${raw.name}`,
        category: "watch",
        tags: ["loot"],
        combat: "none",
        combatNote: "留意目击者。",
        cashMin: 0,
        cashMax: 0,
        lootMin: 1200,
        lootMax: 3500,
        totalMin: 1200,
        totalMax: 3500,
        summary: "社区最新补充的奢华名表。",
        accessGuide: desc || "室内扫描桌面与床头。",
        hiddenReason: "上游新增奢华腕表。",
        isExtra: true,
      });
    } else if (raw.type === "Cocaine Flamingo") {
      added.push({
        ...baseCommon,
        name: `🆕 火烈鸟 · ${raw.name}`,
        category: "flamingo",
        tags: ["loot"],
        combat: "none",
        combatNote: "击碎取货。",
        cashMin: 0,
        cashMax: 0,
        lootMin: 250,
        lootMax: 600,
        totalMin: 250,
        totalMax: 600,
        summary: "社区最新补充的可卡因火烈鸟。",
        accessGuide: desc || "留意草坪/泳池旁。",
        hiddenReason: "上游新增火烈鸟。",
        isExtra: true,
      });
    } else if (raw.type === "Doubloon") {
      added.push({
        ...baseCommon,
        name: `🆕 金币 · ${raw.name}`,
        category: "doubloon",
        tags: ["underwater", "loot"],
        minChapter: 1,
        requiresTool: "潜水装备 / 金属探测器",
        combat: "none",
        combatNote: "注意氧气与鲨鱼。",
        cashMin: 0,
        cashMax: 0,
        lootMin: 300,
        lootMax: 800,
        totalMin: 300,
        totalMax: 800,
        summary: "社区最新补充的海底/岛礁金币。",
        accessGuide: desc || "金属探测器搜寻。",
        hiddenReason: "上游新增古金币。",
        isExtra: true,
      });
    } else if (raw.type === "Wyman Car" || raw.type === "Vehicle spawn" || (raw.type === "Standout vehicle" && !BAD_VEH_RE.test(hay))) {
      const isSpecial =
        raw.type === "Wyman Car" ||
        raw.type === "Vehicle spawn" ||
        raw.id.startsWith("standout-vehicle-") ||
        /^Set:/i.test(desc) ||
        /tank|fighter|jet\b|buzzard|sea sparrow|military heli|mural|reward|cargo ship|drivable|manhole tags|scoop|cut-?off|cutter|key cloner|secret|questline|\bcode\b/i.test(hay);
      const codes = extractCodes(desc);
      added.push({
        ...baseCommon,
        name: `🆕 ${raw.type === "Wyman Car" ? "组装车零件" : isSpecial ? "特殊载具" : "野生稀车"} · ${raw.name}`,
        category: isSpecial ? "vehicle" : "extra_vehicle",
        tags: codes.length ? ["loot", "code"] : ["loot"],
        combat: /tank|military|fighter|guard|armed/i.test(hay) ? "optional" : "none",
        combatNote: "实时补充的特殊载具发现点，具体安保以实机为准。",
        cashMin: 0,
        cashMax: 0,
        lootMin: 0,
        lootMax: 0,
        totalMin: 0,
        totalMax: 0,
        bonusVehicle: raw.name,
        clues: codes.length ? { safeCodes: codes } : undefined,
        summary: raw.type === "Wyman Car" ? "隐藏组装车零件。" : "社区最新补充的特殊/稀有载具。",
        accessGuide: desc || "前往坐标附近查看刷新。",
        hiddenReason: "上游新增非售卖特殊载具。",
        isExtra: !isSpecial,
      });
    }
  }

  return { added: added.map(applyLiveUnlockKeys), upstreamLastModified, upstreamTotal: rawLocs.length };
}
