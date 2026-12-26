import fs from "node:fs";
import path from "node:path";

const RAW_DIR = process.env.RAW_DIR || "/tmp/gta6-data";
const OUT_DIR = process.env.OUT_DIR || path.join(process.cwd(), "public/data");
const ASSET_BASE = "https://gta6.fbritoferreira.com/";

fs.mkdirSync(OUT_DIR, { recursive: true });

const rawLocs = JSON.parse(fs.readFileSync(path.join(RAW_DIR, "locations.json"), "utf8"));
const rawDistricts = JSON.parse(fs.readFileSync(path.join(RAW_DIR, "districts.json"), "utf8"));
const rawLabels = JSON.parse(fs.readFileSync(path.join(RAW_DIR, "labels.json"), "utf8"));

const DISTRICT_META = {
  "Vice City": { zh: "罪恶都市（Vice City）", region: "vice_city" },
  "Vice Beach": { zh: "罪恶海滩（Vice Beach）", region: "vice_city" },
  "Gloriana Key": { zh: "格洛里亚纳岛（Gloriana Key）", region: "vice_city" },
  "Port Gellhorn": { zh: "盖尔霍恩港（Port Gellhorn）", region: "port_gellhorn" },
  "Ambrosia": { zh: "安布罗西亚（Ambrosia）", region: "ambrosia" },
  "Waning Sands": { zh: "残沙镇（Waning Sands）", region: "ambrosia" },
  "Key Lento": { zh: "伦托岛（Key Lento）", region: "leonida_keys" },
  "Hamlet": { zh: "哈姆雷特（Hamlet）", region: "grassrivers" },
  "Watson Bay": { zh: "沃森湾（Watson Bay）", region: "grassrivers" },
  "Capri": { zh: "卡普里（Capri）", region: "grassrivers" },
};

function pointInRing(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function detectDistrict(x, y) {
  for (const d of rawDistricts) {
    if (d.rings?.some((ring) => pointInRing(x, y, ring))) {
      const m = DISTRICT_META[d.name] || { zh: d.name, region: inferRegion(x, y) };
      return { name: d.name, region: m.region };
    }
  }
  const region = inferRegion(x, y);
  const fallback = {
    mount_kalaga: "Mount Kalaga / Northern Wilds",
    leonida_keys: "Leonida Keys",
    port_gellhorn: "Port Gellhorn Outskirts",
    ambrosia: "Ambrosia / Lake Leonida",
    grassrivers: "Grassrivers / Mariana County",
    vice_city: "Vice City Metro",
  };
  return { name: fallback[region], region };
}

function inferRegion(x, y) {
  // Based directly on Leonida map unit coordinates (x east-west, y north-south)
  if (y < 325) return "mount_kalaga";
  if (y > 670) return "leonida_keys";
  if (x < 355 && y >= 325 && y <= 465) return "port_gellhorn";
  if (x >= 355 && x <= 515 && y >= 325 && y <= 430) return "ambrosia";
  if (x >= 445 && y >= 425 && y <= 615) return "vice_city";
  return "grassrivers";
}

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function parseDollarRange(text) {
  if (!text) return [0, 0];
  const rangeMatch = text.match(/\$\s?([\d,]+)\s*[-–~to]+\s*\$?\s?([\d,]+)/i);
  if (rangeMatch) {
    const a = Number(rangeMatch[1].replace(/,/g, ""));
    const b = Number(rangeMatch[2].replace(/,/g, ""));
    return [Math.min(a, b), Math.max(a, b)];
  }
  const vals = [...text.matchAll(/\$\s?([\d,]+)/g)].map((m) => Number(m[1].replace(/,/g, "")));
  if (!vals.length) return [0, 0];
  const total = vals.reduce((s, v) => s + v, 0);
  // If multiple separate mentions like "Take value: $12,000" use max; if small list like "3 bags ($150 each)" handle
  const eachMatch = text.match(/(\d+)\s*(?:bags|packs|bundles)[^$]*\(\$\s?([\d,]+)\s*each\)/i);
  if (eachMatch) {
    const v = Number(eachMatch[1]) * Number(eachMatch[2].replace(/,/g, ""));
    return [v, v];
  }
  if (vals.length === 1) return [vals[0], vals[0]];
  return [Math.max(...vals), Math.max(...vals)];
}

function extractCodes(text) {
  const codes = new Set();
  const re = /\bcode[s]?\s*(?:is|are|:|=|\()\s*(?:one of[:\s]*)?(\d{4,6})/gi;
  let m;
  while ((m = re.exec(text)) !== null) codes.add(m[1]);
  const listRe = /\bcode\s*(?:is|are|:)\s*[^.]*?(\d{4,6})(?:\s*(?:,|and|or)\s*(\d{4,6}))?/gi;
  while ((m = listRe.exec(text)) !== null) {
    if (m[1]) codes.add(m[1]);
    if (m[2]) codes.add(m[2]);
  }
  const parenRe = /\(code\s*(\d{4,6})\)|\bcode\s+(\d{4,6})\b/gi;
  while ((m = parenRe.exec(text)) !== null) {
    if (m[1]) codes.add(m[1]);
    if (m[2]) codes.add(m[2]);
  }
  return [...codes];
}

function inferChapterFromText(desc, fallback) {
  let ch = fallback;
  if (!desc) return ch;
  const afterMatch = desc.match(/\bafter\s+chapter\s*([1-4])\b/i);
  if (afterMatch) ch = Math.max(ch, Math.min(5, Number(afterMatch[1]) + 1));
  const inMatch = desc.match(/\b(?:unlocked|require[sd]?|during|from|in)\b[^.;]{0,40}\bchapter\s*([1-5])\b/i);
  if (inMatch) ch = Math.max(ch, Number(inMatch[1]));
  const unlockedCh = desc.match(/\bunlocked\s*:\s*[^;\n]{0,60}\bchapter\s*([1-5])\b/i);
  if (unlockedCh) ch = Math.max(ch, Number(unlockedCh[1]));
  // Only bump to CH5 for actual story finale phrasing — never "Final Chapter" MC gang name
  if (
    /\b(?:unlocked|available|found|during|in)\s+(?:in\s+)?the\s+final\s+chapter\b/i.test(desc) ||
    /\bunlocked\s*:\s*final\s+chapter\b/i.test(desc)
  ) {
    ch = Math.max(ch, 5);
  }
  return ch;
}

const CH1_WARNING = "第1章→第2章剧情切换存在资产/现金状态重置风险，请勿在 CH1 结束前囤积大量现金。";
const FENCE_WARNING = "赃物包在脱手前显示价值为 $0；建议优先保留至第 3 章找高需求销赃人变现。";
const CUTOFF_TOOL = "Cut-Off Tool（切割工具，第3章「Meet the Heders」解锁）";

// Explicit Chinese enrichment for Gang Operations / Illegal Operations
const GANG_ENRICH = {
  "gang-operation-001": { name: "韦特曼湾渔棚据点", minChapter: 1, combat: "required", cashMin: 4000, cashMax: 16000, weapons: [{ name: "Kingfishers W-22", weaponClass: "步枪", isPermanentVariant: true }], summary: "Kingfishers 帮派在偏远水上渔棚走私可卡因，属于高回报隐藏据点。", guide: "从 Wetman Bay 水路或小道接近渔棚，清除守卫并搜集所有金色关键贵重品（含毒品与现金）。" },
  "gang-operation-002": { name: "日出房车营地据点", minChapter: 1, combat: "required", cashMin: 23800, cashMax: 42200, codes: ["6769"], weapons: [{ name: "Kingfishers Akulus", weaponClass: "左轮手枪", isPermanentVariant: true }], summary: "早期超高收益隐藏据点！含高额现金、毒品、保险箱密码 6769 与独特左轮。", guide: "先用螺丝刀撬门进入办公室看便签密码 6769 开码头仓库保险箱；橙白房车内可拿 Kingfishers Akulus。" },
  "gang-operation-003": { name: "海牛汽车旅馆据点", minChapter: 1, combat: "required", cashMin: 2800, cashMax: 6200, summary: "Kingfishers 非法珍稀动物与走私据点。", guide: "留意旅馆内多个房间的高价值物品与隐藏现金，搜齐关键目标即可完成清理。" },
  "gang-operation-004": { name: "王牌保龄球馆据点", minChapter: 2, combat: "required", cashMin: 15100, cashMax: 25600, codes: ["0300"], weapons: [{ name: "Gutterball Moreland 850", weaponClass: "泵动霰弹枪", isPermanentVariant: true }], summary: "废弃保龄球馆内的药物暗庄，保险箱密码 0300（须含前导零）。", guide: "东北角小办公室保险箱输入 0300（密码也可在 Brooks Boatworks 墙面地图提前看到）。" },
  "gang-operation-005": { name: "六月仓库据点", minChapter: 2, combat: "required", cashMin: 5800, cashMax: 10200, weapons: [{ name: "Kolt & Associates Vatra", weaponClass: "冲锋枪", isPermanentVariant: true }], summary: "Kolt & Associates 用于停放运毒厢式车的仓库。", guide: "门口附近即可找到独特冲锋枪 Kolt & Associates Vatra，清理守卫后搜刮厢货。" },
  "gang-operation-006": { name: "卡斯卡拉汽车旅馆据点", minChapter: 2, combat: "required", cashMin: 21600, cashMax: 47200, codes: ["6969"], weapons: [{ name: "Scrapper VF5C", weaponClass: "消音冲锋枪", isPermanentVariant: true }], bonusVehicle: "Vapid Firebug Dominator", summary: "全图前期最高收益帮派据点之一！最高可捞 $47,200 + 消音冲锋枪 + 稀有肌肉车。", guide: "顶层副手房间保险箱密码 6969（直接现金约 $2.2k，加上毒品/散钱/销赃可达 $21.6k–$47.2k）。" },
  "gang-operation-007": { name: "布鲁克斯船厂据点", minChapter: 2, combat: "required", cashMin: 30100, cashMax: 42600, codes: ["6823"], weapons: [{ name: "Clunker 556", weaponClass: "突击步枪", isPermanentVariant: true }, { name: "Hammers M-AT", weaponClass: "免费火箭筒", isPermanentVariant: false }], bonusVehicle: "Vapid Smuggler Caracara", summary: "高价值码头据点！不仅有 $30k–$42k 收益，墙上地图还能解锁保龄球馆和汽车旅馆密码。", guide: "主楼办公室墙面地图标注密码 6823；西侧绿木屋另有第二个保险箱；储藏室白嫖火箭筒。" },
  "gang-operation-008": { name: "Kolt 宿舍毒窝", minChapter: 2, combat: "required", cashMin: 5000, cashMax: 12000, weapons: [{ name: "Kolt & Associates 556", weaponClass: "突击步枪", isPermanentVariant: true }], summary: "Kolt & Associates 在盖尔霍恩港的隐蔽制毒宿舍。", guide: "右侧宿舍保险箱旁武器箱内藏有独特突击步枪 Kolt & Associates 556。" },
  "gang-operation-009": { name: "新星汽车废车场", minChapter: 2, combat: "required", cashMin: 20700, cashMax: 29200, codes: ["7777"], weapons: [{ name: "Marabunta Grande KZ-59", weaponClass: "金色AK突击步枪", isPermanentVariant: true }], bonusVehicle: "Albany Teniente Manana", summary: "M7 帮派废车场，产出标志性的黄金色 KZ-59 突击步枪与高额毒品。", guide: "侧室墙上写有保险箱密码 7777；中间金属雨棚下拾取黄金 KZ-59。" },
  "gang-operation-010": { name: "塔拉洛科湖大麻种植园", minChapter: 2, combat: "required", cashMin: 6000, cashMax: 15000, weapons: [{ name: "Marabunta Grande Type 9", weaponClass: "手枪/冲锋", isPermanentVariant: true }], summary: "M7 在塔拉洛科湖东北岸的隐秘大麻基地。", guide: "注意森林掩护与守卫视线，清点后带走独特武器 Marabunta Grande Type 9。" },
  "gang-operation-011": { name: "帕尔默渔业仓库", minChapter: 2, combat: "required", cashMin: 4400, cashMax: 10000, codes: ["1886"], weapons: [{ name: "La Polilla Negra KZ-59", weaponClass: "突击步枪", isPermanentVariant: true }], bonusWatch: "Crowex Octane Elite", summary: "黑蛾帮（La Polilla Negra）沿海仓库，含独特武器、名表与保险箱。", guide: "底层中央房间电脑终端查看密码 1886（部分分棚为 1887）；保险箱旁武器箱拿步枪。" },
  "gang-operation-012": { name: "农场冰毒实验室", minChapter: 5, combat: "required", cashMin: 8000, cashMax: 18000, codes: ["2121"], weapons: [{ name: "Throttler Verro", weaponClass: "霰弹枪", isPermanentVariant: true }], bonusVehicle: "Zombie Bobber", summary: "终章解锁！Final Chapter MC 的隐秘冰毒加工据点。", guide: "包装室记事本红圈标出密码 2121，楼上办公室开箱并拿取 Throttler Verro。" },
  "gang-operation-013": { name: "干渴之狼酒吧（摩托帮据点）", minChapter: 5, combat: "required", cashMin: 7000, cashMax: 16000, codes: ["1982"], weapons: [{ name: "Ride Free H&L .38", weaponClass: "左轮手枪", isPermanentVariant: true }], bonusVehicle: "LCC Monarch Avarus", summary: "终章解锁！摩托帮黑旗上的创帮年份 1982 即为保险箱密码。", guide: "吧台后间隐藏保险箱输入 1982，可顺手带走独特左轮与摩托帮定制机车。" },
  "gang-operation-014": { name: "艾恩斯建材俱乐部", minChapter: 5, combat: "required", cashMin: 9400, cashMax: 24600, weapons: [{ name: "Final Chapter KVGA-12", weaponClass: "霰弹枪", isPermanentVariant: true }], bonusVehicle: "Nightblade", summary: "终章解锁！Final Chapter 帮派总舵级可卡因分销中心。", guide: "高安保据点，建议满配防弹衣与消音武器潜入或强攻，收齐所有金色标记目标。" },
  "gang-operation-015": { name: "Sound4Sound 地下录音棚", minChapter: 3, combat: "required", cashMin: 8000, cashMax: 18900, weapons: [{ name: "San4San K17", weaponClass: "手枪", isPermanentVariant: true }], bonusVehicle: "Buckingham Bourbon Windsor", summary: "San4San 借录音棚掩护倒卖可卡因，保险箱无需密码直接撬开。", guide: "录音室隔间内的保险箱可直接强开（无密码），并拿取独特手枪与高额毒品。" },
  "gang-operation-016": { name: "拉佩尔毒品屋（Trap House）", minChapter: 3, combat: "optional", cashMin: 4000, cashMax: 10000, weapons: [{ name: "Chromium W-10", weaponClass: "消音微型冲锋枪", isPermanentVariant: true }], summary: "隐藏着全能潜行神枪 Chromium W-10（全镀铬自带消音）。", guide: "从西南侧门潜入，穿过客厅到前排卧室床上打开武器箱即可获得 Chromium W-10。" },
  "gang-operation-017": { name: "地下球鞋黑市", minChapter: 3, combat: "optional", cashMin: 4500, cashMax: 10500, codes: ["4124"], summary: "店铺后室隐藏的 San4San 非法交易点（非明面便利店）。", guide: "绕至后屋寻找暗室保险箱，输入密码 4124；别忘了搜查旁边小巷里的副点战利品。" },
  "gang-operation-018": { name: "扬雅克修车厂", minChapter: 3, combat: "required", cashMin: 14400, cashMax: 20200, codes: ["4444"], weapons: [{ name: "San4San KZ-59", weaponClass: "突击步枪", isPermanentVariant: true }], bonusVehicle: "Pink Declasse Gin Tulip", summary: "San4San 黑车与现金据点，含约 $9.9k 保险箱现金 + 卖车 $5.7k。", guide: "后室冰箱绿色便签（或屋内粉色 Gin Tulip 车牌）写着密码 4444。" },
  "gang-operation-019": { name: "帕勒公寓凶案据点", minChapter: 3, combat: "required", cashMin: 5000, cashMax: 12000, weapons: [{ name: "San4San Gorse 425", weaponClass: "独特枪械", isPermanentVariant: true }], summary: "Rockridge 区传出命案的 San4San 隐藏公寓窝点。", guide: "建议逐层潜行清理敌对成员，搜齐独特武器 San4San Gorse 425 与贵重品。" },
  "gang-operation-020": { name: "卡马尔·德文社区中心", minChapter: 3, combat: "required", cashMin: 5000, cashMax: 13000, weapons: [{ name: "PTT Youngin$ K17", weaponClass: "手枪", isPermanentVariant: true }], summary: "PTT Youngin$ 藏匿赃物的社区中心。", guide: "正面与侧门均有守卫，清场搜齐赃物和独特手枪 PTT Youngin$ K17。" },
  "gang-operation-021": { name: "南区毒品窝点", minChapter: 3, combat: "required", cashMin: 4000, cashMax: 9500, summary: "Southside 的隐秘帮派藏匿屋。", guide: "开 Focus（L3+R3）仔细扫视夹层与桌上毒品/散钱。" },
  "gang-operation-022": { name: "萨伯航运堆场（Saber Yard）", minChapter: 3, combat: "required", cashMin: 7000, cashMax: 16000, codes: ["8046"], weapons: [{ name: "The Guardian ES18", weaponClass: "独特武器", isPermanentVariant: true }], bonusVehicle: "Cherry Bomb Chino", summary: "小古巴 Guardia 兄弟航运堆场，含独特武器与稀有载具。", guide: "设施内部墙面地图标记办公室保险箱密码 8046。" },
  "gang-operation-023": { name: "瓜尔迪亚之家（Casa Guardia）", minChapter: 3, combat: "required", cashMin: 15000, cashMax: 30000, codes: ["1965"], weapons: [{ name: "Guardia Brothers FRA", weaponClass: "突击步枪", isPermanentVariant: true }], bonusVehicle: "Benefactor Nightlight Schafter", bonusWatch: "Crowex Ambassador", summary: "小古巴核心家族宅邸，约 $15k 现金 + $15k 赃物包 + 名表 + 豪车。", guide: "一楼办公区保险箱密码 1965；注意撤离路线避免被通缉截胡赃物包。" },
  "gang-operation-024": { name: "萨伯航运仓库（Saber Facility）", minChapter: 3, combat: "required", cashMin: 8000, cashMax: 18000, codes: ["1122"], weapons: [{ name: "Guardia Brothers VF5", weaponClass: "冲锋枪", isPermanentVariant: true }], bonusWatch: "B&G Ark Royal Ashore", summary: "Saltón 区高收益毒品中转仓库，二楼武器箱含 VF5。", guide: "墙面地图标示密码 1122；二楼拾取独特冲锋枪与豪华腕表，一楼货车内还有毒品。" },
  "gang-operation-025": { name: "珍稀动物黑市后室（酒铺伪装）", minChapter: 1, combat: "optional", cashMin: 5000, cashMax: 7000, summary: "酒铺外表掩护下的隐藏后室走私窝点（非普通便利店抢劫）。", guide: "中等安保，潜入或从后方进入动物走私暗室搜刮现金与贵重品。" },
  "gang-operation-026": { name: "斯雷特拖车黑拆厂", minChapter: 3, combat: "required", cashMin: 5500, cashMax: 7500, summary: "独立犯罪团伙经营的高安保非法拆车场。", guide: "场地空旷易暴露，优先借助拖车掩体远程清场。" },
  "gang-operation-027": { name: "查特菲尔德仓储物流", minChapter: 3, combat: "required", cashMin: 5500, cashMax: 38000, codes: ["5800"], weapons: [{ name: "Quarter Mile ES9", weaponClass: "消音手枪", isPermanentVariant: true }], bonusVehicle: "Progen Purple Drank Emerus", summary: "超高性价比！含潜在 $38k 目标估价与可卖 $33k 的紫色超跑 Emerus。", guide: "集装箱笔记本电脑查看保险箱密码（常见 5800，部分存档会随机变化）；可顺手开走紫色超跑去销赃。" },
  "gang-operation-028": { name: "莱昂尼达货运仓库", minChapter: 3, combat: "required", cashMin: 12000, cashMax: 13600, codes: ["9256"], weapons: [{ name: "GRX 556", weaponClass: "突击步枪", isPermanentVariant: true }], bonusVehicle: "Canis Gunrunner Kamacho", summary: "前军方背景团伙的军火出口黑仓，从屋顶舱门潜入最稳。", guide: "经屋顶舱门进入后室，电脑邮件显示密码 9256；别漏掉军火箱与 Kamacho 越野车。" },
  "gang-operation-029": { name: "雪茄走私暗庄（酒铺后室）", minChapter: 3, combat: "optional", cashMin: 9500, cashMax: 10500, summary: "低安保隐藏后室暗庄，性价比极高的无痛捞金点。", guide: "绕至后室规避前台注意，轻松搬走约 $9.5k–$10.5k 的雪茄与现金。" },
  "gang-operation-030": { name: "加油站后室制毒点", minChapter: 2, combat: "optional", cashMin: 8100, cashMax: 14400, summary: "低安保暗室制冰点（藏在普通站房后室，非明面收银抢劫）。", guide: "直接绕至后室处理少量守卫即可带走价值 $8.1k–$14.4k 的冰毒与现金。" },
  "gang-operation-031": { name: "沙龙后室大麻屋", minChapter: 2, combat: "optional", cashMin: 7000, cashMax: 13500, summary: "低安保沙龙后屋暗庄，适合第 2 章轻松攒钱。", guide: "由后门或侧道潜入沙龙夹层，收齐毒品包后立即撤离。" },
  "gang-operation-032": { name: "卡特矿业船屋", minChapter: 2, combat: "optional", cashMin: 3500, cashMax: 9000, codes: ["0278", "5594"], summary: "北境 Bonanza 的隐蔽可卡因船屋走私点，含码头小船赃物包。", guide: "进门第二张桌子便签上有 4 位动态密码（常见 0278 / 5594）；别忘了检查码头小船上的赃物包。" },
  "gang-operation-033": { name: "沃克农场暗窝", minChapter: 2, combat: "optional", cashMin: 3000, cashMax: 7500, summary: "青蛙水泽（Frogswater）附近的偏僻农场黑点。", guide: "后侧隐藏保险箱存有现金，搜完即可完成据点清理。" },
  "gang-operation-034": { name: "猪星修车厂（Hog Stars）", minChapter: 3, combat: "required", cashMin: 12000, cashMax: 35000, weapons: [{ name: "Final Chapter Shortstraw", weaponClass: "短管霰弹枪", isPermanentVariant: true }], bonusVehicle: "Bravado Devil's Rope Gauntlet", summary: "全能高回报！保险箱无需密码可直接撬开，最高总收约 $35k。", guide: "位于安布罗西亚中心 Big Joe 洗车行后方；后办柜内保险箱直接用撬开交互。" },
  "gang-operation-036": { name: "维斯普奇豪宅（Vespucci Mansion）", minChapter: 3, combat: "required", cashMin: 22000, cashMax: 42000, weapons: [{ name: "Kingpin Heathen", weaponClass: "突击步枪", isPermanentVariant: true }], bonusVehicle: "Progen Royal Ruby Emerus", summary: "罪恶都市顶级隐藏豪宅！双军火保险箱 + 可卖 $30k 的红宝石超跑。", guide: "高安保预警！二楼武器室有双保险箱与 Kingpin Heathen，车库超跑可直接开去卖 $30k。" },
  "gang-operation-037": { name: "海洋海滩制毒实验室", minChapter: 3, combat: "optional", cashMin: 6000, cashMax: 14000, weapons: [{ name: "Zodiac Nipper .38", weaponClass: "手枪", isPermanentVariant: true }], summary: "海滨建筑内隐藏的毒品加工点，车库藏有独特手枪。", guide: "从车库切入优先获取 Zodiac Nipper .38 与成堆药袋。" },
  "gang-operation-038": { name: "工业大麻温室", minChapter: 2, combat: "required", cashMin: 8000, cashMax: 19000, weapons: [{ name: "Chronic Vatra", weaponClass: "冲锋枪", isPermanentVariant: true }], bonusVehicle: "Vapid Cultivator Sandking", summary: "北马里亚纳县隐藏的大型工业级大麻温室。", guide: "保险箱位于西端二楼办公室内，搜齐独特冲锋枪与大麻货箱。" },
  "gang-operation-039": { name: "南区非法货品店（终极版限定）", minChapter: 3, combat: "required", edition: "ultimate", cashMin: 6000, cashMax: 14000, weapons: [{ name: "Eris Fresh DSG9", weaponClass: "冲锋枪", isPermanentVariant: true }], bonusVehicle: "Maibatsu Tropical Manchez", summary: "仅终极版（Ultimate Edition）出现的限定隐藏据点。", guide: "若使用标准版可直接在筛选栏关闭「终极版限定」。" },
  "gang-operation-041": { name: "米尔站雷达基地", minChapter: 2, combat: "required", cashMin: 12900, cashMax: 25800, weapons: [{ name: "Hostile Super400", weaponClass: "蓝迷彩瞄具霰弹枪", isPermanentVariant: true }], summary: "强力隐藏点！除了武器与无密码保险箱，侧室还能拿**永久提升生命上限**的实验药物。", guide: "办公室保险箱无需密码直接撬开；务必搜遍侧室拾取实验药剂（永久加最大血量）。" },
  "gang-operation-042": { name: "沃森湾安全屋（黑蛾帮）", minChapter: 2, combat: "required", cashMin: 7000, cashMax: 16000, codes: ["1819"], weapons: [{ name: "La Polilla Negra VF-G1", weaponClass: "突击步枪", isPermanentVariant: true }], bonusVehicle: "Canis Black Moth Kamacho", bonusWatch: "B&G Ark Royal Quantum", summary: "沃森湾高密度战利品点：独特步枪 + 名表 + 越野车 + 保险箱。", guide: "二楼电脑网络获取密码 1819；清场后把货箱与名表一并带走。" },
  "gang-operation-046": { name: "隐秘小型大麻作坊", minChapter: 1, combat: "optional", cashMin: 900, cashMax: 1200, summary: "击倒门口看守即可入内拿取约 $1,000 毒品与零钱的小型暗点。", guide: "潜行击晕门口NPC避免惊动周边，速拿速走。" },
};

// Chinese enrichment for standout standalone hidden weapons
const WEAPON_ENRICH = {
  "weapon-spawn-055": { name: "沼泽诱饵 Akulus 左轮", minChapter: 1, combat: "none", guide: "位于鹈鹕谷沼泽深处破败木屋地板上，直接拾取，无守卫。" },
  "weapon-spawn-066": { name: "钱袋 & 夺命铃 1922 双手枪", minChapter: 2, combat: "none", guide: "房车内部同时摆放两把独特 1922 手枪，一次双收。" },
  "weapon-spawn-067": { name: "玛莎的 1922 手枪", minChapter: 2, combat: "none", guide: "潜入民宅后检查**烤箱内部**即可发现这把隐藏手枪。" },
  "weapon-spawn-069": { name: "双面重冲锋枪（Double Cross Vatra）", minChapter: 1, combat: "none", tags: ["underwater"], guide: "乘船前往鲍勃卡特礁西侧，潜入白色可卡因游艇正下方海底拾取。" },
  "weapon-spawn-071": { name: "货运 H&L .38 左轮（集装箱）", minChapter: 3, combat: "required", requiresTool: CUTOFF_TOOL, tags: ["scoop"], guide: "使用切割工具切开港口 SCOOP 黄色集装箱，枪旁还附带数砖可卡因。" },
  "weapon-spawn-076": { name: "炫彩 Nipper .38 袖珍手枪", minChapter: 1, combat: "none", guide: "抬头瞄准树/滑翔伞绳索射击，将其打落后拾取。" },
  "weapon-spawn-077": { name: "探险家之刀（水下洞穴）", minChapter: 1, combat: "none", tags: ["underwater"], guide: "阶梯处可捡取潜水装备，潜入水下洞穴深处获得独特近战武器。" },
  "weapon-spawn-078": { name: "沙发土豆 Mustang .357 左轮", minChapter: 2, combat: "none", guide: "在 Dunk 拖车前打断挂着沙发的绳索，坐上去即可触发拾取彩蛋。" },
  "unique-weapon-006": { name: "地狱产儿 Comshot 12 霰弹枪", minChapter: 2, combat: "optional", guide: "北凯利县山地小路旁营地完成小挑战后获赠。" },
  "unique-weapon-007": { name: "石匠 K17 MCD 自动手枪", minChapter: 2, combat: "none", guide: "安布罗西亚以北 US-35 旁 Big Day 汽车旅馆 115 号房床头柜上（同房还有密码 4242 保险箱！）。", codes: ["4242"] },
  "unique-weapon-008": { name: "族长 DRX 战术手枪（水下沉车）", minChapter: 2, combat: "none", tags: ["underwater"], guide: "潜入卡拉加水库西南角沉没车辆旁拾取。" },
  "unique-weapon-009": { name: "莱尔的 H&L .38 左轮", minChapter: 2, combat: "none", guide: "Bonanza 尽头老谷仓内汽车后备箱中隐藏。" },
  "unique-weapon-010": { name: "污秽流浪者双管霰弹枪", minChapter: 2, combat: "none", guide: "Bonanza 海岸路旁陷在泥石流中的蓝色轿车后备箱。" },
  "unique-weapon-011": { name: "小朋友 W-10 微冲", minChapter: 3, combat: "none", guide: "海洋海滩 Sunlite 汽车旅馆二楼房间地板直接拾取。" },
  "unique-weapon-012": { name: "冷战 556 卡宾步枪（秘密地堡）", minChapter: 3, combat: "optional", codes: ["085355"], summary: "隐藏在北马里亚纳县大松林地下政府地堡中的稀有步枪，同地堡可双拿「洗脑者 1922」。", guide: "地堡井盖旁松树绿色键盘输入 085355（也可由罪恶都市秘密支线引出），通电后车库木箱旁拾取。" },
  "unique-weapon-013": { name: "双生莱尔德 350 狙击步枪", minChapter: 2, combat: "none", guide: "卡拉加水库东侧树林小型狩猎平台下方地面。" },
  "unique-weapon-014": { name: "IAA SMS-01 高级狙击步枪", minChapter: 3, combat: "none", guide: "华盛顿海滩 Aichi 公寓楼顶最高处，建议直升机或爬梯上顶白嫖。" },
  "unique-weapon-015": { name: "内务部 FF-SR 狙击步枪", minChapter: 3, combat: "none", guide: "Northside Ave 最高建筑屋顶西北边缘。" },
  "unique-weapon-016": { name: "FIB SM-69 狙击步枪", minChapter: 3, combat: "none", guide: "两家医院之间的华盛顿海滩摩天楼顶层。" },
  "unique-weapon-017": { name: "Deever Tech GLR40 榴弹/重武", minChapter: 3, combat: "none", guide: "与 Cockroach Xtreme 556 藏于同一车库内。" },
  "unique-weapon-018": { name: "塔拉洛科之刀", minChapter: 2, combat: "none", guide: "塔拉洛科湖西岸长青木屋上层锁门后（常伴 $67,200 珠宝大箱！）。", codes: ["7304"] },
  "unique-weapon-019": { name: "鲨鱼刀（海底）", minChapter: 2, combat: "none", tags: ["underwater"], guide: "海域底部潜泳拾取的隐藏近战刀。" },
  "unique-weapon-020": { name: "雇佣兵 LMG 6 轻机枪", minChapter: 3, combat: "required", requiresTool: CUTOFF_TOOL, tags: ["scoop"], guide: "罪恶都市港口货运岛北端集装箱堆顶，紧邻黄色 SCOOP 集装箱，需攀爬集装箱并防安保。" },
  "unique-weapon-021": { name: "士兵战术匕首（沉没坦克）", minChapter: 1, combat: "none", tags: ["underwater"], guide: "西海岸 Bobcat Bight 与 Bobcat Key 之间半沉没坦克旁拾取。" },
  "unique-weapon-036": { name: "残忍猎人 SM-69 狙击枪", minChapter: 1, combat: "none", guide: "哈姆雷特西南沼泽猎人木屋两栋建筑之间的木栈道上。" },
  "unique-weapon-038": { name: "枪迷 SMS-01 狙击步枪（钥匙岛）", minChapter: 1, combat: "none", guide: "沿房屋室外楼梯上行撞开门，厨房台面武器箱内。" },
  "unique-weapon-040": { name: "鲁索总统手枪（鲨齿岛地堡）", minChapter: 3, combat: "optional", guide: "位于 Sharktooth Island 岛上隐秘地堡内部。" },
  "unique-weapon-042": { name: "多尼的短刀", minChapter: 2, combat: "none", guide: "沼泽水域边缘隐藏拾取点，实机建议开启 Focus 搜寻微光。" },
  "unique-weapon-070": { name: "Comshot 霰弹枪（搬家民宅）", minChapter: 1, combat: "none", guide: "Key Lento 西北正在搬家的房子里，二楼左侧卧室浴室门后。" },
  "weapon-spawn-105": { name: "铜头蛇 W-14 消音战术步枪", minChapter: 3, combat: "optional", requiresTool: CUTOFF_TOOL, tags: ["scoop"], guide: "黄色 SCOOP 集装箱内部，必须用第 3 章切割工具锯开锁扣获得。" },
  "unique-weapon-071": { name: "洗脑者 1922 手枪（秘密地堡）", minChapter: 3, combat: "optional", codes: ["085355"], guide: "同冷战 556 地堡内：再按一次开关打开隐藏门，在播放催眠图案电视的房间内获得。" },
  "unique-weapon-072": { name: "岛屿偷猎者 FF-50 猎枪", minChapter: 2, combat: "required", guide: "海德岛（Hyde Island）生存狩猎彩蛋：被麻醉放倒后反杀猎人即可搜刮。" },
  "unique-weapon-076": { name: "幽灵船诅咒之刀（彩蛋）", minChapter: 2, combat: "none", tags: ["underwater"], guide: "东角海域幽灵船彩蛋奖励，位于海底小型沉船残骸内。" },
  "unique-weapon-077": { name: "夺命铃 1922 手枪", minChapter: 2, combat: "none", guide: "东拉莫克斯县莫罗河南岸活动板房地板上。" },
  "unique-weapon-078": { name: "CPD Moreland 850 隐藏警用霰弹枪（触发点）", minChapter: 3, combat: "required", guide: "秘密任务触发：第3章「By Invitation Only」期间在卡普里引起1–2星通缉并主动投降，逃出黑狱后在出口警车后备箱领取（可错过！）。" },
  "unique-weapon-080": { name: "中年危机 VF5 冲锋枪", minChapter: 2, combat: "none", guide: "停靠的双开后门客运厢货后备箱武器箱内。" },
  "unique-weapon-082": { name: "Candy Suxxx 球棒（彩蛋）", minChapter: 1, combat: "none", guide: "车库内汽车后方直接拾取致敬前作的经典近战球棒。" },
  "unique-weapon-083": { name: "低谷 Nipper .38 手枪", minChapter: 3, combat: "none", guide: "小古巴 Payday Loans 对面屋顶通风口内（露西亚序章同款配枪）。" },
  "unique-weapon-088": { name: "Furry DW-9 冲锋枪（秘密支线）", minChapter: 3, combat: "optional", guide: "秘密任务「No Paws Clause」终点奖励，选择正确分支即可永久解锁。" },
  "unique-weapon-089": { name: "垃圾箱律师 K17 MCD", minChapter: 3, combat: "none", guide: "与住在垃圾箱里的怪咖律师第二次相遇时获赠。" },
  "unique-weapon-097": { name: "CPD Moreland 850 实际拾取点（黑牢）", minChapter: 3, combat: "required", guide: "触发卡普里秘密任务「By Invitation Only」（第3章，可错过）后，逃出隐藏牢房出口右侧警车敞开的后备箱内领取。" },
};

// Shop-bought and pure main-story mission weapons to strictly exclude
const EXCLUDED_WEAPON_IDS = new Set([
  "unique-weapon-039", // Donnie's H&L .38 (story missable)
  "unique-weapon-074", // Pete's KZ-59 (mission)
  "unique-weapon-073", // Kirk mission reward
  "unique-weapon-079", // Costumed Deer Hunter event
  "unique-weapon-041", // Hunter ER reward
  "unique-weapon-084", // EJ's K17 (after Billy's mission)
  "unique-weapon-085", // Killtelligence SM-69 (Bret first mission)
  "unique-weapon-086", // Raul's 1922 (story garage)
  "unique-weapon-087", // Brian's 1922 (story)
  "unique-weapon-091", // Monty's 1922 (main mission)
  "unique-weapon-092", // DWNPLY's K17 (Ch4 mission)
  "unique-weapon-093", // Francisco's LMG 6 (Ch4 mission)
  "unique-weapon-094", // Tyrone's W-10 (Kitty Litter gift)
  "unique-weapon-096", // Gil's Kalinga .50 (Safe Word mission)
  "unique-weapon-098", // Raul's CQB 556 (Sunset Ch4)
  "unique-weapon-099", // Raul's Heist 556 (Sunset Ch4)
  "unique-weapon-100", // Bae-Luxe's Bat (main mission Cooties Ch3)
  "unique-weapon-101", // Bae-Luxe's W-10 (main mission Photo/Shoot Ch4)
  "unique-weapon-102", // Roxy's W-10 (main mission Photo/Shoot Ch4)
]);

const SHOP_RE = /for sale|sold only|purchas|ammu-?nation|ammo nation|pawn shop|pawn & gun|gun shop|shooting range|hunting supplies|empeños|guns aplenty|black eagle|iron & oak|quickscope|big shots|vice city firearms|tequesta guns|barrage gun|tactical outlet/i;

const results = [];
const gangOps = [];

// 1) Process Gang Operations (Hidden Illegal Operations)
for (const raw of rawLocs.filter((l) => l.type === "Gang operation")) {
  const e = GANG_ENRICH[raw.id];
  const distInfo = detectDistrict(raw.x, raw.y);
  const [parsedMin, parsedMax] = parseDollarRange(raw.description || "");
  const cashMin = e?.cashMin ?? parsedMin;
  const cashMax = e?.cashMax ?? parsedMax;
  const gangMatch = (raw.description || "").match(/Gang:\s*([^;]+)/i);
  const secMatch = (raw.description || "").match(/Security:\s*(Low|Medium|High)/i);
  const weapons = e?.weapons ?? [];
  const codes = e?.codes ?? extractCodes(raw.description || "");
  const minChapter = e?.minChapter ?? (distInfo.region === "vice_city" ? 3 : distInfo.region === "leonida_keys" ? 1 : 2);
  const tags = ["cash", "loot"];
  if (weapons.length) tags.push("weapon");
  if (weapons.some((w) => w.isPermanentVariant)) tags.push("permanent_weapon");
  if (codes.length) tags.push("code");

  const warnings = [];
  if (minChapter === 1) warnings.push(CH1_WARNING);
  warnings.push(FENCE_WARNING);

  const item = {
    id: raw.id,
    name: e?.name ?? raw.name,
    nameEn: raw.name,
    category: "gang",
    tags,
    region: distInfo.region,
    district: distInfo.name,
    x: raw.x,
    y: raw.y,
    minChapter,
    chapterNote: minChapter === 5 ? "终章解锁" : undefined,
    requiresTool: null,
    edition: e?.edition ?? "standard",
    combat: e?.combat ?? (secMatch?.[1] === "Low" ? "optional" : "required"),
    combatNote: secMatch?.[1] === "Low" ? "低安保据点，可潜行或快速清场。" : secMatch?.[1] === "Medium" ? "中等安保，建议消音武器减少通缉。" : "高安保帮派据点，须清场或高水平潜入；拿齐所有金色贵重品才算清理完成。",
    securityLevel: secMatch?.[1] ?? (e?.combat === "required" ? "High" : "Medium"),
    gangName: gangMatch?.[1]?.trim() ?? "Independent",
    cashMin,
    cashMax,
    lootMin: 0,
    lootMax: 0,
    totalMin: cashMin,
    totalMax: cashMax,
    weapons,
    lootItems: cashMax > 0 ? [{ type: "mixed", label: "据点总收益估值（现金+毒品+贵重品）", minValue: cashMin, maxValue: cashMax, fenceTip: "毒品优先卖给 Tyrone，珠宝/标记钞票优先卖给 Yasmani" }] : [],
    bonusVehicle: e?.bonusVehicle ?? null,
    bonusWatch: e?.bonusWatch ?? null,
    clues: codes.length ? { safeCodes: codes, codeNote: "点击代码可直接复制" } : undefined,
    summary: e?.summary ?? `隐藏非法据点（${gangMatch?.[1]?.trim() || "独立团伙"}），搜齐关键贵重品后完成，数个游戏日后会重新刷新。`,
    accessGuide: e?.guide ?? (raw.description || "进入区域开启 Focus（L3+R3）定位金色关键物品与保险箱。"),
    warnings,
    isHidden: true,
    hiddenReason: "非主线银行/便利店抢劫，属于隐藏帮派仓库与非法暗点（需自行探索触发）。",
    verificationStatus: e ? "verified" : "community",
    sourceRef: "Open GTA 6 Map (CC BY 4.0) + 多源攻略核验",
    originalDescription: raw.description || "",
    screenshotUrl: raw.screenshot ? ASSET_BASE + raw.screenshot : null,
  };
  gangOps.push(item);
  results.push(item);
}

// Track gang-op weapon names & nearby coordinates to avoid overlapping duplicate pins
const gangWeaponNames = new Set(
  gangOps.flatMap((g) => g.weapons.map((w) => w.name.toLowerCase().replace(/[^a-z0-9]/g, ""))),
);

// 2) Process Standalone Hidden Unique Weapons
for (const raw of rawLocs.filter((l) => l.type === "Unique Weapon")) {
  const desc = raw.description || "";
  if (SHOP_RE.test(desc) || EXCLUDED_WEAPON_IDS.has(raw.id)) continue;
  if (/looted during the .* illegal operation/i.test(desc)) continue;
  const normName = raw.name.toLowerCase().replace(/[^a-z0-9]/g, "");
  // Also skip if virtually identical spot to a gang op that already lists this weapon
  if (gangWeaponNames.has(normName) || gangOps.some((g) => dist(g, raw) < 3.2 && /trap house|warehouse|mansion|garage|lab|yard|base|motel|boatworks/i.test(g.nameEn + " " + desc))) {
    continue;
  }

  const e = WEAPON_ENRICH[raw.id];
  const distInfo = detectDistrict(raw.x, raw.y);
  const minChapter = e?.minChapter ?? (distInfo.region === "vice_city" ? 3 : distInfo.region === "leonida_keys" ? 1 : 2);
  const isScoop = /scoop|yellow shipping container/i.test(desc) || Boolean(e?.tags?.includes("scoop"));
  const isUnderwater = /underwater|sea floor|seabed|dive|sunken|reservoir/i.test(desc) || Boolean(e?.tags?.includes("underwater"));
  const codes = e?.codes ?? extractCodes(desc);
  const combat = e?.combat ?? (/fight|guard|knock|hostile|steal|kidnap|survive/i.test(desc) ? "required" : isScoop ? "optional" : "none");

  const tags = ["weapon", "permanent_weapon"];
  if (isScoop) tags.push("scoop");
  if (isUnderwater) tags.push("underwater");
  if (codes.length) tags.push("code");

  const warnings = [];
  if (minChapter === 1) warnings.push("第1章早期白嫖神器！金色独特变体拾取后永久解锁，即便跨章/阵亡也能在武器柜取回。");
  if (isScoop) warnings.push("需第 3 章「Meet the Heders」解锁的 Cut-Off Tool 切割工具；锯锁噪音很大，建议先戴面罩。");

  results.push({
    id: raw.id,
    name: e?.name ?? `隐藏武器 · ${raw.name}`,
    nameEn: raw.name,
    category: "weapon",
    tags,
    region: distInfo.region,
    district: distInfo.name,
    x: raw.x,
    y: raw.y,
    minChapter,
    requiresTool: e?.requiresTool ?? (isScoop ? CUTOFF_TOOL : null),
    combat,
    combatNote: combat === "required" ? "需要战斗或应对敌对拦截，建议备好防弹衣。" : combat === "optional" ? "可潜行/解谜规避冲突，注意切割或触发后可能引起通缉。" : "无战斗白嫖点，直接探索/潜泳/射击机关即可拾取。",
    cashMin: 0,
    cashMax: 0,
    lootMin: 0,
    lootMax: 0,
    totalMin: 0,
    totalMax: 0,
    weapons: [{ name: raw.name, isPermanentVariant: true, note: "金色独特变体（永久解锁，可于武器柜找回）" }],
    lootItems: [],
    clues: codes.length ? { safeCodes: codes, codeNote: "相关门禁/地堡/保险箱密码" } : undefined,
    summary: e?.summary ?? `免费隐藏独特武器（非商店购买），拾取后 Jason 与 Lucia 双方永久解锁。`,
    accessGuide: e?.guide ?? desc,
    warnings,
    isHidden: true,
    hiddenReason: "地图无图标隐藏拾取 / 彩蛋机关 / 水下沉船 / 秘密任务专属武器（已剔除全部武器店购买与主线必得项）。",
    verificationStatus: e ? "verified" : "community",
    sourceRef: "Open GTA 6 Map (CC BY 4.0) + 多源攻略核验",
    originalDescription: desc,
    screenshotUrl: raw.screenshot ? ASSET_BASE + raw.screenshot : null,
  });
}

// 3) Process High-Value Standalone Hidden Safes (strictly exclude banks/stores/marts/pawn/liquor & gang-op duplicates)
const BAD_SAFE_RE = /bank|fleeca|liquor|convenience|food mart|food center|cash & carry|gas station|pump n go|pawn|store\b|xero|supermarket|mart\b|shop\b|salon\b|grocer|payline|loan|pharmacy|jeweler/i;
const GANG_SAFE_RE = /brooks boatworks|la cascara|biker hideout|farm fix|kingpin bowling|illegal sneaker|janjak|leonida carrier|saber shipping|casa guardia|chatfield|watson bay safe house|palmer fishing|nova auto|sunset rv|sunrise rv|carter mining|hog stars|irons building|sound4sound|manatee motel|fishing shack|exotic animals|slator towing|cigar import|walker farm|vespucci mansion|ocean beach lab|industrial weed|mill station/i;

const SAFE_ENRICH = {
  "safe-112": { name: "隐秘大额保险箱（$9,000）", cashMin: 9000, cashMax: 9000, combat: "optional", summary: "社区实证高达 $9,000 现金的隐藏独立保险箱！", guide: "抵达坐标后开启 Focus 检查室内保险箱位置。" },
  "safe-070": { name: "鹈鹕谷蟹棚研究站（Crabshack）", minChapter: 1, combat: "optional", cashMin: 8000, cashMax: 10000, codes: ["0072", "0212"], pcPassword: "CLEAVES", weapons: [{ name: "Crabshack VF5", weaponClass: "定制冲锋枪", isPermanentVariant: true }], summary: "超经典隐藏解谜据点！拿永久高射速冲锋枪 Crabshack VF5 + 约 $10k 赃物包。", guide: "电脑密码 CLEAVES → 标本号翻倍得保险箱码 0072 → 码头船屋门禁码 0212，里面有 $8k–$10k 标记钞票包与 Crabshack VF5。" },
  "safe-136": { name: "Vice City Narcos 办公室保险箱", minChapter: 3, combat: "required", cashMin: 2000, cashMax: 2500, summary: "从装卸区进入的帮派隐秘办公室保险箱，约 $2,000。", guide: "经装卸泊位潜入办公室打开保险箱，留意周边巡逻人员。" },
  "safe-046": { name: "皮划艇租赁屋隐藏保险箱", minChapter: 1, combat: "none", cashMin: 1000, cashMax: 1000, summary: "Key Lento 皮划艇租赁点内藏有的轻松 $1,000 保险箱。", guide: "入内寻找隐藏保险箱，注意无人在旁时开启。" },
  "safe-113": { name: "隐藏现金保险箱（$1,000）", minChapter: 2, combat: "none", cashMin: 1000, cashMax: 1000, summary: "东侧林地周边隐蔽的 $1,000 保险箱。" },
  "safe-041": { name: "棉花嘴湖拖车保险箱（44017）", minChapter: 1, combat: "none", codes: ["44017"], cashMin: 800, cashMax: 2500, summary: "5 位固定密码隐藏拖车保险箱（Laki Maivia 拖车）。", guide: "直接输入密码 44017 静音开启。" },
  "safe-045": { name: "贝尔角沉船保险箱（731997）", minChapter: 1, combat: "none", codes: ["731997"], cashMin: 1000, cashMax: 3500, summary: "隐藏在贝尔角沉船残骸画框后的保险箱。", guide: "潜水进入沉船舱体，画框旁/后方即提示 6 位密码 731997。" },
  "safe-310": { name: "拖车地下暗堡保险箱（武器彩蛋）", minChapter: 2, combat: "none", cashMin: 0, cashMax: 0, summary: "拖车下方地下暗堡，内含武器保险箱与无头尸体录像彩蛋。", guide: "潜入拖车下方暗门进入地下掩体。" },
  "safe-336": { name: "水下 Burg Facility 1 保险箱（80085）", minChapter: 1, combat: "none", codes: ["80085"], cashMin: 0, cashMax: 0, summary: "黄色浮标正下方海底神秘基地，密码 80085，内含陨石碎片。", guide: "穿潜水服下潜进入基地输入 80085。" },
  "safe-115": { name: "码头仓库二楼保险箱（0135）", minChapter: 2, combat: "optional", codes: ["0135"], cashMin: 800, cashMax: 2000, summary: "沃森湾码头仓库二楼办公间保险箱。" },
  "safe-100": { name: "海岸警卫队大楼机密保险箱", minChapter: 3, combat: "optional", cashMin: 1500, cashMax: 4500, summary: "二楼隐秘保险箱 + 含毒品货箱，楼下可销毁监控证据。", guide: "先在一楼销毁视频证据区域找密码，再去二楼开箱搜刮。" },
  "safe-135": { name: "录音棚车库密室保险箱", minChapter: 2, combat: "none", cashMin: 1000, cashMax: 3000, summary: "卡普里录音棚车库内的隐藏密室（内含可弹奏键盘彩蛋）。" },
  "safe-140": { name: "Decor Plaza 守卫保险箱（9010）", minChapter: 3, combat: "optional", codes: ["9010"], cashMin: 1000, cashMax: 3000, summary: "密码 9010 位于守卫身上，可直接复用静音开启。" },
  "safe-069": { name: "守卫别墅二楼保险箱（4567）", minChapter: 3, combat: "required", codes: ["4567"], cashMin: 1500, cashMax: 4000, summary: "双层带守卫住宅二楼办公室保险箱，密码在一楼。" },
  "safe-055": { name: "Big Day 旅馆 115 房保险箱", minChapter: 2, combat: "none", codes: ["4242"], cashMin: 500, cashMax: 1500, summary: "与独特手枪 Stoner K17 MCD 同一旅馆房间的保险箱，密码 4242。" },
};

const safeCandidates = rawLocs.filter((l) => {
  if (l.type !== "Safe") return false;
  if (SAFE_ENRICH[l.id]) return true;
  const hay = `${l.name || ""} ${l.description || ""}`;
  if (BAD_SAFE_RE.test(hay) || GANG_SAFE_RE.test(hay)) return false;
  if (gangOps.some((g) => dist(g, l) < 2.2)) return false;
  const hasCode = /\b\d{4,6}\b/.test(hay);
  const [minV] = parseDollarRange(hay);
  return hasCode || minV >= 500 || /secret room|hidden|shipwreck|bunker|coast guard|narcos/i.test(hay);
});

for (const raw of safeCandidates) {
  const e = SAFE_ENRICH[raw.id];
  const distInfo = detectDistrict(raw.x, raw.y);
  const desc = raw.description || "";
  const [pMin, pMax] = parseDollarRange(`${raw.name || ""} ${desc}`);
  const cashMin = e?.cashMin ?? pMin;
  const cashMax = e?.cashMax ?? Math.max(pMax, pMin);
  const codes = e?.codes ?? extractCodes(desc);
  const weapons = e?.weapons ?? [];
  const minChapter = e?.minChapter ?? (distInfo.region === "vice_city" ? 3 : distInfo.region === "leonida_keys" ? 1 : 2);
  const combat = e?.combat ?? (/guard|armed|hostile/i.test(desc) ? "required" : /no code|apartment|house|office/i.test(desc) ? "none" : "optional");

  const tags = ["code", "cash"];
  if (weapons.length) tags.push("weapon", "permanent_weapon");
  if (e?.id === "safe-070" || raw.id === "safe-070") tags.push("loot");

  const rawClean = raw.name.replace(/^Safe\s*[-–:]?\s*/i, "").trim();
  const fallbackSafeName = rawClean
    ? `隐藏保险箱 · ${rawClean}`
    : `隐藏保险箱 · ${distInfo.name}${codes.length ? `（${codes[0]}）` : ""}`;

  results.push({
    id: raw.id,
    name: e?.name ?? fallbackSafeName,
    nameEn: raw.name,
    category: "safe",
    tags,
    region: distInfo.region,
    district: distInfo.name,
    x: raw.x,
    y: raw.y,
    minChapter,
    requiresTool: null,
    combat,
    combatNote: combat === "none" ? "可直接潜入输入密码/撬锁，无需正面战斗。" : combat === "optional" ? "可潜行拿到密码后静音开启，避免用粘性炸弹招来警察。" : "周边有守卫把守，建议先清场或潜行暗杀。",
    cashMin,
    cashMax,
    lootMin: raw.id === "safe-070" ? 8000 : 0,
    lootMax: raw.id === "safe-070" ? 10000 : 0,
    totalMin: cashMin,
    totalMax: cashMax,
    weapons,
    lootItems: raw.id === "safe-070" ? [{ type: "marked_bills", label: "船屋赃物包（标记钞票）", minValue: 8000, maxValue: 10000, fenceTip: "优先留给 Yasmani 变现" }] : [],
    clues: codes.length || e?.pcPassword ? { safeCodes: codes.length ? codes : undefined, pcPassword: e?.pcPassword, codeNote: "固定密码静音开启（勿随意炸锁引通缉）" } : undefined,
    summary: e?.summary ?? (cashMax > 0 ? `独立隐藏保险箱，含约 $${cashMax.toLocaleString()}。` : "无常驻图标的隐藏密码保险箱，内含现金或贵重物。"),
    accessGuide: e?.guide ?? (desc || "进入目标室内开启 Focus（L3+R3）查看墙面便签、电脑或桌角密码。"),
    warnings: minChapter === 1 ? [CH1_WARNING] : [],
    isHidden: true,
    hiddenReason: "非银行/商店常规保险箱，属于独立隐藏房间、木屋、船屋或暗室保险箱（已过滤 Fleeca、便利店、酒铺与当铺）。",
    verificationStatus: e ? "verified" : "community",
    sourceRef: "Open GTA 6 Map (CC BY 4.0) + 多源攻略核验",
    originalDescription: desc,
    screenshotUrl: raw.screenshot ? ASSET_BASE + raw.screenshot : null,
  });
}

const coreSafeIds = new Set(safeCandidates.map((s) => s.id));

// 4) Process High-Value Hidden Packages / Cash / Jewelry / Contraband Stashes
const STASH_ENRICH = {
  "hidden-package-272": { name: "长青木屋珠宝暗箱（$67,200！）", minChapter: 2, combat: "none", codes: ["7304"], lootMin: 67200, lootMax: 76800, lootType: "jewelry", summary: "全图最肥隐藏珠宝箱之一！用小刀撬开可得约 $67,200 珠宝，卖给 Yasmani 最高达 $76,800+！", guide: "塔拉洛科湖西岸木屋（密码 7304）：务必先查看/拍摄屋内两封线索邮件再开箱；旁边楼上还有独特「塔拉洛科之刀」。" },
  "hidden-package-273": { name: "Raul 策划车库现金堆（$10,000+）", minChapter: 3, combat: "none", cashMin: 10000, cashMax: 15000, summary: "二楼隐秘现金堆，无须交战直接搬走 $10,000+ 现金。", guide: "位于 Stockyard 区域 Raul 抢劫策划车库二楼。" },
  "hidden-package-411": { name: "倾覆小船浅水可卡因包（$4,800）", minChapter: 1, combat: "none", lootMin: 4800, lootMax: 4800, lootType: "narcotics", tags: ["underwater"], summary: "浅水中翻覆小船旁散落着价值约 $4,800 的可卡因砖！", guide: "乘船或游泳靠近浅水沉船直接捡取，留至第 3 章找 Tyrone 卖出最高溢价。" },
  "hidden-package-078": { name: "海滩无名尸体钱包（$1,238）", minChapter: 2, combat: "none", cashMin: 1238, cashMax: 1238, summary: "孤岛沙滩尸体旁的皮夹，白捡 $1,238 现金。" },
  "hidden-package-118": { name: "多尼沉船可卡因暗舱（$1,200）", minChapter: 1, combat: "none", lootMin: 1200, lootMax: 1200, lootType: "narcotics", tags: ["underwater"], summary: "沉船最后部甲板舱门内藏有 $1,200 可卡因。" },
  "hidden-package-178": { name: "二楼公寓制毒暗室（$1,200）", minChapter: 3, combat: "optional", lootMin: 1200, lootMax: 1200, lootType: "narcotics", summary: "二楼公寓内隐藏的小型可卡因暗室，价值 $1,200。" },
  "hidden-package-425": { name: "犬滩尸体钱包与毒品（$1,200+）", minChapter: 1, combat: "none", cashMin: 1200, cashMax: 1200, lootMin: 200, lootMax: 400, lootType: "narcotics", summary: "犬滩附近倒地角色身旁有 $1,200 现金与一包可卡因。" },
  "hidden-package-421": { name: "浴室马桶隐藏现金（$700–1,000）", minChapter: 3, combat: "none", cashMin: 700, cashMax: 1000, summary: "离谱但真实的马桶藏钱彩蛋，检查马桶即可获得 $700–$1,000。" },
  "hidden-package-308": { name: "二楼藏匿现金（$650）", minChapter: 1, combat: "none", cashMin: 650, cashMax: 650, summary: "二楼隐蔽角落的 $650 现金堆。" },
  "hidden-package-023": { name: "礁岛双包可卡因（$640）", minChapter: 1, combat: "none", lootMin: 640, lootMax: 640, lootType: "narcotics", summary: "南部岛礁海岸线隐藏的两包可卡因（合计 $640）。" },
  "hidden-package-267": { name: "沉船舵旁珠宝箱（$600）", minChapter: 1, combat: "none", lootMin: 600, lootMax: 600, lootType: "jewelry", tags: ["underwater"], summary: "沉船驾驶舵旁的隐藏珠宝盒，约 $600 珠宝。" },
  "hidden-package-056": { name: "封板木屋后廊大麻（$450）", minChapter: 2, combat: "none", lootMin: 450, lootMax: 450, lootType: "narcotics", summary: "带码头木屋后廊桌上放有 3 袋大麻（各 $150）。" },
  "hidden-package-331": { name: "蟹棚船屋跑路包（密码 0212，约 $18,000）", minChapter: 1, combat: "optional", codes: ["0212"], lootMin: 10000, lootMax: 18000, lootType: "marked_bills", summary: "与鹈鹕谷蟹棚研究站（CLEAVES → 0072）联动的船屋门禁 0212，社区实测最高约 $18,000 跑路包！", guide: "船屋门禁密码 0212（亦可由蟹棚 PC 线索链推导），内含巨额赃物包，务必留到第 3 章找 Yasmani 销赃。" },
  "hidden-package-138": { name: "多尼机场机库藏匿包（约 $4,290）", minChapter: 1, combat: "none", cashMin: 4290, cashMax: 4290, summary: "SBW 机库后方办公室屋顶床边的巨额早期包（约 $4,290）！", guide: "进 SBW 机库后上楼梯，踩美国国旗旁木箱爬上办公室屋顶即可捡到。" },
  "hidden-package-316": { name: "二楼地板通风口现金（$3,000+）", minChapter: 3, combat: "optional", cashMin: 3000, cashMax: 3500, summary: "二楼通风口内隐藏现金 $3,000+，可避开警力潜入直取。", guide: "门口可能有 SWAT 与两名警员警戒，保持视线外从二楼敞开的门潜入即可。" },
  "hidden-package-310": { name: "客厅紫水与迷幻药暗藏（$2,150）", minChapter: 3, combat: "none", lootMin: 2150, lootMax: 2150, lootType: "narcotics", summary: "民宅客厅内隐藏总值约 $2,150 的违禁品。", guide: "无须战斗，搜查客厅角落后带走卖给 Tyrone。" },
  "hidden-package-332": { name: "山洞毒品暗窖（约 $1,350）", minChapter: 2, combat: "none", lootMin: 1350, lootMax: 1350, lootType: "narcotics", summary: "偏僻洞穴内的隐藏毒品与零钱（约 $1,350）。" },
  "hidden-package-516": { name: "仓库办公室黑色锁盒（约 $1,750）", minChapter: 2, combat: "optional", cashMin: 1750, cashMax: 1750, summary: "2026-12-23 最新社区发现！办公室蓝色货架上的隐藏黑锁盒（约 $1,750）。", guide: "检查办公室蓝色货架层板。" },
};

const BAD_STASH_RE = /gas station|pharmacy|xero|money truck|grocery|groceries|shop\b|store\b|bank|fleeca|pawn|liquor/i;

const stashCandidates = rawLocs.filter((l) => {
  if (l.type !== "Hidden package") return false;
  if (STASH_ENRICH[l.id]) return true;
  const hay = `${l.name || ""} ${l.description || ""}`;
  if (BAD_STASH_RE.test(hay)) return false;
  if (/kenton/i.test(hay)) return false;
  const [minV] = parseDollarRange(hay);
  return minV >= 100;
});

for (const raw of stashCandidates) {
  const e = STASH_ENRICH[raw.id];
  const distInfo = detectDistrict(raw.x, raw.y);
  const desc = raw.description || "";
  const [pMin, pMax] = parseDollarRange(`${raw.name || ""} ${desc}`);
  const isNarcotics = /cocaine|weed|acid|shrooms|pills|meth|drug/i.test(`${raw.name} ${desc}`);
  const isJewelry = /jewel/i.test(`${raw.name} ${desc}`);
  const cashMin = e?.cashMin ?? (!isNarcotics && !isJewelry && !e?.lootType ? pMin : 0);
  const cashMax = e?.cashMax ?? (!isNarcotics && !isJewelry && !e?.lootType ? pMax : 0);
  const lootMin = e?.lootMin ?? (isNarcotics || isJewelry || e?.lootType ? pMin : 0);
  const lootMax = e?.lootMax ?? (isNarcotics || isJewelry || e?.lootType ? pMax : 0);
  const minChapter = e?.minChapter ?? (distInfo.region === "vice_city" ? 3 : distInfo.region === "leonida_keys" ? 1 : 2);
  const tags = [e?.lootType || isNarcotics || isJewelry ? "loot" : "cash", ...(e?.tags ?? [])];
  if (e?.codes?.length) tags.push("code");
  if (/underwater|sunken|wrecked boat|capsized/i.test(desc) && !tags.includes("underwater")) tags.push("underwater");

  const warnings = [];
  if (minChapter === 1 && cashMax > 0) warnings.push(CH1_WARNING);
  if (lootMax > 0) warnings.push(FENCE_WARNING);

  results.push({
    id: raw.id,
    name: e?.name ?? raw.name,
    nameEn: raw.name,
    category: "stash",
    tags,
    region: distInfo.region,
    district: distInfo.name,
    x: raw.x,
    y: raw.y,
    minChapter,
    requiresTool: null,
    combat: e?.combat ?? (/guard|people inside|patrol/i.test(desc) ? "optional" : "none"),
    combatNote: e?.combat === "optional" ? "留意室内或周边目击者，夜间潜入更安全。" : "无战斗探索点，开启 Focus 扫描高光直接带走。",
    cashMin,
    cashMax,
    lootMin,
    lootMax,
    totalMin: cashMin + lootMin,
    totalMax: cashMax + lootMax,
    weapons: [],
    lootItems:
      lootMax > 0
        ? [
            {
              type: e?.lootType ?? (isJewelry ? "jewelry" : "narcotics"),
              label:
                e?.lootType === "marked_bills"
                  ? "标记钞票赃物包"
                  : isJewelry
                    ? "隐藏珠宝赃物"
                    : "隐藏违禁品/毒品",
              minValue: lootMin,
              maxValue: lootMax,
              fenceTip:
                e?.lootType === "marked_bills" || isJewelry
                  ? "卖给 Yasmani（小古巴）可享高溢价"
                  : "卖给 Tyrone（拉佩尔）可享高溢价",
            },
          ]
        : [],
    clues: e?.codes?.length ? { safeCodes: e.codes, codeNote: "需先查看/拍摄线索邮件后再输码" } : undefined,
    summary: e?.summary ?? `无图标隐藏包裹/赃物点，估值约 $${(cashMax + lootMax).toLocaleString()}。`,
    accessGuide: e?.guide ?? desc,
    warnings,
    isHidden: true,
    hiddenReason: "地图无标注的隐藏现金盒、沉船包裹、毒品或珠宝暗箱。",
    verificationStatus: e ? "verified" : "community",
    sourceRef: "Open GTA 6 Map (CC BY 4.0) + 多源攻略核验",
    originalDescription: desc,
    screenshotUrl: raw.screenshot ? ASSET_BASE + raw.screenshot : null,
  });
}

const coreStashIds = new Set(stashCandidates.map((s) => s.id));

// 4b) Add High-Value Free World Weapon Pickups (rockets, snipers, LMGs, shotguns, legendaries, grenade launchers, explosives)
const HIGH_WP_RE = /rocket|launcher|sniper|lmg|h-at|m-at|shotgun|legendary|grenade|sticky|molotov|ak|556|sm-?69|sms-?01|assassin|wreck|gun nut/i;
const BAD_WP_RE = /ammu-?nation|ammo nation|for sale|sold only|purchas|pawn shop|gun shop|shooting range|store\b/i;
const existingWeaponCoords = results.filter((r) => r.category === "weapon" || r.category === "gang" || r.category === "safe");

for (const raw of rawLocs.filter((l) => l.type === "Weapon pickup")) {
  const hay = `${raw.name || ""} ${raw.description || ""}`;
  if (BAD_WP_RE.test(hay)) continue;
  if (!HIGH_WP_RE.test(hay)) continue;
  // Deduplicate if right on top of an existing unique weapon, gang op, or enriched safe
  if (existingWeaponCoords.some((ex) => dist(ex, raw) < 2.1)) continue;

  const distInfo = detectDistrict(raw.x, raw.y);
  const desc = raw.description || "";
  const minChapter = distInfo.region === "vice_city" ? 3 : distInfo.region === "leonida_keys" ? 1 : 2;
  const isUnderwater = /underwater|wreck|boat|sea|dive/i.test(hay);
  const combat = /kill|guard|gang|hostile|steal|warehouse/i.test(hay) ? "optional" : "none";
  const tags = ["weapon"];
  if (isUnderwater) tags.push("underwater");

  results.push({
    id: raw.id,
    name: `野外免费武器 · ${raw.name}`,
    nameEn: raw.name,
    category: "weapon",
    tags,
    region: distInfo.region,
    district: distInfo.name,
    x: raw.x,
    y: raw.y,
    minChapter,
    requiresTool: null,
    combat,
    combatNote: combat === "optional" ? "周边可能有敌对或巡逻，可潜入拾取。" : "野外/楼顶/残骸免费重武器拾取点，无须战斗。",
    cashMin: 0,
    cashMax: 0,
    lootMin: 0,
    lootMax: 0,
    totalMin: 0,
    totalMax: 0,
    weapons: [{ name: raw.name, weaponClass: "野外免费拾取（省购入费）", isPermanentVariant: false }],
    lootItems: [],
    summary: `免费野外武器拾取（非商店购买，省去武器店开支；普通拾取丢失后需重新捡取）。`,
    accessGuide: desc || "抵达坐标后留意楼顶、残骸、集装箱或木箱开启 Focus 拾取。",
    warnings: [],
    isHidden: true,
    hiddenReason: "地图无标注的野外/屋顶/沉船免费重武器与爆炸物拾取点。",
    verificationStatus: "community",
    sourceRef: "Open GTA 6 Map (CC BY 4.0)",
    originalDescription: desc,
    screenshotUrl: raw.screenshot ? ASSET_BASE + raw.screenshot : null,
  });
}

// 5) All 20 Kitty Litter Labs (Chapter 3, $2,000 each = $40,000 total!)
for (const raw of rawLocs.filter((l) => l.type === "Kitty Litter Lab")) {
  const distInfo = detectDistrict(raw.x, raw.y);
  const shortTitle = raw.name.replace(/^Kitty Litter Lab:\s*/i, "");
  results.push({
    id: raw.id,
    name: `制毒暗坊 · ${shortTitle}`,
    nameEn: raw.name,
    category: "lab",
    tags: ["cash", "loot"],
    region: distInfo.region,
    district: distInfo.name,
    x: raw.x,
    y: raw.y,
    minChapter: 3,
    chapterNote: "第 3 章 Dook / Tyrone 线后陆续可清",
    requiresTool: null,
    combat: "optional",
    combatNote: "多为隐蔽民宅/拖车/公寓，射击粉色化学烧瓶引燃销毁；部分有少量守卫。",
    cashMin: 2000,
    cashMax: 2400,
    lootMin: 0,
    lootMax: 0,
    totalMin: 2000,
    totalMax: 2400,
    weapons: [],
    lootItems: [{ type: "cash", label: "销毁暗坊赏金 + 地板/零散现金", minValue: 2000, maxValue: 2400 }],
    summary: "20 处隐藏「Kitty Litter」制毒暗坊之一，全部销毁合计 $40,000 赏金。",
    accessGuide: `特征：烟囱冒粉烟、橙色通风管、门外停放「Spin On This」洗衣车。${raw.description || ""}`,
    warnings: ["射击粉色化学瓶会引爆起火，注意保持距离与灭火逃生路线。"],
    isHidden: true,
    hiddenReason: "隐藏在拖车、公寓与储物间里的制毒暗坊（需顺线索自行寻找）。",
    verificationStatus: "verified",
    sourceRef: "Open GTA 6 Map (CC BY 4.0) + 多源攻略核验",
    originalDescription: raw.description || "",
    screenshotUrl: raw.screenshot ? ASSET_BASE + raw.screenshot : null,
  });
}

// 6) Curated Underwater Treasure Sites (grouped cleanly, 1 representative pin per wreck) + Top Luxury Watches
const treasureGroups = new Map();
for (const raw of rawLocs.filter((l) => l.type === "Treasure")) {
  const siteMatch = raw.name.match(/\(([^)]+)\)/);
  const key = siteMatch ? siteMatch[1].trim() : raw.name.replace(/\s*\d+\/\d+.*$/, "").trim();
  if (!treasureGroups.has(key)) treasureGroups.set(key, []);
  treasureGroups.get(key).push(raw);
}

for (const [siteName, items] of treasureGroups.entries()) {
  const lead = items[0];
  const distInfo = detectDistrict(lead.x, lead.y);
  const isKeys = distInfo.region === "leonida_keys";
  const count = items.length;
  const estMin = count * 1200;
  const estMax = count * 3000;
  results.push({
    id: `treasure-site-${siteName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
    name: `海底沉船秘藏 · ${siteName}（${count}件）`,
    nameEn: `${siteName} Treasure Site`,
    category: "treasure",
    tags: ["underwater", "loot"],
    region: distInfo.region,
    district: distInfo.name,
    x: Number((items.reduce((s, i) => s + i.x, 0) / count).toFixed(2)),
    y: Number((items.reduce((s, i) => s + i.y, 0) / count).toFixed(2)),
    minChapter: 1,
    requiresTool: "潜水装备 & 金属探测器（CH1「Island Dreams」解锁）",
    combat: "none",
    combatNote: "水下无人类敌人，但需携带鱼叉枪防备鲨鱼并注意氧气余量。",
    cashMin: 0,
    cashMax: 0,
    lootMin: estMin,
    lootMax: estMax,
    totalMin: estMin,
    totalMax: estMax,
    weapons: [],
    lootItems: [
      {
        type: "artifact",
        label: `共 ${count} 件沉船古董/金币（估算，视 Kenton 回收价）`,
        minValue: estMin,
        maxValue: estMax,
        fenceTip: "带回 Key Lento 码头卖给 Kenton（可开启销赃参考图层查看坐标）",
      },
    ],
    summary: `聚合展示 ${siteName} 周边全部 ${count} 件海底宝藏（${items.slice(0, 4).map((i) => i.name.replace(/\s*\(.*?\)/, "")).join("、")}${count > 4 ? "等" : ""}）。`,
    accessGuide: "靠近沉船区域后打开扩大版小地图会触发声纳提示，穿潜水服配合金属探测器逐件搜刮。",
    warnings: isKeys ? ["该沉船位于南部海域，建议在第 1 章完成后再批量出售避免早期现金波动风险。"] : [],
    isHidden: true,
    hiddenReason: "深海无标注沉船宝藏点，需自行潜泳与金属探测发现。",
    verificationStatus: "verified",
    sourceRef: "Open GTA 6 Map (CC BY 4.0) 坐标聚合",
    originalDescription: items.map((i) => `${i.name}: ${i.description || ""}`).join(" | "),
    screenshotUrl: lead.screenshot ? ASSET_BASE + lead.screenshot : null,
  });
}

// Add ALL remaining Underwater Discovery sites (sunken submarines, freighters, wrecks, Burg Facilities)
const coreTreasureCoords = results.filter((r) => r.category === "treasure");
for (const raw of rawLocs.filter((l) => l.type === "Underwater discovery")) {
  if (coreTreasureCoords.some((t) => dist(t, raw) < 2.2)) continue;
  const distInfo = detectDistrict(raw.x, raw.y);
  const isBurg = /burg facility/i.test(raw.name);
  results.push({
    id: raw.id,
    name: isBurg ? `海底神秘设施 · ${raw.name}` : `水下发现 · ${raw.name}`,
    nameEn: raw.name,
    category: "treasure",
    tags: isBurg ? ["underwater", "code"] : ["underwater", "loot"],
    region: distInfo.region,
    district: distInfo.name,
    x: raw.x,
    y: raw.y,
    minChapter: 1,
    requiresTool: "潜水装备",
    combat: "none",
    combatNote: "水下探索点，注意氧气余量并携带鱼叉枪防备鲨鱼。",
    cashMin: 0,
    cashMax: 0,
    lootMin: 0,
    lootMax: 0,
    totalMin: 0,
    totalMax: 0,
    weapons: [],
    lootItems: [],
    summary: isBurg
      ? "黄色浮标下的神秘水下基地，关联全图陨石保险箱解谜链。"
      : "隐藏水下沉船/潜艇/海床奇观发现点，常伴陨石碎片或隐藏战利品。",
    accessGuide: raw.description || "靠近水域后打开扩大版小地图留意水下提示，穿潜水服下潜。",
    warnings: ["注意潜水氧气管理，建议先完成 CH1「Island Dreams」拿潜水服。"],
    isHidden: true,
    hiddenReason: "深海无标注水下沉船与神秘设施。",
    verificationStatus: isBurg ? "verified" : "community",
    sourceRef: "Open GTA 6 Map (CC BY 4.0)",
    originalDescription: raw.description || "",
    screenshotUrl: raw.screenshot ? ASSET_BASE + raw.screenshot : null,
  });
}

// 6b) Build FULL EXTENDED HIDDEN LAYER (lazy-loaded on demand; zero missing hidden content!)
const extraResults = [];

// Extra A: All 43 Luxury Watches
for (const raw of rawLocs.filter((l) => l.type === "Luxury Watch")) {
  const distInfo = detectDistrict(raw.x, raw.y);
  const desc = raw.description || "";
  const minChapter = distInfo.region === "vice_city" ? 3 : distInfo.region === "leonida_keys" ? 1 : 2;
  extraResults.push({
    id: raw.id,
    name: `奢华腕表 · ${raw.name.replace(/^Luxury Watch\s*[-–:]?\s*/i, "") || distInfo.name}`,
    nameEn: raw.name,
    category: "watch",
    tags: ["loot"],
    region: distInfo.region,
    district: distInfo.name,
    x: raw.x,
    y: raw.y,
    minChapter,
    requiresTool: null,
    combat: /guard|armed|hostile/i.test(desc) ? "optional" : "none",
    combatNote: "多位于豪宅/别墅/公寓内部，留意目击者与通缉。",
    cashMin: 0,
    cashMax: 0,
    lootMin: 1200,
    lootMax: 3500,
    totalMin: 1200,
    totalMax: 3500,
    weapons: [],
    lootItems: [{ type: "jewelry", label: "高价奢华腕表（估价，视销赃人倍率）", minValue: 1200, maxValue: 3500, fenceTip: "卖给 Yasmani（小古巴）最高溢价" }],
    summary: "隐藏奢华名表收集品，可带往高溢价珠宝销赃人变现。",
    accessGuide: desc || "进入室内开启 Focus 扫描桌面与床头柜。",
    warnings: [FENCE_WARNING],
    isHidden: true,
    isExtra: true,
    hiddenReason: "地图无常驻图标的室内隐藏奢华腕表。",
    verificationStatus: "community",
    sourceRef: "Open GTA 6 Map (CC BY 4.0)",
    originalDescription: desc,
    screenshotUrl: raw.screenshot ? ASSET_BASE + raw.screenshot : null,
  });
}

// Extra B: All 412 SCOOP yellow shipping containers (CH3 Cut-Off Tool!)
const RICH_SCOOP_RE = /weapon|gun|rifle|pistol|smg|shotgun|rpg|launcher|car|vehicle|emerg|money|\$\d|cash|cocaine|drug|gold|jewelry|armory|kit car/i;
for (const raw of rawLocs.filter((l) => l.type === "Scoop Container")) {
  const distInfo = detectDistrict(raw.x, raw.y);
  const desc = raw.description || "";
  const hay = `${raw.name} ${desc}`;
  const isRich = RICH_SCOOP_RE.test(hay);
  const combat = /guard|security|dock|alarm|hostile|police|sterling/i.test(hay) ? "optional" : "none";
  extraResults.push({
    id: raw.id,
    name: `${isRich ? "★ 高值 " : ""}SCOOP 集装箱 · ${raw.name.replace(/^SCOOP Container\s*/i, "").replace(/^\(|\)$/g, "") || distInfo.name}`,
    nameEn: raw.name,
    category: "scoop",
    tags: isRich ? ["scoop", "rich_scoop", "loot"] : ["scoop", "loot"],
    region: distInfo.region,
    district: distInfo.name,
    x: raw.x,
    y: raw.y,
    minChapter: 3,
    requiresTool: CUTOFF_TOOL,
    combat,
    combatNote: combat === "optional" ? "码头/警报区锯锁噪音极易招来安保或通缉，建议先戴面罩。" : "锯锁噪音较大，确认周边无人再动用切割工具。",
    cashMin: 0,
    cashMax: 0,
    lootMin: isRich ? 1000 : 200,
    lootMax: isRich ? 8000 : 1200,
    totalMin: isRich ? 1000 : 200,
    totalMax: isRich ? 8000 : 1200,
    weapons: [],
    lootItems: [],
    summary: isRich ? "社区标注可能含枪械/稀有载具/毒品/现金的高价值黄色 SCOOP 集装箱！" : "常规黄色挂锁 SCOOP 集装箱，随机产出现金、雪茄、毒品或补给。",
    accessGuide: desc || "使用第 3 章「Meet the Heders」解锁的切割工具锯开锁扣。",
    warnings: ["需第 3 章切割工具；建议先戴面罩避通缉。"],
    isHidden: true,
    isExtra: true,
    hiddenReason: "需切割工具破锁的隐藏集装箱战利品点。",
    verificationStatus: "community",
    sourceRef: "Open GTA 6 Map (CC BY 4.0)",
    originalDescription: desc,
    screenshotUrl: raw.screenshot ? ASSET_BASE + raw.screenshot : null,
  });
}

// Extra C: All 132 Cocaine Flamingos
for (const raw of rawLocs.filter((l) => l.type === "Cocaine Flamingo")) {
  const distInfo = detectDistrict(raw.x, raw.y);
  const desc = raw.description || "";
  const minChapter = distInfo.region === "vice_city" ? 3 : distInfo.region === "leonida_keys" ? 1 : 2;
  extraResults.push({
    id: raw.id,
    name: `可卡因火烈鸟 · ${distInfo.name}`,
    nameEn: raw.name,
    category: "flamingo",
    tags: ["loot"],
    region: distInfo.region,
    district: distInfo.name,
    x: raw.x,
    y: raw.y,
    minChapter,
    requiresTool: null,
    combat: "none",
    combatNote: "无战斗隐藏收集，砸碎火烈鸟摆件拿取内置可卡因包。",
    cashMin: 0,
    cashMax: 0,
    lootMin: 250,
    lootMax: 600,
    totalMin: 250,
    totalMax: 600,
    weapons: [],
    lootItems: [{ type: "narcotics", label: "内置可卡因包（卖给 Tyrone）", minValue: 250, maxValue: 600 }],
    summary: "全图 132 只隐藏庭院可卡因火烈鸟之一，击碎可获违禁品与 100% 收集进度。",
    accessGuide: desc || "留意民宅草坪、后院泳池旁粉色火烈鸟摆件。",
    warnings: [],
    isHidden: true,
    isExtra: true,
    hiddenReason: "隐藏藏毒庭院装饰收集点。",
    verificationStatus: "community",
    sourceRef: "Open GTA 6 Map (CC BY 4.0)",
    originalDescription: desc,
    screenshotUrl: raw.screenshot ? ASSET_BASE + raw.screenshot : null,
  });
}

// Extra D: All 90 Gold Doubloons
for (const raw of rawLocs.filter((l) => l.type === "Doubloon")) {
  const distInfo = detectDistrict(raw.x, raw.y);
  const desc = raw.description || "";
  extraResults.push({
    id: raw.id,
    name: `海底/岛礁金币 · ${raw.name.replace(/^Gold Doubloons?\s*/i, "") || distInfo.name}`,
    nameEn: raw.name,
    category: "doubloon",
    tags: ["underwater", "loot"],
    region: distInfo.region,
    district: distInfo.name,
    x: raw.x,
    y: raw.y,
    minChapter: 1,
    requiresTool: "潜水装备 / 金属探测器",
    combat: "none",
    combatNote: "水域或海滩无敌对守卫，留意鲨鱼与氧气。",
    cashMin: 0,
    cashMax: 0,
    lootMin: 300,
    lootMax: 800,
    totalMin: 300,
    totalMax: 800,
    weapons: [],
    lootItems: [{ type: "artifact", label: "古金币（可卖给 Kenton）", minValue: 300, maxValue: 800 }],
    summary: "全图 90 枚隐藏海底/岛礁金币之一。",
    accessGuide: desc || "使用潜水服配合金属探测器在水底搜寻。",
    warnings: [],
    isHidden: true,
    isExtra: true,
    hiddenReason: "隐藏水下古金币。",
    verificationStatus: "community",
    sourceRef: "Open GTA 6 Map (CC BY 4.0)",
    originalDescription: desc,
    screenshotUrl: raw.screenshot ? ASSET_BASE + raw.screenshot : null,
  });
}

// Extra E: All remaining non-bank/non-store/non-gang hidden Safes
for (const raw of rawLocs.filter((l) => l.type === "Safe")) {
  if (coreSafeIds.has(raw.id)) continue;
  const hay = `${raw.name || ""} ${raw.description || ""}`;
  if (BAD_SAFE_RE.test(hay) || GANG_SAFE_RE.test(hay)) continue;
  if (gangOps.some((g) => dist(g, raw) < 2.2)) continue;
  const distInfo = detectDistrict(raw.x, raw.y);
  const desc = raw.description || "";
  const minChapter = inferChapterFromText(desc, distInfo.region === "vice_city" ? 3 : distInfo.region === "leonida_keys" ? 1 : 2);
  const rawClean = raw.name.replace(/^Safe\s*[-–:]?\s*/i, "").trim();
  extraResults.push({
    id: raw.id,
    name: rawClean ? `其余保险箱 · ${rawClean}` : `其余隐藏保险箱 · ${distInfo.name}`,
    nameEn: raw.name,
    category: "extra_safe",
    tags: ["code", "cash"],
    region: distInfo.region,
    district: distInfo.name,
    x: raw.x,
    y: raw.y,
    minChapter,
    requiresTool: null,
    combat: /guard|armed|hostile/i.test(desc) ? "optional" : "none",
    combatNote: "多数为随机动态密码或无需密码，注意周围目击者。",
    cashMin: 0,
    cashMax: 0,
    lootMin: 0,
    lootMax: 0,
    totalMin: 0,
    totalMax: 0,
    weapons: [],
    lootItems: [],
    summary: "其余非银行/非商店独立隐藏保险箱（上游暂未标注固定密码或具体金额，可配合 Focus 搜寻现场便签）。",
    accessGuide: desc || "开启 Focus（L3+R3）寻找周围电脑邮件、墙贴或便签密码。",
    warnings: [],
    isHidden: true,
    isExtra: true,
    hiddenReason: "独立非商业隐藏保险箱（全量补齐）。",
    verificationStatus: "community",
    sourceRef: "Open GTA 6 Map (CC BY 4.0)",
    originalDescription: desc,
    screenshotUrl: raw.screenshot ? ASSET_BASE + raw.screenshot : null,
  });
}

// Extra F: All remaining non-shop Hidden Packages
for (const raw of rawLocs.filter((l) => l.type === "Hidden package")) {
  if (coreStashIds.has(raw.id)) continue;
  const hay = `${raw.name || ""} ${raw.description || ""}`;
  if (BAD_STASH_RE.test(hay)) continue;
  const distInfo = detectDistrict(raw.x, raw.y);
  const desc = raw.description || "";
  const minChapter = inferChapterFromText(desc, distInfo.region === "vice_city" ? 3 : distInfo.region === "leonida_keys" ? 1 : 2);
  extraResults.push({
    id: raw.id,
    name: `隐藏包裹 · ${raw.name}`,
    nameEn: raw.name,
    category: "extra_stash",
    tags: ["loot"],
    region: distInfo.region,
    district: distInfo.name,
    x: raw.x,
    y: raw.y,
    minChapter,
    requiresTool: null,
    combat: "none",
    combatNote: "探索隐藏点，一般无强制战斗。",
    cashMin: 0,
    cashMax: 0,
    lootMin: 0,
    lootMax: 0,
    totalMin: 0,
    totalMax: 0,
    weapons: [],
    lootItems: [],
    summary: "其余隐藏包裹/小额藏点（上游暂未标具体金额）。",
    accessGuide: desc || "抵达坐标后开启 Focus 扫描高光物品。",
    warnings: [],
    isHidden: true,
    isExtra: true,
    hiddenReason: "无图标隐藏包裹（全量补齐）。",
    verificationStatus: "community",
    sourceRef: "Open GTA 6 Map (CC BY 4.0)",
    originalDescription: desc,
    screenshotUrl: raw.screenshot ? ASSET_BASE + raw.screenshot : null,
  });
}

// Extra G: All 1,140 Yellow Loot Boxes
for (const raw of rawLocs.filter((l) => l.type === "Yellow Loot Box")) {
  const distInfo = detectDistrict(raw.x, raw.y);
  const desc = raw.description || "";
  const minChapter = distInfo.region === "vice_city" ? 3 : distInfo.region === "leonida_keys" ? 1 : 2;
  extraResults.push({
    id: raw.id,
    name: `黄箱 · ${raw.name.replace(/^Yellow Loot Box\s*/i, "").replace(/^\(|\)$/g, "") || distInfo.name}`,
    nameEn: raw.name,
    category: "lootbox",
    tags: ["loot"],
    region: distInfo.region,
    district: distInfo.name,
    x: raw.x,
    y: raw.y,
    minChapter,
    requiresTool: null,
    combat: "none",
    combatNote: "路边/屋顶/车库随机黄色战利品箱，无强制战斗。",
    cashMin: 0,
    cashMax: 0,
    lootMin: 0,
    lootMax: 0,
    totalMin: 0,
    totalMax: 0,
    weapons: [],
    lootItems: [],
    summary: "随机产出现金、珠宝或收藏卡的黄色战利品箱。",
    accessGuide: desc || "开启 Focus 寻找黄色箱体。",
    warnings: [],
    isHidden: true,
    isExtra: true,
    hiddenReason: "全图随机隐藏黄色战利品箱（按需展开）。",
    verificationStatus: "community",
    sourceRef: "Open GTA 6 Map (CC BY 4.0)",
    originalDescription: desc,
    screenshotUrl: raw.screenshot ? ASSET_BASE + raw.screenshot : null,
  });
}

// 6.5) Build Special Vehicles (Wyman Kit Cars, iconic Vehicle spawns, Standout named/Set/military vehicles)
const BAD_VEH_RE = /\(for sale\)|for sale for \$|dealership|showroom|you can buy/i;
const KEY_CLONER_TOOL = "Key Cloner（密钥克隆器，CH3「Clonin' Keys, Makin' Gs」解锁）";

const VEHICLE_SET_ZH = {
  "Ripped & Shredded": "改装野兽",
  "Pedal Power": "特殊单车",
  Retro: "复古经典",
  "Law & Order": "执法特种",
  "All-Terrain": "全地形越野",
  "Leonida Man": "莱昂尼达怪咖",
  Lowriders: "跳跳车低趴",
  "Fine Art": "彩绘艺术",
  "DriveShaft Famous": "传奇名车",
  Topper: "怪趣顶饰",
  Patriot: "美式硬核",
  "Blinged Up": "土豪镀金",
  "Clout Chaser": "网红联名",
  Chopper: "美式重机",
  "Street Racer": "街头赛车",
  "Hot Rods": "复古热棒",
  Donks: "巨轮 Donk",
  "Swamp Style": "沼泽气垫艇",
  "Ultra-Luxe": "顶级奢华",
  Throwback: "情怀怀旧",
  Girlypop: "潮流甜酷",
  "Race Bikes": "赛事摩托",
  "Stock Car": "纳斯卡赛车",
  "Demolition Derby": "撞车大赛",
  Mudder: "泥地巨兽",
};

const VEHICLE_ENRICH = {
  "standout-vehicle-063": {
    name: "Hauners Ridgway 秘密坦克（Russo 地堡奖励）",
    minChapter: 3,
    combat: "optional",
    codes: ["085355"],
    summary: "隐藏秘密支线「President Russo's Bunkers」终极奖励坦克！不可存车库，但每次都会在此固定刷新。",
    guide: "先用键盘密码 085355 打开大松林地下 IAA 地堡井盖，通电并播放办公室录音后按控制室按钮即可开启载具库。",
  },
  "vehicle-spawn-002": {
    name: "F-16 战斗机机库（军事基地）",
    minChapter: 2,
    combat: "required",
    summary: "隐藏可劫取战斗机刷点，机库内停放 F-16 战机。",
    guide: "军事禁区高通缉风险，建议高速俯冲或载具冲入机库直接起飞脱离。",
  },
  "vehicle-spawn-044": {
    name: "坦克集群刷新点（10+ 辆）",
    minChapter: 2,
    combat: "required",
    summary: "区域内同时刷新超过 10 辆坦克的重型军火载具点。",
    guide: "重兵把守，建议先备好防弹衣或从空中降落抢夺后突围。",
  },
  "vehicle-spawn-030": {
    name: "Cheetah 隐藏超跑（1010 壁画全收集奖励）",
    minChapter: 3,
    combat: "none",
    summary: "找齐全部 5 处 1010 壁画后，车库内自动解锁生成的奖励超跑。",
    guide: "需先完成 5 处 1010 Mural 壁画发现后前来车库领取。",
  },
  "vehicle-spawn-080": {
    name: "井盖涂鸦彩蛋奖励车（Manhole Tags）",
    minChapter: 3,
    combat: "none",
    summary: "跟随井盖涂鸦线索链抵达终点车库后可获得的隐藏奖励车。",
    guide: "完成 Manhole Tags 线索追踪后直接入库领取。",
  },
  "vehicle-spawn-385": {
    name: "EJ 的绝版摩托 Sanchez（含 $4,000 赃物包+手枪）",
    minChapter: 2,
    combat: "none",
    cashMin: 4000,
    cashMax: 4000,
    lootMin: 2600,
    lootMax: 2600,
    summary: "Billy 抢劫后 EJ 失踪遗留的独特摩托，旁边同时有他的 K17 手枪与 $4,000 赃物包！",
    guide: "直接前往拾取赃物包、手枪，摩托卖给 Moses 还可赚 $2,600+。",
  },
  "standout-vehicle-128": {
    name: "Benefactor 实金 Dubsta（附 2 艘黄金摩托艇）",
    minChapter: 3,
    combat: "optional",
    summary: "车库内停着纯金涂装 Dubsta 越野车，旁边还有两艘黄金 Jet Ski！",
    guide: "需要第 3 章密钥克隆器（Key Cloner）破解启动，车辆带标准 GPS 追踪器。",
  },
  "vehicle-spawn-115": {
    name: "可驾驶巨型货轮（含 2 个 SCOOP 集装箱）",
    minChapter: 3,
    combat: "optional",
    summary: "罕见可亲自驾驶的巨型货轮，甲板上另载有两个黄色 SCOOP 集装箱。",
    guide: "登船后若有第 3 章切割工具可顺手切开甲板集装箱。",
  },
  "vehicle-spawn-004": {
    name: "'55 Stainer（终极版限定复古车）",
    minChapter: 3,
    edition: "ultimate",
    combat: "none",
    summary: "终极版（Ultimate Edition）Vintage Vice City Pack 限定载具。",
  },
  "vehicle-spawn-005": {
    name: "隐藏 R33 Skyline 风格跑车",
    minChapter: 2,
    combat: "none",
    summary: "隐藏在车库与灌木丛后方的经典日系风格跑车。",
  },
  "vehicle-spawn-009": {
    name: "Western Sovereign 107（锁门隐藏摩托）",
    minChapter: 1,
    combat: "optional",
    summary: "隐藏在独木舟租赁处锁门后方的稀有重型摩托。",
  },
};

function parseVehicleValue(desc) {
  let cashMin = 0;
  let cashMax = 0;
  let lootMin = 0;
  let lootMax = 0;
  const bag = desc.match(/loot\s+bag\s*\(\$\s?([\d,]+)\)/i);
  if (bag) {
    cashMin = Number(bag[1].replace(/,/g, ""));
    cashMax = cashMin;
  }
  const sell = desc.match(/(?:sells\s+for|resale\s+value|buys\s+it\s+for|pays)\s*\$\s?([\d,]+)/i);
  if (sell) {
    lootMin = Number(sell[1].replace(/,/g, ""));
    lootMax = lootMin;
  }
  return { cashMin, cashMax, lootMin, lootMax };
}

// A) All 15 Wyman Kit Car hidden parts -> CORE vehicle
for (const raw of rawLocs.filter((l) => l.type === "Wyman Car")) {
  const distInfo = detectDistrict(raw.x, raw.y);
  const desc = raw.description || "";
  const minChapter = inferChapterFromText(desc, distInfo.region === "vice_city" ? 3 : distInfo.region === "leonida_keys" ? 1 : 2);
  const carName = raw.name.replace(/\s+part\s+\d+\/\d+/i, "").trim();
  results.push({
    id: raw.id,
    name: `组装车零件 · ${raw.name}`,
    nameEn: raw.name,
    category: "vehicle",
    tags: ["loot"],
    region: distInfo.region,
    district: distInfo.name,
    x: raw.x,
    y: raw.y,
    minChapter,
    requiresTool: null,
    combat: "none",
    combatNote: "隐藏组装车零件搜集点，一般无强制战斗（部分需破门进入车库）。",
    cashMin: 0,
    cashMax: 0,
    lootMin: 0,
    lootMax: 0,
    totalMin: 0,
    totalMax: 0,
    weapons: [],
    lootItems: [],
    bonusVehicle: `${carName}（集齐全部零件组装绝版车）`,
    summary: `Wyman 隐藏组装车「${carName}」的部件之一，集齐后可修复获取绝版车。`,
    accessGuide: desc || "抵达坐标后开启 Focus 搜索隐藏车库/集装箱部件。",
    warnings: [],
    isHidden: true,
    hiddenReason: "地图无明示标注的隐藏组装车零件。",
    verificationStatus: "community",
    sourceRef: "Open GTA 6 Map (CC BY 4.0)",
    originalDescription: desc,
    screenshotUrl: raw.screenshot ? ASSET_BASE + raw.screenshot : null,
  });
}

// B) Iconic Vehicle spawn points (9 items) -> CORE vehicle
for (const raw of rawLocs.filter((l) => l.type === "Vehicle spawn")) {
  const e = VEHICLE_ENRICH[raw.id];
  const distInfo = detectDistrict(raw.x, raw.y);
  const desc = raw.description || "";
  const defaultCh = distInfo.region === "vice_city" ? 3 : distInfo.region === "leonida_keys" ? 1 : 2;
  const minChapter = e?.minChapter ?? inferChapterFromText(desc, defaultCh);
  results.push({
    id: raw.id,
    name: e?.name ?? `特殊载具 · ${raw.name}`,
    nameEn: raw.name,
    category: "vehicle",
    tags: ["loot"],
    region: distInfo.region,
    district: distInfo.name,
    x: raw.x,
    y: raw.y,
    minChapter,
    edition: e?.edition,
    requiresTool: null,
    combat: e?.combat ?? (/fighter|tank|military|locked gate/i.test(`${raw.name} ${desc}`) ? "optional" : "none"),
    combatNote: e?.combat === "required" ? "军事禁区或重兵守卫，抢夺后需迅速摆脱通缉。" : "自由刷新的特殊/稀有载具点。",
    cashMin: 0,
    cashMax: 0,
    lootMin: 0,
    lootMax: 0,
    totalMin: 0,
    totalMax: 0,
    weapons: [],
    lootItems: [],
    bonusVehicle: raw.name,
    summary: e?.summary ?? (desc || "社区标定的固定特殊载具/飞行器刷新点。"),
    accessGuide: e?.guide ?? (desc || "前往坐标附近查看刷新；若未出现可存档读档或绕远重刷。"),
    warnings: e?.edition === "ultimate" ? ["终极版（Ultimate Edition）限定载具，标准版可在筛选栏隐藏。"] : [],
    isHidden: true,
    hiddenReason: "地图无明示商店出售的隐藏/固定特殊载具刷点。",
    verificationStatus: "community",
    sourceRef: "Open GTA 6 Map (CC BY 4.0)",
    originalDescription: desc,
    screenshotUrl: raw.screenshot ? ASSET_BASE + raw.screenshot : null,
  });
}

// C) Standout vehicles (971 total) -> split into CORE special (named/Set/military/reward/code/SCOOP/key cloner) & EXTRA wild cars
for (const raw of rawLocs.filter((l) => l.type === "Standout vehicle")) {
  const hay = `${raw.name || ""} ${raw.description || ""}`;
  if (BAD_VEH_RE.test(hay)) continue; // Exclude for-sale & dealership showroom cars

  const e = VEHICLE_ENRICH[raw.id];
  const distInfo = detectDistrict(raw.x, raw.y);
  const desc = raw.description || "";
  const setMatch = desc.match(/^Set:\s*([^;]+);/i);
  const setEn = setMatch ? setMatch[1].trim() : null;
  const setZh = setEn ? VEHICLE_SET_ZH[setEn] || setEn : null;

  const isStandoutNamed = raw.id.startsWith("standout-vehicle-");
  const isHighSpecial =
    Boolean(e) ||
    isStandoutNamed ||
    Boolean(setEn) ||
    /tank|fighter|jet\b|buzzard|sea sparrow|military heli|mural|reward|cargo ship|drivable|manhole tags|scoop|cut-?off|cutter|key cloner|ej.{0,3}s sanchez|golden jet ski|secret|questline|\bcode\b/i.test(hay);

  const defaultCh = distInfo.region === "vice_city" ? 3 : distInfo.region === "leonida_keys" ? 1 : 2;
  const minChapter = e?.minChapter ?? inferChapterFromText(desc, defaultCh);
  const codes = e?.codes ?? extractCodes(desc);
  const vals = e?.cashMax || e?.lootMax
    ? { cashMin: e.cashMin || 0, cashMax: e.cashMax || 0, lootMin: e.lootMin || 0, lootMax: e.lootMax || 0 }
    : parseVehicleValue(desc);
  const totalMin = vals.cashMin + vals.lootMin;
  const totalMax = vals.cashMax + vals.lootMax;

  const combat =
    e?.combat ??
    (/tank|military|guards?|armed|threaten|hostile/i.test(hay) ? "optional" : "none");
  const warnings = [];
  if (/advanced tracker/i.test(desc)) warnings.push("含高级 GPS 追踪器，建议开往 Randy 销赃或准备破解工具。");
  else if (/standard tracker/i.test(desc)) warnings.push("含标准 GPS 追踪器。");
  if (/can't be stored in a garage/i.test(desc)) warnings.push("无法存入个人车库，但会固定在此位置无限刷新。");
  if (setZh && /unlock/i.test(desc)) warnings.push("存在主线前置解锁条件，请核对当前章节进度。");

  const tags = ["loot"];
  if (codes.length) tags.push("code");
  if (totalMax > 0) tags.push("cash");

  const chapterNoteMatch = desc.match(/unlocked\s*:\s*([^;\n]+)/i);
  const obj = {
    id: raw.id,
    name: e?.name ?? (setZh ? `绝版载具[${setZh}] · ${raw.name}` : isHighSpecial ? `特殊载具 · ${raw.name}` : `野生稀车 · ${raw.name}`),
    nameEn: raw.name,
    category: isHighSpecial ? "vehicle" : "extra_vehicle",
    tags,
    region: distInfo.region,
    district: distInfo.name,
    x: raw.x,
    y: raw.y,
    minChapter,
    chapterNote: chapterNoteMatch ? `解锁条件：${chapterNoteMatch[1].trim()}` : undefined,
    requiresTool: null,
    combat,
    combatNote:
      combat === "required"
        ? "需突破安保/军方防守，建议准备防弹衣或高速脱身。"
        : combat === "optional"
          ? "现场可能存在守卫、警报或追踪器，建议潜行或迅速驶离。"
          : "无强制战斗的特殊载具发现点（部分车门上锁或需输入密码）。",
    cashMin: vals.cashMin,
    cashMax: vals.cashMax,
    lootMin: vals.lootMin,
    lootMax: vals.lootMax,
    totalMin,
    totalMax,
    weapons: [],
    lootItems:
      vals.lootMax > 0
        ? [{ type: "mixed", label: "车辆销赃估值（参考 Moses/Randy）", minValue: vals.lootMin, maxValue: vals.lootMax, fenceTip: "无追踪器找 Moses，超跑/高追踪找 Randy。" }]
        : [],
    bonusVehicle: setEn ? `${raw.name}（${setEn} 套装）` : raw.name,
    clues: codes.length ? { safeCodes: codes } : undefined,
    summary: e?.summary ?? (setZh ? `典藏套装「${setZh} (${setEn})」独特涂装载具，可在地图坐标直接获取或收集。` : desc || "社区标记的特殊/稀有野生载具刷新点。"),
    accessGuide: e?.guide ?? (desc || "前往坐标附近查看；若未刷出可稍作远离或存档读档触发。"),
    warnings,
    isHidden: true,
    isExtra: !isHighSpecial ? true : undefined,
    hiddenReason: isHighSpecial ? "隐藏独特涂装/套装/军用/彩蛋奖励载具（排除车行售卖）。" : "野外罕见载具刷新点（全量扩展库）。",
    verificationStatus: "community",
    sourceRef: "Open GTA 6 Map (CC BY 4.0)",
    originalDescription: desc,
    screenshotUrl: raw.screenshot ? ASSET_BASE + raw.screenshot : null,
  };

  if (isHighSpecial) results.push(obj);
  else extraResults.push(obj);
}

// 7) Build Optional Reference Layer: Fences (ONLY true Fences + Kenton, NO ordinary pawn shops)
const FENCE_ENRICH = {
  "fence-005": {
    name: "Brian's Lockup（布莱恩仓库）",
    fenceKind: "goods",
    minChapter: 1,
    availabilityNote: "仅第 1 章可用（跨章后离场）",
    doorCode: "7700",
    ratings: { narcotics: "very_low", jewelry: "very_low", marked_bills: "very_low" },
    tip: "新手期过渡销赃点，全品类收购价极低；大额赃物建议先存后备箱/安全屋。",
  },
  "fence-006": {
    name: "Donnie's Trailer（多尼拖车）",
    fenceKind: "goods",
    minChapter: 1,
    availabilityNote: "仅第 1 章可用（跨章前离场）",
    ratings: { narcotics: "low", jewelry: "very_low", marked_bills: "very_low" },
    tip: "比 Brian 的毒品收价略高一点，仍不适合倾销高价值珠宝和标记钞票。",
  },
  "fence-008": {
    name: "Dunk's Trailer（邓克拖车）",
    fenceKind: "goods",
    minChapter: 2,
    availabilityNote: "第 2 章解锁（西区备用）",
    ratings: { narcotics: "low", jewelry: "low", marked_bills: "very_low" },
    tip: "将赃物放进他门口车辆后备箱完成交易，第 3 章进城前应急用。",
  },
  "fence-012": {
    name: "Tyrone（泰隆 · 毒品高溢价首选）",
    fenceKind: "goods",
    minChapter: 3,
    availabilityNote: "第 3 章解锁 · 罪恶都市 La Perle",
    ratings: { narcotics: "high", jewelry: "medium", marked_bills: "medium" },
    tip: "全图收购【毒品 Narcotics】价格最高的专家！所有可卡因、冰毒、大麻优先卖给他。",
  },
  "fence-013": {
    name: "Yasmani（亚斯马尼 · 珠宝/标记钞票首选）",
    fenceKind: "goods",
    minChapter: 3,
    availabilityNote: "第 3 章解锁 · 小古巴 Tropik Haze 烟店",
    ratings: { narcotics: "medium", jewelry: "high", marked_bills: "high" },
    tip: "全图收购【珠宝 Jewelry & 标记钞票 Marked Bills】价格最高！长青木屋 $67k 珠宝必来此处。",
  },
  "fence-007": {
    name: "Moses Watkins（摩西 · 普通黑车收购）",
    fenceKind: "vehicle",
    minChapter: 2,
    availabilityNote: "第 2 章解锁 · 盖尔霍恩港",
    ratings: { vehicles: "收购无 GPS 追踪器的普通盗抢车辆，也可付费洗白注册为个人载具" },
    tip: "常设心愿清单额外加价，适合处置帮派据点抢来的车。",
  },
  "fence-009": {
    name: "Randy Kozlov（兰迪 · 豪车超跑销赃）",
    fenceKind: "vehicle",
    minChapter: 3,
    availabilityNote: "第 3 章解锁 · Balsero",
    ratings: { vehicles: "收购带高级 GPS 追踪器的顶级超跑/豪车（如 Emerus 等）" },
    tip: "搭配 WAiNK 扫描任务和豪宅/物流园抢来的超跑，单辆常赚 $30,000+。",
  },
  "fence-014": {
    name: "Captain Kenton（肯顿 · 海底宝藏买家）",
    fenceKind: "treasure",
    minChapter: 1,
    availabilityNote: "第 1 章「Island Dreams」后解锁",
    ratings: { artifacts: "高价回收全图 33 处水下沉船金币与历史文物" },
    tip: "从潜水沉船捞到的黄金器皿和金币统一带到这里变现。",
  },
};

const fences = rawLocs
  .filter((l) => l.type === "Fence" && FENCE_ENRICH[l.id])
  .map((raw) => {
    const e = FENCE_ENRICH[raw.id];
    const distInfo = detectDistrict(raw.x, raw.y);
    return {
      id: raw.id,
      name: e.name,
      nameEn: raw.name,
      fenceKind: e.fenceKind,
      region: distInfo.region,
      district: distInfo.name,
      x: raw.x,
      y: raw.y,
      minChapter: e.minChapter,
      availabilityNote: e.availabilityNote,
      doorCode: e.doorCode,
      ratings: e.ratings,
      tip: e.tip,
    };
  });

// Districts & Labels
const districts = rawDistricts.map((d) => ({
  name: d.name,
  nameZh: DISTRICT_META[d.name]?.zh ?? d.name,
  region: DISTRICT_META[d.name]?.region ?? "grassrivers",
  rings: d.rings,
}));

const labels = rawLabels.map((l) => ({
  name: l.name,
  nameZh: DISTRICT_META[l.name]?.zh ?? l.name,
  x: l.x,
  y: l.y,
}));

const extraCounts = {};
let richScoopCount = 0;
const unlockKeyCounts = {};

const NEED_CUTOFF_RE =
  /\b(?:open|inside|in|top of)\s+(?:the\s+|a\s+)?(?:yellow\s+)?scoop\s+container\b|\b(?:need|needs|require|requires|required)\b[^.]{0,40}\b(?:cut-?off|cutting|cutter)\s+tool\b/i;
const NEED_KEY_CLONER_RE = /\bkey\s*cloner\b/i;
const NEED_CROWBAR_RE = /\b(?:need|needs|require|requires)\s+(?:a\s+)?crowbar\b/i;
const NEED_LOCKPICK_RE = /\blockpick\s+gun\b/i;
const SECRET_MISSION_RE = /\bby invitation only\b|\bsecret mission\b|\bquestline\b|\bmissable\b|可错过|秘密任务|秘密支线/i;

function applyProgressionMetadata(item) {
  const keys = new Set(item.unlockKeys || []);
  const desc = `${item.originalDescription || ""}`;
  const guide = `${item.accessGuide || ""}`;

  // Cut-Off Tool (CH3 "Meet the Heders") — excludes "Next to the SCOOP container"
  if (
    item.category === "scoop" ||
    item.id === "luxury-watch-042" ||
    (item.requiresTool && /cut-?off|cutter/i.test(item.requiresTool)) ||
    (!/\bnext\s+to\s+the\s+scoop\s+container\b/i.test(desc) && NEED_CUTOFF_RE.test(desc))
  ) {
    keys.add("cut_off_tool");
    item.minChapter = Math.max(item.minChapter, 3);
    if (!item.requiresTool) item.requiresTool = CUTOFF_TOOL;
    if (!item.tags.includes("scoop")) item.tags.push("scoop");
  }

  // Key Cloner (CH3 "Clonin' Keys, Makin' Gs") — info tag + CH3 gate
  if (NEED_KEY_CLONER_RE.test(desc)) {
    keys.add("key_cloner");
    item.minChapter = Math.max(item.minChapter, 3);
    if (!item.requiresTool) item.requiresTool = KEY_CLONER_TOOL;
  }

  // Diving gear & metal detector (explicitly required via requiresTool, avoids free-gear caves & loot garages)
  if (item.requiresTool && /潜水|金属探测|scuba|diving|metal\s*detector/i.test(item.requiresTool)) {
    keys.add("diving");
  }

  // Kitty Litter labs (CH3 Dook / Tyrone storyline)
  if (item.category === "lab") {
    keys.add("kitty_labs");
    item.minChapter = Math.max(item.minChapter, 3);
    if (!item.chapterNote) item.chapterNote = "第 3 章 Dook / Tyrone 线后陆续可清";
  }

  // Final chapter locked gang ops
  if (item.minChapter >= 5) {
    keys.add("final_chapter");
    if (!item.chapterNote) item.chapterNote = "终章解锁";
  }

  // Secondary tool / missable info tags (shown in detail drawer, non-blocking in 4-toggle HUD)
  if (NEED_CROWBAR_RE.test(desc)) {
    keys.add("crowbar");
    if (!item.requiresTool) item.requiresTool = "Crowbar（撬棍）";
  }
  if (NEED_LOCKPICK_RE.test(desc)) {
    keys.add("lockpick");
    if (!item.requiresTool) item.requiresTool = "Lockpick Gun（开锁枪）";
  }
  if (SECRET_MISSION_RE.test(`${desc} ${guide}`)) {
    keys.add("secret_mission");
  }

  item.unlockKeys = [...keys];
  for (const k of item.unlockKeys) {
    unlockKeyCounts[k] = (unlockKeyCounts[k] || 0) + 1;
  }
}

for (const x of results) applyProgressionMetadata(x);
for (const x of extraResults) {
  applyProgressionMetadata(x);
  extraCounts[x.category] = (extraCounts[x.category] || 0) + 1;
  if (x.tags.includes("rich_scoop")) richScoopCount++;
}
const coreCounts = {};
for (const x of results) coreCounts[x.category] = (coreCounts[x.category] || 0) + 1;

const skippedIds = new Set();
const gangOpIds = new Set(gangOps.map((g) => g.id));
// Record every upstream ID we intentionally excluded or merged into a gang op/treasure group
const targetTypes = new Set(["Unique Weapon", "Gang operation", "Safe", "Hidden package", "Kitty Litter Lab", "Scoop Container", "Luxury Watch", "Cocaine Flamingo", "Doubloon", "Treasure", "Underwater discovery", "Wyman Car", "Vehicle spawn", "Standout vehicle"]);
const emittedIds = new Set([...results.map((r) => r.id), ...extraResults.map((r) => r.id)]);
for (const raw of rawLocs) {
  if (!targetTypes.has(raw.type)) continue;
  if (!emittedIds.has(raw.id) && !gangOpIds.has(raw.id)) {
    skippedIds.add(raw.id);
  }
}

const meta = {
  updatedAt: new Date().toISOString().slice(0, 10),
  upstreamLastModified: process.env.UPSTREAM_LAST_MODIFIED || null,
  upstreamEtag: process.env.UPSTREAM_ETAG || null,
  upstreamTotal: rawLocs.length,
  coreTotal: results.length,
  extraTotal: extraResults.length,
  grandTotal: results.length + extraResults.length,
  richScoopCount,
  coreCounts,
  extraCounts,
  unlockKeyCounts,
  fenceCount: fences.length,
};

fs.writeFileSync(path.join(OUT_DIR, "hidden-locations.json"), JSON.stringify(results));
fs.writeFileSync(path.join(OUT_DIR, "extra-hidden.json"), JSON.stringify(extraResults));
fs.writeFileSync(path.join(OUT_DIR, "excluded-ids.json"), JSON.stringify([...skippedIds]));
fs.writeFileSync(path.join(OUT_DIR, "meta.json"), JSON.stringify(meta, null, 2));
fs.writeFileSync(path.join(OUT_DIR, "fences.json"), JSON.stringify(fences, null, 2));
fs.writeFileSync(path.join(OUT_DIR, "districts.json"), JSON.stringify(districts));
fs.writeFileSync(path.join(OUT_DIR, "labels.json"), JSON.stringify(labels, null, 2));

console.log(`Built CORE=${results.length} + EXTRA=${extraResults.length} (GRAND=${meta.grandTotal}) + FENCES=${fences.length}`);
console.log("  Core:", coreCounts);
console.log("  Extra:", extraCounts, "| richScoop:", richScoopCount);
