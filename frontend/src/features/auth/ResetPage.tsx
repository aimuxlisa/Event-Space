import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useNavigate, useSearchParams } from "react-router";
import { MailCheck } from "lucide-react";
import { authApi } from "../../api/auth";
import { Button, Input, PasswordInput } from "../../ui";
import { AuthCard, FormError } from "./AuthLayout";
import { applyServerError, emailField, newPasswordField, PASSWORD_MIN } from "./forms";
import { useSetSession } from "./session";

/** /reset — запрос письма; /reset?token=… — новый пароль по ссылке из письма. */
export function ResetPage() {
  const [params] = useSearchParams();
  const token = params.get("token");
  return token ? <NewPasswordForm token={token} /> : <ForgotForm />;
}

const forgotSchema = z.object({ email: emailField });

function ForgotForm() {
  const [sent, setSent] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof forgotSchema>>({ resolver: zodResolver(forgotSchema), defaultValues: { email: "" } });

  const onSubmit = handleSubmit(async ({ email }) => {
    setFormError(null);
    try {
      const res = await authApi.forgot(email);
      setSent(res.message);
    } catch (e) {
      setFormError(applyServerError(e, setError, ["email"]));
    }
  });

  if (sent) {
    return (
      <AuthCard title="Проверьте почту">
        <div className="flex flex-col items-center gap-3 text-center">
          <MailCheck aria-hidden className="size-10 text-accent" />
          <p role="status" className="text-base">
            {sent}
          </p>
          <p className="text-sm text-muted">Ссылка действует 30 минут. Если письма нет, проверьте папку «Спам».</p>
          <Link to="/login" className="text-base font-medium text-accent hover:underline">
            Вернуться ко входу
          </Link>
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Восстановление пароля"
      subtitle="Укажите email аккаунта — пришлём ссылку для нового пароля."
      footer={
        <Link to="/login" className="font-medium text-accent hover:underline">
          Вспомнили пароль? Войти
        </Link>
      }
    >
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <FormError message={formError} />
        <Input label="Email" type="email" autoComplete="email" error={errors.email?.message} {...register("email")} />
        <Button type="submit" variant="primary" loading={isSubmitting}>
          Отправить ссылку
        </Button>
      </form>
    </AuthCard>
  );
}

const newSchema = z
  .object({ password: newPasswordField, repeat: z.string() })
  .refine((v) => v.password === v.repeat, { path: ["repeat"], message: "Пароли не совпадают" });

function NewPasswordForm({ token }: { token: string }) {
  const navigate = useNavigate();
  const setSession = useSetSession();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof newSchema>>({ resolver: zodResolver(newSchema), defaultValues: { password: "", repeat: "" } });

  const onSubmit = handleSubmit(async ({ password }) => {
    setFormError(null);
    try {
      await authApi.reset(token, password);
      // Сервер отозвал все сессии этого аккаунта.
      setSession(null);
      navigate("/login?reset=1", { replace: true });
    } catch (e) {
      setFormError(applyServerError(e, setError, ["password"]));
    }
  });

  return (
    <AuthCard title="Новый пароль" subtitle="После смены пароля вход на других устройствах будет завершён.">
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <FormError message={formError} />
        {formError ? (
          <Link to="/reset" className="-mt-2 text-sm text-accent hover:underline">
            Запросить новую ссылку
          </Link>
        ) : null}
        <PasswordInput label="Новый пароль" autoComplete="new-password" hint={`Не короче ${PASSWORD_MIN} символов`} error={errors.password?.message} {...register("password")} />
        <PasswordInput label="Повторите пароль" autoComplete="new-password" error={errors.repeat?.message} {...register("repeat")} />
        <Button type="submit" variant="primary" loading={isSubmitting}>
          Сохранить пароль
        </Button>
      </form>
    </AuthCard>
  );
}
