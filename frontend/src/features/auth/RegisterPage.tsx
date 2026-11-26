import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useNavigate, useSearchParams } from "react-router";
import { authApi } from "../../api/auth";
import { ApiError } from "../../api/client";
import { Button, Input, PasswordInput } from "../../ui";
import { AuthCard, Divider, FormError, GoogleButton } from "./AuthLayout";
import { applyServerError, emailField, nameField, newPasswordField, PASSWORD_MIN } from "./forms";
import { safeNext, useSetSession } from "./session";

const schema = z.object({ name: nameField, email: emailField, password: newPasswordField });
type Values = z.infer<typeof schema>;

export function RegisterPage() {
  const [params] = useSearchParams();
  const next = safeNext(params.get("next"));
  const navigate = useNavigate();
  const setSession = useSetSession();
  const [formError, setFormError] = useState<string | null>(null);
  const [emailTaken, setEmailTaken] = useState(false);
  const {
    register,
    handleSubmit,
    setError,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { name: "", email: "", password: "" } });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    setEmailTaken(false);
    try {
      const me = await authApi.register(values);
      setSession(me);
      navigate(next, { replace: true });
    } catch (e) {
      setEmailTaken(e instanceof ApiError && e.code === "email_taken");
      setFormError(applyServerError(e, setError, ["name", "email", "password"]));
    }
  });

  return (
    <AuthCard
      title="Регистрация"
      subtitle="Аккаунт нужен, чтобы сохранять пространства и возвращаться к ним."
      footer={
        <>
          Уже есть аккаунт?{" "}
          <Link to="/login" className="font-medium text-accent hover:underline">
            Войти
          </Link>
        </>
      }
    >
      <GoogleButton next={next} />
      <Divider>или по email</Divider>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <FormError message={formError} />
        {emailTaken ? (
          <p className="-mt-2 text-sm">
            <Link to={`/login?${new URLSearchParams({ email: getValues("email") })}`} className="text-accent hover:underline">
              Войти с этим email
            </Link>{" "}
            или{" "}
            <Link to="/reset" className="text-accent hover:underline">
              восстановить пароль
            </Link>
          </p>
        ) : null}
        <Input label="Имя" autoComplete="name" error={errors.name?.message} {...register("name")} />
        <Input label="Email" type="email" autoComplete="email" error={errors.email?.message} {...register("email")} />
        <PasswordInput
          label="Пароль"
          autoComplete="new-password"
          hint={`Не короче ${PASSWORD_MIN} символов`}
          error={errors.password?.message}
          {...register("password")}
        />
        <Button type="submit" variant="primary" loading={isSubmitting}>
          Создать аккаунт
        </Button>
      </form>
    </AuthCard>
  );
}
