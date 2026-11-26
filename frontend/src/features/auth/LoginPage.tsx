import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useNavigate, useSearchParams } from "react-router";
import { authApi } from "../../api/auth";
import { Button, Input, PasswordInput } from "../../ui";
import { AuthCard, Divider, FormError, GoogleButton } from "./AuthLayout";
import { applyServerError, emailField, GOOGLE_ERRORS, PASSWORD_MAX } from "./forms";
import { safeNext, useSetSession } from "./session";

const schema = z.object({
  email: emailField,
  password: z.string().min(1, "Введите пароль").max(PASSWORD_MAX, `Не длиннее ${PASSWORD_MAX} символов`),
});
type Values = z.infer<typeof schema>;

export function LoginPage() {
  const [params] = useSearchParams();
  const next = safeNext(params.get("next"));
  const googleError = params.get("error");
  const navigate = useNavigate();
  const setSession = useSetSession();
  const [formError, setFormError] = useState<string | null>(googleError ? (GOOGLE_ERRORS[googleError] ?? "Не удалось войти.") : null);
  const resetDone = params.get("reset") === "1";

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { email: params.get("email") ?? "", password: "" } });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const me = await authApi.login(values);
      setSession(me);
      navigate(next, { replace: true });
    } catch (e) {
      setFormError(applyServerError(e, setError, ["email", "password"]));
    }
  });

  return (
    <AuthCard
      title="Вход"
      subtitle="Продолжите работу над своими пространствами."
      footer={
        <>
          Нет аккаунта?{" "}
          <Link to={`/register${next !== "/projects" ? `?${new URLSearchParams({ next })}` : ""}`} className="font-medium text-accent hover:underline">
            Зарегистрироваться
          </Link>
        </>
      }
    >
      {resetDone ? (
        <p role="status" className="rounded-control border border-success/40 bg-success/10 px-3 py-2 text-sm text-success">
          Пароль изменён. Войдите с новым паролем.
        </p>
      ) : null}
      <GoogleButton next={next} />
      <Divider>или по email</Divider>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <FormError message={formError} />
        <Input label="Email" type="email" autoComplete="email" error={errors.email?.message} {...register("email")} />
        <PasswordInput label="Пароль" autoComplete="current-password" error={errors.password?.message} {...register("password")} />
        <div className="-mt-2 flex justify-end">
          <Link to="/reset" className="text-sm text-accent hover:underline">
            Забыли пароль?
          </Link>
        </div>
        <Button type="submit" variant="primary" loading={isSubmitting}>
          Войти
        </Button>
      </form>
    </AuthCard>
  );
}
