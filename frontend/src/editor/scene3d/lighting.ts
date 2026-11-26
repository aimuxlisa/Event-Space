/** Свет и небо по времени суток (SPEC §10). Чистая функция. */
export interface Lighting {
  /** Направление на солнце или луну (единичный вектор, Y вверх). */
  sunDir: [number, number, number];
  sunColor: string;
  sunIntensity: number;
  skyColor: string;
  ambientIntensity: number;
  night: boolean;
}

const mix = (a: string, b: string, t: number): string => {
  const k = Math.max(0, Math.min(1, t));
  const p = (s: string, i: number) => parseInt(s.slice(i, i + 2), 16);
  return "#" + [1, 3, 5].map((i) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * k).toString(16).padStart(2, "0")).join("");
};

export function lightingForTime(hour: number): Lighting {
  // Солнце восходит в 6:00 и заходит в 20:00.
  const t = (hour - 6) / 14;
  const elevation = t >= 0 && t <= 1 ? Math.sin(Math.PI * t) : 0;
  const night = hour < 5.5 || hour > 20.5;
  const day = Math.min(1, elevation * 1.6);
  const twilight = night ? 0 : 1 - day;
  const azimuth = Math.PI * (0.15 + 0.7 * Math.max(0, Math.min(1, t)));
  const el = night ? 0.7 : Math.max(0.18, elevation);
  const dir: [number, number, number] = [Math.cos(azimuth) * Math.sqrt(1 - el * el * 0.8), 0.35 + el, Math.sin(azimuth) * 0.6];
  const len = Math.hypot(...dir);
  return {
    sunDir: [dir[0] / len, dir[1] / len, dir[2] / len],
    sunColor: night ? "#8aa4d8" : mix("#fff6e8", "#ff9a52", twilight),
    sunIntensity: night ? 0.25 : 0.7 + 1.9 * day,
    skyColor: night ? "#0c1224" : mix(mix("#8fb9e8", "#e59a6e", twilight), "#0c1224", hour > 19.5 || hour < 6.5 ? 0.45 : 0),
    ambientIntensity: night ? 0.18 : 0.45 + 0.5 * day,
    night,
  };
}

export const TIME_PRESETS = [
  { preset: "morning", label: "Утро", hour: 8 },
  { preset: "day", label: "День", hour: 13 },
  { preset: "evening", label: "Вечер", hour: 19 },
  { preset: "night", label: "Ночь", hour: 23 },
] as const;

export const formatHour = (h: number): string => `${String(Math.floor(h) % 24).padStart(2, "0")}:${String(Math.round((h % 1) * 60) % 60).padStart(2, "0")}`;
