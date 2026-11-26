import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router";
import { authApi, type Me } from "../../api/auth";
import { Skeleton } from "../../ui";

export const SESSION_KEY = ["session"] as const;

/** Кто вошёл: Me, null (гость) или undefined (ещё загружается). */
export function useSession() {
  return useQuery({ queryKey: SESSION_KEY, queryFn: authApi.session, staleTime: 60_000 });
}

export function useSetSession() {
  const qc = useQueryClient();
  return (me: Me | null) => {
    qc.setQueryData(SESSION_KEY, me);
    if (me === null) qc.removeQueries({ predicate: (q) => q.queryKey[0] !== SESSION_KEY[0] });
  };
}

/**
 * Безопасный внутренний путь для возврата после входа: только «/…», без «//» и обратных слешей
 * (защита от перенаправления на чужой сайт; та же проверка есть на сервере).
 */
export function safeNext(value: string | null | undefined, fallback = "/projects"): string {
  if (value && value.startsWith("/") && !value.startsWith("//") && !value.includes("\\") && value.length <= 300) return value;
  return fallback;
}

function PageSkeleton() {
  return (
    <div className="mx-auto flex max-w-[1200px] flex-col gap-4 px-4 py-10 md:px-6" aria-busy="true" aria-label="Загрузка">
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-4 w-96 max-w-full" />
      <Skeleton className="h-40 w-full" />
    </div>
  );
}

/** Защищённый маршрут: гостя отправляет на вход и возвращает обратно после него. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { data, isPending, isError } = useSession();
  const location = useLocation();
  if (isPending) return <PageSkeleton />;
  if (isError || !data) {
    const next = `${location.pathname}${location.search}`;
    return <Navigate to={`/login?${new URLSearchParams({ next })}`} replace />;
  }
  return <>{children}</>;
}

/** Страницы входа и регистрации не нужны тому, кто уже вошёл. */
export function GuestOnly({ children }: { children: ReactNode }) {
  const { data, isPending } = useSession();
  const location = useLocation();
  if (isPending) return <PageSkeleton />;
  if (data) return <Navigate to={safeNext(new URLSearchParams(location.search).get("next"))} replace />;
  return <>{children}</>;
}
