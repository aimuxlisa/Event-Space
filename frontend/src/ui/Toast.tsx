import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CircleAlert, CircleCheck, Info, X } from "lucide-react";
import { cn } from "./cn";

export type ToastKind = "success" | "error" | "info";
export interface ToastInput {
  kind: ToastKind;
  text: string;
}
interface ToastItem extends ToastInput {
  id: number;
}

interface ToastApi {
  show: (t: ToastInput) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

/** Успех и информация исчезают через 4 с; ошибка остаётся до закрытия (DESIGN §4). */
export const TOAST_AUTO_HIDE_MS = 4000;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => setItems((all) => all.filter((t) => t.id !== id)), []);
  const show = useCallback((t: ToastInput) => {
    const id = nextId.current++;
    setItems((all) => [...all.slice(-4), { ...t, id }]);
  }, []);
  const api = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed top-4 right-4 z-[100] flex w-[min(380px,calc(100vw-32px))] flex-col gap-2">
        {items.map((t) => (
          <ToastView key={t.id} item={t} onClose={() => dismiss(t.id)} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastView({ item, onClose }: { item: ToastItem; onClose: () => void }) {
  useEffect(() => {
    if (item.kind === "error") return;
    const timer = window.setTimeout(onClose, TOAST_AUTO_HIDE_MS);
    return () => window.clearTimeout(timer);
  }, [item.kind, onClose]);

  const Icon = item.kind === "success" ? CircleCheck : item.kind === "error" ? CircleAlert : Info;
  const color = item.kind === "success" ? "text-success" : item.kind === "error" ? "text-danger" : "text-accent";
  return (
    <div
      role={item.kind === "error" ? "alert" : "status"}
      className="pointer-events-auto flex items-start gap-3 rounded-card border border-border bg-surface p-3 text-base text-text shadow-float"
    >
      <Icon aria-hidden className={cn("mt-0.5 size-5 shrink-0", color)} />
      <p className="flex-1">{item.text}</p>
      <button type="button" onClick={onClose} aria-label="Закрыть уведомление" className="rounded-control p-0.5 text-muted hover:text-text">
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast используется вне ToastProvider");
  return ctx;
}
