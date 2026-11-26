import { useId, useRef, type ReactNode } from "react";
import { Lock, MoreHorizontal } from "lucide-react";
import { Button, IconButton } from "./Button";
import { arrowNavigate } from "./Choice";
import { cn } from "./cn";

export interface TabsProps<T extends string> {
  label: string;
  value: T;
  tabs: ReadonlyArray<{ value: T; label: string; content: ReactNode }>;
  onChange: (value: T) => void;
}

/** Вкладки по шаблону WAI-ARIA: стрелки, Home, End. */
export function Tabs<T extends string>({ label, value, tabs, onChange }: TabsProps<T>) {
  const base = useId();
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const current = Math.max(
    0,
    tabs.findIndex((t) => t.value === value),
  );
  const active = tabs[current];
  return (
    <div>
      <div role="tablist" aria-label={label} className="flex gap-1 border-b border-border">
        {tabs.map((t, i) => {
          const selected = i === current;
          return (
            <button
              key={t.value}
              ref={(el) => {
                refs.current[i] = el;
              }}
              id={`${base}-tab-${i}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`${base}-panel-${i}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(t.value)}
              onKeyDown={(e) =>
                arrowNavigate(
                  e,
                  tabs,
                  current,
                  (n) => {
                    const tab = tabs[n];
                    if (!tab) return;
                    onChange(tab.value);
                    refs.current[n]?.focus();
                  },
                  "horizontal",
                )
              }
              className={cn(
                "-mb-px border-b-2 px-3 py-2 text-base font-medium transition-colors duration-150",
                selected ? "border-accent text-text" : "border-transparent text-muted hover:text-text",
              )}
            >
              {t.label}
            </button>
          );
        })}
      </div>
      {active ? (
        <div role="tabpanel" id={`${base}-panel-${current}`} aria-labelledby={`${base}-tab-${current}`} tabIndex={0} className="pt-4">
          {active.content}
        </div>
      ) : null}
    </div>
  );
}

export interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  text?: string;
  action?: ReactNode;
  /** Уровень заголовка: 1 — если пустое состояние занимает всю страницу (404, ошибка). */
  headingLevel?: 1 | 2 | 3;
}

/** У каждого пустого состояния есть следующее действие (DESIGN §1). */
export function EmptyState({ icon, title, text, action, headingLevel = 3 }: EmptyStateProps) {
  const Heading = `h${headingLevel}` as const;
  return (
    <div className="flex flex-col items-center gap-3 rounded-card border border-dashed border-border px-6 py-12 text-center">
      {icon ? <div className="text-muted [&>svg]:size-10">{icon}</div> : null}
      <Heading className="text-lg font-semibold text-text">{title}</Heading>
      {text ? <p className="max-w-md text-base text-muted">{text}</p> : null}
      {action ? <div className="pt-2">{action}</div> : null}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("animate-pulse rounded-control bg-surface-2", className)} />;
}

export interface ProjectCardProps {
  name: string;
  typeLabel: string;
  updatedLabel: string;
  preview?: ReactNode;
  onOpen: () => void;
  onMenu?: () => void;
}

/** Карточка проекта: превью, название, тип, дата изменения, меню. */
export function ProjectCard({ name, typeLabel, updatedLabel, preview, onOpen, onMenu }: ProjectCardProps) {
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-card border border-border bg-surface transition-colors duration-150 hover:border-muted">
      <button type="button" onClick={onOpen} className="flex flex-col text-left">
        <div className="flex aspect-[16/10] items-center justify-center bg-surface-2 text-muted">{preview}</div>
        <div className="flex flex-col gap-0.5 p-3 pr-12">
          <h3 className="truncate text-base font-medium text-text" title={name}>
            {name}
          </h3>
          <p className="truncate text-sm text-muted">
            {typeLabel} · {updatedLabel}
          </p>
        </div>
      </button>
      {onMenu ? (
        <IconButton
          label={`Действия с проектом «${name}»`}
          icon={<MoreHorizontal className="size-5" />}
          size="sm"
          onClick={onMenu}
          className="absolute right-2 bottom-3"
        />
      ) : null}
    </article>
  );
}

export interface PremiumLockProps {
  feature: string;
  description: string;
  /** В Telegram Mini App кнопок покупки нет (SPEC D-12). */
  showAction?: boolean;
  onMore?: () => void;
}

export function PremiumLock({ feature, description, showAction = true, onMore }: PremiumLockProps) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-card border border-border bg-surface-2 p-5">
      <span className="inline-flex items-center gap-1.5 rounded-full bg-accent px-2.5 py-0.5 text-xs font-semibold text-accent-text">
        <Lock aria-hidden className="size-3.5" />
        Премиум
      </span>
      <h3 className="text-md font-semibold text-text">{feature}</h3>
      <p className="text-base text-muted">{description}</p>
      {showAction && onMore ? (
        <Button variant="primary" onClick={onMore}>
          Подробнее о премиуме
        </Button>
      ) : null}
    </div>
  );
}
