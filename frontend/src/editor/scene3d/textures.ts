/** Процедурные текстуры покрытий с физическим размером (без загрузки файлов). */
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from "three";
import { materialById } from "../../catalog/materials";

const cache = new Map<string, CanvasTexture>();

/** Псевдослучайность с постоянным зерном: текстура одинакова при каждом запуске. */
function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

function shade(hex: string, k: number): string {
  const c = [1, 3, 5].map((i) => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k))));
  return `rgb(${c.join(",")})`;
}

/** Размер одного повтора рисунка в метрах. */
const TILE_M: Record<string, number> = { laminate_light: 1.2, parquet_oak: 1.2, wood_deck: 1.4, tile_white: 1.2, marble_white: 2, paving_stone: 1, grass: 1.5, sand: 1.5, carpet_grey: 1, brick_red: 1, panels_wood: 1.2 };

export function surfaceTexture(materialId: string): CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const cached = cache.get(materialId);
  if (cached) return cached;
  const base = materialById.get(materialId)?.color ?? "#cccccc";
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d");
  if (!g) return null;
  const r = rng(7 + materialId.length * 131);
  g.fillStyle = base;
  g.fillRect(0, 0, size, size);

  if (["laminate_light", "parquet_oak", "wood_deck", "panels_wood"].includes(materialId)) {
    const rows = 8;
    const h = size / rows;
    for (let i = 0; i < rows; i++) {
      const shift = r() * size;
      for (let j = -1; j < 3; j++) {
        const x = shift + (j * size) / 2;
        g.fillStyle = shade(base, 0.88 + r() * 0.22);
        g.fillRect(x, i * h, size / 2 - 2, h - 2);
        g.strokeStyle = "rgba(60,35,10,0.12)";
        for (let k = 0; k < 5; k++) {
          const y = i * h + r() * h;
          g.beginPath();
          g.moveTo(x, y);
          g.bezierCurveTo(x + 80, y + r() * 6, x + 160, y - r() * 6, x + size / 2, y);
          g.stroke();
        }
      }
    }
  } else if (["tile_white", "paving_stone", "brick_red"].includes(materialId)) {
    const cols = materialId === "brick_red" ? 4 : materialId === "paving_stone" ? 5 : 2;
    const rows = materialId === "brick_red" ? 10 : cols;
    g.fillStyle = shade(base, 0.72);
    g.fillRect(0, 0, size, size);
    for (let i = 0; i < rows; i++)
      for (let j = -1; j < cols; j++) {
        g.fillStyle = shade(base, 0.92 + r() * 0.14);
        const off = materialId !== "tile_white" && i % 2 ? size / cols / 2 : 0;
        g.fillRect(j * (size / cols) + off + 2, i * (size / rows) + 2, size / cols - 4, size / rows - 4);
      }
  } else {
    const dots = materialId === "marble_white" ? 0 : 9000;
    for (let i = 0; i < dots; i++) {
      g.fillStyle = shade(base, 0.75 + r() * 0.45);
      const x = r() * size;
      const y = r() * size;
      g.fillRect(x, y, materialId === "grass" ? 2 : 3, materialId === "grass" ? 5 + r() * 6 : 3);
    }
    if (materialId === "marble_white") {
      g.strokeStyle = "rgba(110,110,120,0.25)";
      for (let i = 0; i < 14; i++) {
        g.lineWidth = r() * 2;
        g.beginPath();
        g.moveTo(r() * size, r() * size);
        g.bezierCurveTo(r() * size, r() * size, r() * size, r() * size, r() * size, r() * size);
        g.stroke();
      }
    }
  }

  const tex = new CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 8;
  // UV поверхностей заданы в метрах сцены, поэтому повтор = 1 / размер рисунка.
  const m = TILE_M[materialId] ?? 1.5;
  tex.repeat.set(1 / m, 1 / m);
  cache.set(materialId, tex);
  return tex;
}
