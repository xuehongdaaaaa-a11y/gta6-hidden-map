import { CATEGORY_META, COMBAT_META, CORE_CATEGORIES, EXTRA_CATEGORIES } from "../constants";
import type { CategoryId, CombatLevel } from "../types";

export interface SpriteImage {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

const PIN_CATS: Array<Exclude<CategoryId, "fence">> = [...CORE_CATEGORIES, ...EXTRA_CATEGORIES];
const COMBATS: CombatLevel[] = ["none", "optional", "required"];

function drawGlyph(ctx: CanvasRenderingContext2D, cat: CategoryId, cx: number, cy: number, s: number, color: string) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(1.7, s * 0.13);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.translate(cx, cy);
  const r = s * 0.44;

  switch (cat) {
    case "weapon": {
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-r, 0);
      ctx.lineTo(-r * 0.45, 0);
      ctx.moveTo(r * 0.45, 0);
      ctx.lineTo(r, 0);
      ctx.moveTo(0, -r);
      ctx.lineTo(0, -r * 0.45);
      ctx.moveTo(0, r * 0.45);
      ctx.lineTo(0, r);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "gang": {
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.92);
      ctx.lineTo(r * 0.78, -r * 0.52);
      ctx.lineTo(r * 0.72, r * 0.16);
      ctx.quadraticCurveTo(r * 0.5, r * 0.72, 0, r * 0.96);
      ctx.quadraticCurveTo(-r * 0.5, r * 0.72, -r * 0.72, r * 0.16);
      ctx.lineTo(-r * 0.78, -r * 0.52);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#1f0909";
      ctx.lineWidth = Math.max(1.5, s * 0.09);
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.38);
      ctx.lineTo(0, r * 0.35);
      ctx.moveTo(-r * 0.32, -r * 0.04);
      ctx.lineTo(r * 0.32, -r * 0.04);
      ctx.stroke();
      break;
    }
    case "safe":
    case "extra_safe": {
      ctx.beginPath();
      ctx.roundRect(-r * 0.78, -r * 0.65, r * 1.56, r * 1.38, r * 0.22);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, r * 0.05, r * 0.3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "stash":
    case "extra_stash": {
      ctx.font = `800 ${Math.round(s * 0.88)}px Inter, system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("$", 0, s * 0.04);
      break;
    }
    case "lab": {
      ctx.beginPath();
      ctx.moveTo(-r * 0.28, -r * 0.85);
      ctx.lineTo(r * 0.28, -r * 0.85);
      ctx.moveTo(-r * 0.2, -r * 0.82);
      ctx.lineTo(-r * 0.2, -r * 0.28);
      ctx.lineTo(-r * 0.76, r * 0.68);
      ctx.quadraticCurveTo(-r * 0.82, r * 0.84, -r * 0.62, r * 0.84);
      ctx.lineTo(r * 0.62, r * 0.84);
      ctx.quadraticCurveTo(r * 0.82, r * 0.84, r * 0.76, r * 0.68);
      ctx.lineTo(r * 0.2, -r * 0.28);
      ctx.lineTo(r * 0.2, -r * 0.82);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-r * 0.44, r * 0.34);
      ctx.lineTo(r * 0.44, r * 0.34);
      ctx.lineTo(r * 0.64, r * 0.72);
      ctx.lineTo(-r * 0.64, r * 0.72);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case "treasure": {
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.92);
      ctx.lineTo(r * 0.78, 0);
      ctx.lineTo(0, r * 0.92);
      ctx.lineTo(-r * 0.78, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#083344";
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "vehicle":
    case "extra_vehicle": {
      // Crisp side-profile sports car silhouette
      ctx.beginPath();
      ctx.moveTo(-r * 0.88, r * 0.22);
      ctx.lineTo(-r * 0.82, -r * 0.08);
      ctx.lineTo(-r * 0.45, -r * 0.16);
      ctx.lineTo(-r * 0.18, -r * 0.56);
      ctx.lineTo(r * 0.34, -r * 0.56);
      ctx.lineTo(r * 0.62, -r * 0.12);
      ctx.lineTo(r * 0.88, -r * 0.04);
      ctx.lineTo(r * 0.88, r * 0.22);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#082f49";
      ctx.beginPath();
      ctx.arc(-r * 0.46, r * 0.28, r * 0.26, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1.1, s * 0.08);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(r * 0.48, r * 0.28, r * 0.26, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case "watch": {
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.76, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.42);
      ctx.lineTo(0, 0);
      ctx.lineTo(r * 0.32, r * 0.22);
      ctx.stroke();
      break;
    }
    case "scoop": {
      ctx.beginPath();
      ctx.roundRect(-r * 0.86, -r * 0.56, r * 1.72, r * 1.12, 1.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-r * 0.3, -r * 0.52);
      ctx.lineTo(-r * 0.3, r * 0.52);
      ctx.moveTo(r * 0.3, -r * 0.52);
      ctx.lineTo(r * 0.3, r * 0.52);
      ctx.stroke();
      break;
    }
    case "flamingo": {
      ctx.font = `800 ${Math.round(s * 0.78)}px Inter, system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("F", 0, s * 0.04);
      break;
    }
    case "doubloon": {
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.74, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#713f12";
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "lootbox": {
      ctx.beginPath();
      ctx.roundRect(-r * 0.62, -r * 0.62, r * 1.24, r * 1.24, 2);
      ctx.fill();
      break;
    }
    case "fence": {
      ctx.beginPath();
      ctx.moveTo(-r * 0.65, -r * 0.28);
      ctx.lineTo(r * 0.65, -r * 0.28);
      ctx.lineTo(r * 0.3, -r * 0.62);
      ctx.moveTo(r * 0.65, r * 0.28);
      ctx.lineTo(-r * 0.65, r * 0.28);
      ctx.lineTo(-r * 0.3, r * 0.62);
      ctx.stroke();
      break;
    }
  }
  ctx.restore();
}

export function renderPinSprite(
  cat: Exclude<CategoryId, "fence">,
  combat: CombatLevel,
  done: boolean,
  locked: boolean,
  starred: boolean,
): SpriteImage {
  const isExtra = (EXTRA_CATEGORIES as string[]).includes(cat);
  const scale = 2;
  const logicalSize = isExtra ? 34 : 40;
  const size = logicalSize * scale;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);

  const cx = logicalSize / 2;
  const cy = logicalSize / 2;
  const baseR = isExtra ? 10 : 13;

  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.5)";
  ctx.shadowBlur = isExtra ? 4 : 6;
  ctx.shadowOffsetY = 2;

  if (!done && !locked && !isExtra) {
    if (combat === "required") {
      ctx.beginPath();
      ctx.arc(cx, cy, baseR + 3.2, 0, Math.PI * 2);
      ctx.strokeStyle = COMBAT_META.required.ring;
      ctx.lineWidth = 2.2;
      ctx.stroke();
    } else if (combat === "optional") {
      ctx.save();
      ctx.setLineDash([4, 2.5]);
      ctx.beginPath();
      ctx.arc(cx, cy, baseR + 3.0, 0, Math.PI * 2);
      ctx.strokeStyle = COMBAT_META.optional.ring;
      ctx.lineWidth = 1.9;
      ctx.stroke();
      ctx.restore();
    }
  }

  ctx.globalAlpha = locked ? 0.45 : done ? 0.6 : 1;
  ctx.beginPath();
  ctx.arc(cx, cy, baseR, 0, Math.PI * 2);
  ctx.fillStyle = done ? "#334155" : CATEGORY_META[cat].color;
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = locked ? 0.55 : done ? 0.8 : 1;
  ctx.beginPath();
  ctx.arc(cx, cy, baseR, 0, Math.PI * 2);
  ctx.lineWidth = isExtra ? 1.6 : 2;
  ctx.strokeStyle = done ? "#94a3b8" : combat === "required" && !isExtra ? "#26080a" : "#f5efe6";
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = locked ? 0.6 : done ? 0.72 : 1;
  const glyphColor = cat === "doubloon" || cat === "lootbox" ? "#1e293b" : "#ffffff";
  drawGlyph(ctx, cat, cx, cy, isExtra ? 10.5 : 14, done ? "#cbd5e1" : glyphColor);
  ctx.restore();

  if (done) {
    const ox = isExtra ? 7.2 : 9.5;
    ctx.beginPath();
    ctx.arc(cx + ox, cy + ox, isExtra ? 4.4 : 5.2, 0, Math.PI * 2);
    ctx.fillStyle = "#10b981";
    ctx.fill();
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = "#081220";
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + ox - 2, cy + ox);
    ctx.lineTo(cx + ox - 0.3, cy + ox + 1.7);
    ctx.lineTo(cx + ox + 2.4, cy + ox - 1.5);
    ctx.strokeStyle = "#042f2e";
    ctx.lineWidth = 1.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke();
  } else if (locked) {
    const ox = isExtra ? 7.2 : 9.5;
    ctx.beginPath();
    ctx.arc(cx + ox, cy + ox, isExtra ? 4.2 : 5.2, 0, Math.PI * 2);
    ctx.fillStyle = "#1e293b";
    ctx.fill();
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = "#94a3b8";
    ctx.stroke();
    ctx.fillStyle = "#cbd5e1";
    ctx.fillRect(cx + ox - 1.8, cy + ox - 0.5, 3.6, 3.0);
  }

  if (starred && !done) {
    const ox = isExtra ? 7.2 : 9.5;
    ctx.beginPath();
    ctx.arc(cx + ox, cy - ox, isExtra ? 3.8 : 4.6, 0, Math.PI * 2);
    ctx.fillStyle = "#facc15";
    ctx.fill();
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = "#081220";
    ctx.stroke();
  }

  return { width: size, height: size, data: ctx.getImageData(0, 0, size, size).data };
}

export function renderFenceSprite(kind: "goods" | "vehicle" | "treasure"): SpriteImage {
  const scale = 2;
  const logicalSize = 36;
  const size = logicalSize * scale;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);

  const cx = logicalSize / 2;
  const cy = logicalSize / 2;
  const r = 11.5;

  const fill = kind === "goods" ? "#334155" : kind === "vehicle" ? "#3f3f46" : "#164e63";
  const border = kind === "goods" ? "#e2e8f0" : kind === "vehicle" ? "#facc15" : "#22d3ee";

  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 5;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r, cy);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - r, cy);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();

  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r, cy);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - r, cy);
  ctx.closePath();
  ctx.lineWidth = 2;
  ctx.strokeStyle = border;
  ctx.stroke();

  drawGlyph(ctx, "fence", cx, cy, 12, border);
  return { width: size, height: size, data: ctx.getImageData(0, 0, size, size).data };
}

export function registerAllSprites(map: maplibregl.Map): void {
  for (const cat of PIN_CATS) {
    for (const combat of COMBATS) {
      for (const done of [false, true]) {
        for (const locked of [false, true]) {
          for (const starred of [false, true]) {
            const key = `pin:${cat}:${combat}:${done ? 1 : 0}:${locked ? 1 : 0}:${starred ? 1 : 0}`;
            if (!map.hasImage(key)) {
              map.addImage(key, renderPinSprite(cat, combat, done, locked, starred), { pixelRatio: 2 });
            }
          }
        }
      }
    }
  }
  for (const kind of ["goods", "vehicle", "treasure"] as const) {
    const key = `fence:${kind}`;
    if (!map.hasImage(key)) {
      map.addImage(key, renderFenceSprite(kind), { pixelRatio: 2 });
    }
  }
}
