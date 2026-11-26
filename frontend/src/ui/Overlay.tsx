import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { Button, IconButton } from "./Button";
import { cn } from "./cn";

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
}

/**
 * Модальное окно на основе <dialog>: фокус остаётся внутри, Esc закрывает,
 * после закрытия фокус возвращается на элемент, который его открыл.
 */
export function Modal({ open, onClose, title, children, footer, size = "md" }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
      // showModal ставит фокус на первую кнопку (это «Закрыть»). Для формы удобнее первое поле:
      // элемент с data-autofocus, иначе первое поле ввода в теле окна.
      const target =
        dialog.querySelector<HTMLElement>("[data-autofocus]") ??
        dialog.querySelector<HTMLElement>("[data-modal-body] input:not([disabled]), [data-modal-body] select:not([disabled]), [data-modal-body] textarea:not([disabled])");
      target?.focus();
    } else if (!open && dialog.open) {
      if (typeof dialog.close === "function") dialog.close();
      else dialog.removeAttribute("open");
    }
  }, [open]);

  const width = size === "sm" ? "max-w-sm" : size === "lg" ? "max-w-2xl" : "max-w-lg";

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className={cn(
        "m-auto w-[calc(100%-32px)] rounded-modal border border-border bg-surface p-0 text-text shadow-float",
        "backdrop:bg-overlay",
        width,
      )}
    >
      {open ? (
        <div className="flex flex-col">
          <div className="flex items-center justify-between gap-4 border-b border-border px-6 py-4">
            <h2 id={titleId} className="text-lg font-semibold">
              {title}
            </h2>
            <IconButton label="Закрыть" icon={<X className="size-5" />} onClick={onClose} size="sm" />
          </div>
          <div data-modal-body className="px-6 py-5">
            {children}
          </div>
          {footer ? <div className="flex justify-end gap-2 border-t border-border px-6 py-4">{footer}</div> : null}
        </div>
      ) : null}
    </dialog>
  );
}

export interface ConfirmProps {
  open: boolean;
  title: string;
  message: ReactNode;
  /** Опасное действие называется глаголом: «Удалить проект». */
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

export function ConfirmDialog({ open, title, message, confirmLabel, cancelLabel = "Отмена", danger, onConfirm, onCancel }: ConfirmProps) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      open={open}
      onClose={busy ? () => undefined : onCancel}
      title={title}
      size="sm"
      footer={
        <>
          <Button onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </Button>
          <Button
            variant={danger ? "danger" : "primary"}
            loading={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onConfirm();
              } finally {
                setBusy(false);
              }
            }}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="text-base text-muted">{message}</div>
    </Modal>
  );
}

export interface TooltipProps {
  /** Текст подсказки; горячая клавиша показывается справа. */
  text: string;
  shortcut?: string;
  children: ReactNode;
  side?: "top" | "bottom";
}

/** Подсказка при наведении и фокусе с клавиатуры. */
export function Tooltip({ text, shortcut, children, side = "top" }: TooltipProps) {
  const id = useId();
  const [shown, setShown] = useState(false);
  return (
    <span
      className="relative inline-flex"
      onMouseEnter={() => setShown(true)}
      onMouseLeave={() => setShown(false)}
      onFocus={() => setShown(true)}
      onBlur={() => setShown(false)}
      onKeyDown={(e) => {
        if (e.key === "Escape") setShown(false);
      }}
      aria-describedby={shown ? id : undefined}
    >
      {children}
      {shown ? (
        <span
          id={id}
          role="tooltip"
          className={cn(
            "pointer-events-none absolute left-1/2 z-50 -translate-x-1/2 whitespace-nowrap rounded-control",
            "bg-text px-2 py-1 text-xs text-bg shadow-float",
            side === "top" ? "bottom-full mb-2" : "top-full mt-2",
          )}
        >
          {text}
          {shortcut ? <kbd className="ml-2 font-sans opacity-70">{shortcut}</kbd> : null}
        </span>
      ) : null}
    </span>
  );
}
