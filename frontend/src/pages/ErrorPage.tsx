import { isRouteErrorResponse, useRouteError } from "react-router";
import { TriangleAlert } from "lucide-react";
import { Button, EmptyState } from "../ui";
import { NotFoundPage } from "./NotFoundPage";

/**
 * Страница ошибки интерфейса. Показывает понятный текст; подробности —
 * только в консоли разработчика, без технических деталей для пользователя.
 */
export function RouteErrorPage() {
  const error = useRouteError();
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFoundPage />;
  if (import.meta.env.DEV) console.error(error);

  return (
    <div data-theme="light" className="flex min-h-dvh items-center justify-center bg-bg px-4 text-text">
      <div className="w-full max-w-xl">
        <EmptyState
          headingLevel={1}
          icon={<TriangleAlert />}
          title="Что-то пошло не так"
          text="Страница не смогла загрузиться. Обновите её; если ошибка повторится, вернитесь на главную."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="primary" onClick={() => window.location.reload()}>
                Обновить страницу
              </Button>
              <Button onClick={() => window.location.assign("/")}>На главную</Button>
            </div>
          }
        />
      </div>
    </div>
  );
}
