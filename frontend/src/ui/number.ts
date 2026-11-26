/**
 * Разбор числа, введённого человеком: принимает запятую и точку, пробелы между разрядами.
 * Возвращает null для пустой строки и некорректного ввода (NaN, бесконечность, лишние символы).
 */
export function parseNumberRu(raw: string): number | null {
  const s = raw.replace(/[\s ]/g, "").replace(",", ".");
  if (s === "" || !/^[-+]?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Округляет до заданного числа знаков после запятой. */
export function roundTo(n: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round(n * f) / f;
}

/** Форматирует число по-русски: запятая, без лишних нулей. */
export function formatNumberRu(n: number, maxDecimals = 2): string {
  return n.toLocaleString("ru-RU", { maximumFractionDigits: maxDecimals, useGrouping: false });
}

export type NumberCheck = { ok: true; value: number } | { ok: false; message: string };

/** Проверка ввода числа с пределами. Сообщения — для пользователя. */
export function checkNumber(
  raw: string,
  opts: { min?: number; max?: number; decimals?: number; unit?: string; required?: boolean },
): NumberCheck {
  const { min, max, decimals = 0, unit = "", required = true } = opts;
  const n = parseNumberRu(raw);
  const u = unit ? ` ${unit}` : "";
  if (n === null) {
    if (raw.trim() === "" && !required) return { ok: true, value: Number.NaN };
    return { ok: false, message: raw.trim() === "" ? "Введите число" : "Введите число, например 12,5" };
  }
  const value = roundTo(n, decimals);
  if (min !== undefined && value < min) return { ok: false, message: `Не меньше ${formatNumberRu(min)}${u}` };
  if (max !== undefined && value > max) return { ok: false, message: `Не больше ${formatNumberRu(max)}${u}` };
  return { ok: true, value };
}
