import {
  forwardRef,
  useEffect,
  useId,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
} from "react";
import { ChevronDown, Eye, EyeOff } from "lucide-react";
import { IconButton } from "./Button";
import { cn } from "./cn";
import { checkNumber, formatNumberRu } from "./number";

const control =
  "h-10 w-full rounded-control border bg-surface px-3 text-base text-text placeholder:text-muted " +
  "transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-accent " +
  "disabled:cursor-not-allowed disabled:opacity-50";

interface FieldShellProps {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
  className?: string;
}

/** Подпись сверху, ошибка или подсказка снизу (DESIGN §4). */
export function FieldShell({ id, label, hint, error, children, className }: FieldShellProps) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-medium text-text">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-msg`} role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-msg`} className="text-sm text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "id"> {
  label: string;
  hint?: string;
  error?: string;
  unit?: string;
  /** Элемент справа внутри поля, например кнопка «показать пароль». */
  end?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, hint, error, unit, end, className, ...rest },
  ref,
) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} className={className}>
      <div className="relative">
        <input
          ref={ref}
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? `${id}-msg` : undefined}
          className={cn(control, error ? "border-danger" : "border-border", unit || end ? "pr-11" : null)}
          {...rest}
        />
        {unit ? (
          <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted">
            {unit}
          </span>
        ) : null}
        {end ? <span className="absolute inset-y-0 right-1 flex items-center">{end}</span> : null}
      </div>
    </FieldShell>
  );
});

/** Поле пароля с кнопкой «Показать». */
export const PasswordInput = forwardRef<HTMLInputElement, Omit<InputProps, "type" | "end" | "unit">>(function PasswordInput(props, ref) {
  const [shown, setShown] = useState(false);
  return (
    <Input
      ref={ref}
      type={shown ? "text" : "password"}
      end={
        <IconButton
          size="sm"
          label={shown ? "Скрыть пароль" : "Показать пароль"}
          aria-pressed={shown}
          icon={shown ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          onClick={() => setShown((v) => !v)}
        />
      }
      {...props}
    />
  );
});

export interface NumberInputProps {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  unit?: string;
  min?: number;
  max?: number;
  /** Знаков после запятой; для сантиметров — 0, для метров — 2. */
  decimals?: number;
  hint?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  placeholder?: string;
}

/**
 * Числовое поле: принимает запятую и точку, проверяет пределы при уходе из поля.
 * Некорректный ввод не передаётся наружу: onChange получает только проверенное число или null.
 */
export function NumberInput({
  label,
  value,
  onChange,
  unit,
  min,
  max,
  decimals = 0,
  hint,
  required = true,
  disabled,
  className,
  placeholder,
}: NumberInputProps) {
  const [text, setText] = useState(value === null ? "" : formatNumberRu(value, decimals));
  const [error, setError] = useState<string | undefined>();

  useEffect(() => {
    setText(value === null ? "" : formatNumberRu(value, decimals));
  }, [value, decimals]);

  function commit() {
    const res = checkNumber(text, { min, max, decimals, unit, required });
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setError(undefined);
    const next = Number.isNaN(res.value) ? null : res.value;
    setText(next === null ? "" : formatNumberRu(next, decimals));
    if (next !== value) onChange(next);
  }

  return (
    <Input
      label={label}
      hint={hint}
      error={error}
      unit={unit}
      inputMode="decimal"
      autoComplete="off"
      className={className}
      disabled={disabled}
      placeholder={placeholder}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit();
      }}
    />
  );
}

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, "id"> {
  label: string;
  options: Array<{ value: string; label: string }>;
  hint?: string;
  error?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, options, hint, error, className, ...rest },
  ref,
) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} className={className}>
      <div className="relative">
        <select
          ref={ref}
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? `${id}-msg` : undefined}
          className={cn(control, "appearance-none pr-9", error ? "border-danger" : "border-border")}
          {...rest}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <ChevronDown aria-hidden className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted" />
      </div>
    </FieldShell>
  );
});
