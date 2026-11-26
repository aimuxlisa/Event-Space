/**
 * Единицы (SPEC §6): модель хранит сантиметры; сцена Three.js — метры (100 см = 1 единица).
 * Преобразование выполняется только на границе сцены, чтобы не масштабировать дважды.
 */
import { formatNumberRu, parseNumberRu } from "../../ui/number";

export const CM_PER_SCENE_UNIT = 100;
/** Геометрический допуск: касание без проникновения допустимо (SPEC §6.9). */
export const EPS_CM = 0.1;

export const cmToScene = (cm: number): number => cm / CM_PER_SCENE_UNIT;
export const sceneToCm = (units: number): number => units * CM_PER_SCENE_UNIT;

export const cm2ToM2 = (cm2: number): number => cm2 / 10_000;
export const cmToM = (cm: number): number => cm / 100;

/**
 * Множитель для модели, у которой исходные единицы файла — метры, сантиметры или миллиметры.
 * Применяется один раз при загрузке модели (SPEC §11.3).
 */
export function assetUnitToScene(unit: "m" | "cm" | "mm"): number {
  return unit === "m" ? 1 : unit === "cm" ? 1 / CM_PER_SCENE_UNIT : 1 / (CM_PER_SCENE_UNIT * 10);
}

/** Ввод в метрах («12,5») → целые сантиметры; null — если это не число. Две цифры после запятой. */
export function metersInputToCm(raw: string): number | null {
  const m = parseNumberRu(raw);
  if (m === null) return null;
  return Math.round(Math.round(m * 100 * 100) / 100);
}

/** «1 500 см» → «15 м», «1 250 см» → «12,5 м». */
export function formatLengthM(cm: number): string {
  return `${formatNumberRu(cmToM(cm), 2)} м`;
}

export function formatLengthCm(cm: number): string {
  return `${Math.round(cm)} см`;
}

/** Площадь в м² с запятой, до двух знаков. */
export function formatAreaM2(cm2: number): string {
  return `${formatNumberRu(cm2ToM2(cm2), 2)} м²`;
}

export const degToRad = (deg: number): number => (deg * Math.PI) / 180;

/** Угол в диапазон [0, 360). */
export function normalizeDeg(deg: number): number {
  const r = deg % 360;
  const n = r < 0 ? r + 360 : r;
  return n >= 360 - 1e-9 ? 0 : n;
}
