import { z } from "zod";
import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import { ApiError } from "../../api/client";

/** Те же пределы, что на сервере (SPEC §19): пароль 8–128, имя до 80. */
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

export const emailField = z
  .string()
  .trim()
  .min(1, "Введите email")
  .max(254, "Слишком длинный email")
  .pipe(z.email("Введите email в формате name@example.com"));

export const newPasswordField = z
  .string()
  .min(PASSWORD_MIN, `Не короче ${PASSWORD_MIN} символов`)
  .max(PASSWORD_MAX, `Не длиннее ${PASSWORD_MAX} символов`);

export const nameField = z.string().trim().min(1, "Введите имя").max(80, "Не длиннее 80 символов");

/** Переносит ошибки полей из ответа сервера в форму; возвращает общий текст ошибки. */
export function applyServerError<T extends FieldValues>(error: unknown, setError: UseFormSetError<T>, fields: ReadonlyArray<Path<T>>): string {
  if (!(error instanceof ApiError)) return "Не удалось выполнить действие. Попробуйте ещё раз.";
  for (const [name, msg] of Object.entries(error.fields)) {
    if ((fields as readonly string[]).includes(name)) setError(name as Path<T>, { type: "server", message: msg });
  }
  return error.message;
}

/** Ошибки входа через Google приходят в адресе /login?error=… */
export const GOOGLE_ERRORS: Record<string, string> = {
  google_not_configured: "Вход через Google ещё не настроен на этом сайте.",
  google_cancelled: "Вход через Google отменён.",
  google_state: "Сеанс входа через Google устарел. Попробуйте ещё раз.",
  google_failed: "Google не подтвердил вход. Попробуйте ещё раз.",
  google_unavailable: "Google сейчас недоступен. Попробуйте позже.",
  google_email_unverified: "Почта в аккаунте Google не подтверждена. Подтвердите её в Google или войдите по паролю.",
  google_already_linked: "К аккаунту с этим email уже привязан другой Google-аккаунт.",
  account_unavailable: "Аккаунт недоступен.",
};
