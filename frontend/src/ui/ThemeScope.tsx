import type { ReactNode } from "react";
import { cn } from "./cn";

export type ThemeName = "light" | "dark";

/**
 * Область с темой. Переменные из theme.css наследуются вниз по дереву,
 * поэтому редактор оборачивается в <ThemeScope theme="dark">, а сайт остаётся светлым.
 */
export function ThemeScope({ theme, children, className }: { theme: ThemeName; children: ReactNode; className?: string }) {
  return (
    <div data-theme={theme} className={cn("bg-bg text-text", className)}>
      {children}
    </div>
  );
}
