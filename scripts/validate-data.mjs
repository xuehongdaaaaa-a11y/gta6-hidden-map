import fs from "node:fs";
import path from "node:path";

const dataDir = process.env.DATA_DIR || path.join(process.cwd(), "public/data");
const corePath = path.join(dataDir, "hidden-locations.json");
const extraPath = path.join(dataDir, "extra-hidden.json");
const fencePath = path.join(dataDir, "fences.json");

const coreLocations = JSON.parse(fs.readFileSync(corePath, "utf8"));
const extraLocations = fs.existsSync(extraPath) ? JSON.parse(fs.readFileSync(extraPath, "utf8")) : [];
const fences = JSON.parse(fs.readFileSync(fencePath, "utf8"));

const TILES = { minX: 160, minY: 160, maxX: 832, maxY: 800 };
const VALID_REGIONS = new Set(["vice_city", "port_gellhorn", "ambrosia", "leonida_keys", "grassrivers", "mount_kalaga"]);
const VALID_CATS = new Set([
  "weapon", "gang", "safe", "stash", "lab", "treasure", "vehicle",
  "watch", "scoop", "flamingo", "doubloon", "extra_safe", "extra_stash", "extra_vehicle", "lootbox",
]);
const VALID_COMBAT = new Set(["none", "optional", "required"]);
const VALID_UNLOCK_KEYS = new Set(["diving", "cut_off_tool", "kitty_labs", "final_chapter", "crowbar", "lockpick", "key_cloner", "secret_mission"]);

const FORBIDDEN_PATTERNS = [
  { re: /\bfleeca\b/i, label: "Fleeca Bank" },
  { re: /\bammu-?nation\b/i, label: "Ammu-Nation" },
  { re: /\bammo nation\b/i, label: "Ammo Nation" },
  { re: /\bfor sale at\b|\bsold only at\b|\bpurchasable\b/i, label: "Shop Purchase" },
  { re: /\bglobe oil food center\b|\brighto cash & carry\b|\bxero food mart\b|\bpayline loans\b|\bhuck's pump n go\b/i, label: "Explicit Store/Loan" },
  { re: /\bpawn city\b|\bvice city pawn\b|\bzenon.{0,3}s pawn\b|\bmartez empe/i, label: "Regular Pawn Shop" },
  { re: /\bocean beach liquor store\b|\bambrosia liquors\b|\bramon.{0,3}s groceries\b|\bjeweler\b/i, label: "Regular Liquor/Grocery/Jewelry Store" },
  { re: /\breward for the main mission\b|\bautomatically at the end of\b/i, label: "Main Mission Automatic Reward" },
  { re: /\(for sale\)|for sale for \$|\bdealership\b|\bshowroom\b/i, label: "Vehicle For Sale / Dealership" },
];

const ids = new Set();
const errors = [];

function checkList(list, label) {
  for (const item of list) {
    if (ids.has(item.id)) errors.push(`[${label}] Duplicate id: ${item.id}`);
    ids.add(item.id);
    if (item.isHidden !== true) errors.push(`${item.id}: isHidden must be true`);
    if (!VALID_CATS.has(item.category)) errors.push(`${item.id}: invalid category ${item.category}`);
    if (!VALID_REGIONS.has(item.region)) errors.push(`${item.id}: invalid region ${item.region}`);
    if (!VALID_COMBAT.has(item.combat)) errors.push(`${item.id}: invalid combat ${item.combat}`);
    if (!Number.isInteger(item.minChapter) || item.minChapter < 1 || item.minChapter > 5) {
      errors.push(`${item.id}: invalid minChapter ${item.minChapter}`);
    }
    if (typeof item.x !== "number" || typeof item.y !== "number" || item.x < TILES.minX || item.x > TILES.maxX || item.y < TILES.minY || item.y > TILES.maxY) {
      errors.push(`${item.id}: coordinates out of bounds (${item.x}, ${item.y})`);
    }
    for (const field of ["cashMin", "cashMax", "lootMin", "lootMax", "totalMin", "totalMax"]) {
      if (typeof item[field] !== "number" || item[field] < 0) {
        errors.push(`${item.id}: invalid numeric field ${field}=${item[field]}`);
      }
    }
    if (item.totalMin > item.totalMax) errors.push(`${item.id}: totalMin > totalMax`);
    if (!item.hiddenReason || item.hiddenReason.length < 4) errors.push(`${item.id}: missing hiddenReason`);
    if (item.unlockKeys !== undefined) {
      if (!Array.isArray(item.unlockKeys)) errors.push(`${item.id}: unlockKeys must be array`);
      else {
        for (const k of item.unlockKeys) {
          if (!VALID_UNLOCK_KEYS.has(k)) errors.push(`${item.id}: invalid unlockKey ${k}`);
        }
      }
    }

    if (label === "core") {
      const hay = `${item.nameEn} ${item.name} ${item.originalDescription || ""}`;
      for (const { re, label: fLabel } of FORBIDDEN_PATTERNS) {
        if (re.test(hay)) errors.push(`${item.id} (${item.nameEn}): matched forbidden rule [${fLabel}]`);
      }
    }
  }
}

checkList(coreLocations, "core");
checkList(extraLocations, "extra");

for (const f of fences) {
  if (!VALID_REGIONS.has(f.region)) errors.push(`fence ${f.id}: invalid region ${f.region}`);
  if (f.x < TILES.minX || f.x > TILES.maxX || f.y < TILES.minY || f.y > TILES.maxY) {
    errors.push(`fence ${f.id}: coordinates out of bounds`);
  }
}

if (errors.length > 0) {
  console.error("Validation FAILED with", errors.length, "error(s):");
  errors.slice(0, 30).forEach((e) => console.error("  -", e));
  process.exit(1);
}

const byCore = {};
for (const l of coreLocations) byCore[l.category] = (byCore[l.category] || 0) + 1;
const byExtra = {};
for (const l of extraLocations) byExtra[l.category] = (byExtra[l.category] || 0) + 1;

console.log(`Validation PASSED: CORE=${coreLocations.length} + EXTRA=${extraLocations.length} (TOTAL=${coreLocations.length + extraLocations.length}) + FENCES=${fences.length}`);
console.log("  Core:", byCore);
console.log("  Extra:", byExtra);
