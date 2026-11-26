import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { Check } from "lucide-react";
import { cn } from "./cn";

/** Переход по стрелкам внутри группы кнопок (radiogroup, tablist). */
export function arrowNavigate<T>(
  e: KeyboardEvent,
  items: readonly T[],
  current: number,
  select: (index: number) => void,
  orientation: "horizontal" | "both" = "both",
) {
  const keysNext = orientation === "horizontal" ? ["ArrowRight"] : ["ArrowRight", "ArrowDown"];
  const keysPrev = orientation === "horizontal" ? ["ArrowLeft"] : ["ArrowLeft", "ArrowUp"];
  let next = -1;
  if (keysNext.includes(e.key)) next = (current + 1) % items.length;
  else if (keysPrev.includes(e.key)) next = (current - 1 + items.length) % items.length;
  else if (e.key === "Home") next = 0;
  else if (e.key === "End") next = items.length - 1;
  if (next >= 0) {
    e.preventDefault();
    select(next);
  }
}

export interface SegmentedProps<T extends string> {
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string; icon?: ReactNode }>;
  onChange: (value: T) => void;
  size?: "sm" | "md";
  className?: string;
}

/** Переключатель из нескольких вариантов (radiogroup со стрелками). */
export function Segmented<T extends string>({ label, value, options, onChange, size = "md", className }: SegmentedProps<T>) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const current = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  return (
    <div role="radiogroup" aria-label={label} className={cn("inline-flex w-fit rounded-control border border-border bg-surface-2 p-0.5", className)}>
      {options.map((o, i) => {
        const checked = o.value === value;
        return (
          <button
            key={o.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={checked ? 0 : -1}
            onClick={() => onChange(o.value)}
            onKeyDown={(e) =>
              arrowNavigate(e, options, current, (n) => {
                const opt = options[n];
                if (!opt) return;
                onChange(opt.value);
                refs.current[n]?.focus();
              })
            }
            className={cn(
              "inline-flex items-center gap-1.5 rounded-[5px] font-medium transition-colors duration-150",
              size === "sm" ? "h-7 px-2.5 text-sm" : "h-9 px-3.5 text-base",
              checked ? "bg-surface text-text shadow-sm" : "text-muted hover:text-text",
            )}
          >
            {o.icon}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export interface SwitchProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  description?: string;
}

export function Switch({ label, checked, onChange, disabled, description }: SwitchProps) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="flex flex-col">
        <label htmlFor={id} className="text-base text-text">
          {label}
        </label>
        {description ? <span className="text-sm text-muted">{description}</span> : null}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-150",
          "disabled:cursor-not-allowed disabled:opacity-50",
          checked ? "bg-accent" : "bg-border",
        )}
      >
        <span
          aria-hidden
          className={cn(
            "inline-block size-5 rounded-full bg-white shadow transition-transform duration-150",
            checked ? "translate-x-[22px]" : "translate-x-0.5",
          )}
        />
      </button>
    </div>
  );
}

export interface SliderProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step?: number;
  /** Как показать значение рядом с подписью, например «19:00». */
  format?: (value: number) => string;
  disabled?: boolean;
}

export function Slider({ label, value, onChange, min, max, step = 1, format, disabled }: SliderProps) {
  const id = useId();
  const shown = format ? format(value) : String(value);
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between text-sm">
        <label htmlFor={id} className="font-medium text-text">
          {label}
        </label>
        <output htmlFor={id} className="tabular text-muted">
          {shown}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-valuetext={shown}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[var(--accent)] disabled:opacity-50"
      />
    </div>
  );
}

export interface ChoiceCardProps {
  title: string;
  description?: string;
  image?: ReactNode;
  selected: boolean;
  onSelect: () => void;
  disabled?: boolean;
}

/** Карточка выбора в опросе: картинка + название, выбранное состояние рамкой и значком. */
export function ChoiceCard({ title, description, image, selected, onSelect, disabled }: ChoiceCardProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onSelect}
      className={cn(
        "relative flex flex-col items-start gap-2 rounded-card border bg-surface p-3 text-left transition-colors duration-150",
        "disabled:cursor-not-allowed disabled:opacity-50",
        selected ? "border-accent ring-1 ring-accent" : "border-border hover:border-muted",
      )}
    >
      {image ? <div className="flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-control bg-surface-2">{image}</div> : null}
      <span className="text-base font-medium text-text">{title}</span>
      {description ? <span className="text-sm text-muted">{description}</span> : null}
      {selected ? (
        <span aria-hidden className="absolute top-2 right-2 flex size-6 items-center justify-center rounded-full bg-accent text-accent-text">
          <Check className="size-4" />
        </span>
      ) : null}
    </button>
  );
}
