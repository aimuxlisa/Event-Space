import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/** Контраст пар «текст на фоне» не ниже 4,5:1 (DESIGN §2, WCAG AA). */
const css = readFileSync(resolve(__dirname, "../../src/ui/theme.css"), "utf8");

function tokens(selector: string): Record<string, string> {
  const start = css.indexOf(selector);
  expect(start, `нет блока ${selector}`).toBeGreaterThanOrEqual(0);
  const block = css.slice(css.indexOf("{", start) + 1, css.indexOf("}", start));
  const out: Record<string, string> = {};
  for (const m of block.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) out[m[1]!] = m[2]!;
  return out;
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const foregrounds = ["text", "text-muted", "accent", "success", "warning", "danger"];
const backgrounds = ["bg", "surface", "surface-2"];

describe.each([
  ["светлая", '[data-theme="light"]'],
  ["тёмная", '[data-theme="dark"]'],
])("тема %s", (_name, selector) => {
  const t = tokens(selector);

  it("содержит все токены", () => {
    for (const k of [...foregrounds, ...backgrounds, "border", "accent-text", "selection"]) expect(t[k], k).toMatch(/^#/);
  });

  for (const fg of foregrounds)
    for (const bg of backgrounds)
      it(`${fg} на ${bg} ≥ 4,5`, () => {
        expect(contrast(t[fg]!, t[bg]!)).toBeGreaterThanOrEqual(4.5);
      });

  it("текст кнопки на акценте ≥ 4,5", () => {
    expect(contrast(t["accent-text"]!, t.accent!)).toBeGreaterThanOrEqual(4.5);
  });
});

it("проверка контраста считает известные значения", () => {
  expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
  expect(contrast("#777777", "#ffffff")).toBeCloseTo(4.48, 2);
});
