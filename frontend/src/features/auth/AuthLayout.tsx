import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { authApi, googleStartUrl } from "../../api/auth";
import { cn } from "../../ui";

/** Карточка формы входа и регистрации по центру страницы. */
export function AuthCard({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-6 px-4 py-12 md:py-20">
      <title>{`${title} — EventSpace`}</title>
      <div className="flex flex-col gap-2">
        <h1 className="text-xl font-semibold">{title}</h1>
        {subtitle ? <p className="text-base text-muted">{subtitle}</p> : null}
      </div>
      <div className="flex flex-col gap-5 rounded-card border border-border bg-surface p-6">{children}</div>
      {footer ? <div className="text-center text-base text-muted">{footer}</div> : null}
    </div>
  );
}

/** Кнопка входа через Google. Если ключи не заданы — недоступна с пояснением. */
export function GoogleButton({ next }: { next: string }) {
  const { data } = useQuery({ queryKey: ["auth-providers"], queryFn: authApi.providers, staleTime: Infinity });
  const enabled = data?.google === true;
  const content = (
    <>
      <GoogleMark />
      Войти через Google
    </>
  );
  const base = "inline-flex h-10 w-full items-center justify-center gap-2 rounded-control border border-border bg-surface text-base font-medium text-text";
  return (
    <div className="flex flex-col gap-1.5">
      {enabled ? (
        <a href={googleStartUrl(next)} className={cn(base, "hover:bg-surface-2")}>
          {content}
        </a>
      ) : (
        <button type="button" disabled aria-describedby="google-off" className={cn(base, "cursor-not-allowed opacity-50")}>
          {content}
        </button>
      )}
      {data && !enabled ? (
        <p id="google-off" className="text-center text-sm text-muted">
          Вход через Google пока не настроен
        </p>
      ) : null}
    </div>
  );
}

export function Divider({ children }: { children: string }) {
  return (
    <div className="flex items-center gap-3 text-sm text-muted" role="separator">
      <span className="h-px flex-1 bg-border" />
      {children}
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-control border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
      {message}
    </p>
  );
}

function GoogleMark() {
  return (
    <svg aria-hidden width="18" height="18" viewBox="0 0 48 48">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
