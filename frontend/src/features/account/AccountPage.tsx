import { useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { CircleCheck } from "lucide-react";
import { authApi, type Me } from "../../api/auth";
import { Button, Input, Modal, PasswordInput, Select, Tabs, useToast } from "../../ui";
import { FormError, GoogleButton } from "../auth/AuthLayout";
import { applyServerError, nameField, newPasswordField, PASSWORD_MIN } from "../auth/forms";
import { useSession, useSetSession } from "../auth/session";

/** Часовые пояса для напоминаний о мероприятиях (SPEC §16.2). */
export const TIMEZONES = [
  { value: "Asia/Tashkent", label: "Ташкент (UTC+5)" },
  { value: "Asia/Samarkand", label: "Самарканд (UTC+5)" },
  { value: "Asia/Almaty", label: "Алматы (UTC+5)" },
  { value: "Asia/Bishkek", label: "Бишкек (UTC+6)" },
  { value: "Asia/Dushanbe", label: "Душанбе (UTC+5)" },
  { value: "Asia/Ashgabat", label: "Ашхабад (UTC+5)" },
  { value: "Asia/Baku", label: "Баку (UTC+4)" },
  { value: "Asia/Tbilisi", label: "Тбилиси (UTC+4)" },
  { value: "Asia/Yerevan", label: "Ереван (UTC+4)" },
  { value: "Europe/Moscow", label: "Москва (UTC+3)" },
  { value: "Europe/Istanbul", label: "Стамбул (UTC+3)" },
  { value: "Asia/Dubai", label: "Дубай (UTC+4)" },
  { value: "Europe/Berlin", label: "Берлин (UTC+1/+2)" },
  { value: "Europe/London", label: "Лондон (UTC+0/+1)" },
  { value: "UTC", label: "UTC" },
] as const;

type Tab = "profile" | "settings";

export function AccountPage() {
  const { data: me } = useSession();
  const [tab, setTab] = useState<Tab>("profile");
  if (!me) return null;
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-10 md:px-6">
      <title>Кабинет — EventSpace</title>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">Кабинет</h1>
        <p className="text-base text-muted">{me.email}</p>
      </div>
      <Tabs
        label="Разделы кабинета"
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "profile", label: "Профиль", content: <ProfileForm me={me} /> },
          { value: "settings", label: "Настройки", content: <Settings me={me} /> },
        ]}
      />
    </div>
  );
}

const profileSchema = z.object({ name: nameField, timezone: z.string().min(1) });

function ProfileForm({ me }: { me: Me }) {
  const setSession = useSetSession();
  const toast = useToast();
  const [formError, setFormError] = useState<string | null>(null);
  const known = TIMEZONES.some((t) => t.value === me.timezone);
  const options = known ? [...TIMEZONES] : [{ value: me.timezone, label: me.timezone }, ...TIMEZONES];
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<z.infer<typeof profileSchema>>({ resolver: zodResolver(profileSchema), defaultValues: { name: me.name, timezone: me.timezone } });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const updated = await authApi.updateProfile(values);
      setSession(updated);
      reset({ name: updated.name, timezone: updated.timezone });
      toast.show({ kind: "success", text: "Профиль сохранён" });
    } catch (e) {
      setFormError(applyServerError(e, setError, ["name", "timezone"]));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex max-w-md flex-col gap-4">
      <FormError message={formError} />
      <Input label="Имя" autoComplete="name" error={errors.name?.message} {...register("name")} />
      <Input label="Email" value={me.email} readOnly disabled hint="Email изменить нельзя" />
      <Select label="Часовой пояс" hint="Для напоминаний о мероприятиях" options={options} error={errors.timezone?.message} {...register("timezone")} />
      <div>
        <Button type="submit" variant="primary" loading={isSubmitting} disabled={!isDirty}>
          Сохранить
        </Button>
      </div>
    </form>
  );
}

function Settings({ me }: { me: Me }) {
  return (
    <div className="flex flex-col gap-10">
      <Section title={me.has_password ? "Смена пароля" : "Пароль"} text={me.has_password ? "После смены пароля вход на других устройствах будет завершён." : "Сейчас вы входите через Google. Можно задать пароль, чтобы входить и по email."}>
        <PasswordForm me={me} />
      </Section>
      <Section title="Вход через Google" text="Позволяет входить без пароля.">
        {me.google_linked ? (
          <p className="flex items-center gap-2 text-base text-success">
            <CircleCheck aria-hidden className="size-5" />
            Google-аккаунт привязан
          </p>
        ) : (
          <div className="max-w-xs">
            <p className="mb-3 text-sm text-muted">Войдите через Google с той же почтой ({me.email}) — аккаунт привяжется автоматически.</p>
            <GoogleButton next="/account" />
          </div>
        )}
      </Section>
      <Section title="Удаление аккаунта" text="Удаляются профиль и все данные аккаунта. Отменить это нельзя." danger>
        <DeleteAccount me={me} />
      </Section>
    </div>
  );
}

function Section({ title, text, danger, children }: { title: string; text: string; danger?: boolean; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className={danger ? "text-md font-semibold text-danger" : "text-md font-semibold"}>{title}</h2>
        <p className="text-base text-muted">{text}</p>
      </div>
      {children}
    </section>
  );
}

function PasswordForm({ me }: { me: Me }) {
  const setSession = useSetSession();
  const toast = useToast();
  const [formError, setFormError] = useState<string | null>(null);
  const schema = z
    .object({
      current_password: me.has_password ? z.string().min(1, "Введите текущий пароль") : z.string().optional(),
      new_password: newPasswordField,
      repeat: z.string(),
    })
    .refine((v) => v.new_password === v.repeat, { path: ["repeat"], message: "Пароли не совпадают" });
  type Values = z.infer<typeof schema>;
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { current_password: "", new_password: "", repeat: "" } });

  const onSubmit = handleSubmit(async (v) => {
    setFormError(null);
    try {
      await authApi.changePassword(me.has_password ? { current_password: v.current_password, new_password: v.new_password } : { new_password: v.new_password });
      setSession({ ...me, has_password: true });
      reset();
      toast.show({ kind: "success", text: me.has_password ? "Пароль изменён" : "Пароль задан" });
    } catch (e) {
      setFormError(applyServerError(e, setError, ["current_password", "new_password"]));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex max-w-md flex-col gap-4">
      <FormError message={formError} />
      {me.has_password ? <PasswordInput label="Текущий пароль" autoComplete="current-password" error={errors.current_password?.message} {...register("current_password")} /> : null}
      <PasswordInput label="Новый пароль" autoComplete="new-password" hint={`Не короче ${PASSWORD_MIN} символов`} error={errors.new_password?.message} {...register("new_password")} />
      <PasswordInput label="Повторите новый пароль" autoComplete="new-password" error={errors.repeat?.message} {...register("repeat")} />
      <div>
        <Button type="submit" loading={isSubmitting}>
          {me.has_password ? "Сменить пароль" : "Задать пароль"}
        </Button>
      </div>
    </form>
  );
}

function DeleteAccount({ me }: { me: Me }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await authApi.deleteAccount(me.has_password ? { password: value } : { confirm_email: value });
      // Полная перезагрузка — как при выходе: в браузере не остаётся данных удалённого аккаунта.
      window.location.assign("/?deleted=1");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось удалить аккаунт.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div>
        <Button variant="danger" onClick={() => setOpen(true)}>
          Удалить аккаунт
        </Button>
      </div>
      <Modal
        open={open}
        onClose={() => {
          if (busy) return;
          setOpen(false);
          setValue("");
          setError(null);
        }}
        title="Удалить аккаунт?"
        size="sm"
        footer={
          <>
            <Button onClick={() => setOpen(false)} disabled={busy}>
              Отмена
            </Button>
            <Button variant="danger" loading={busy} disabled={!value} onClick={confirm}>
              Удалить навсегда
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <p className="text-base text-muted">Аккаунт и все его данные будут удалены без возможности восстановления.</p>
          <FormError message={error} />
          {me.has_password ? (
            <PasswordInput label="Введите пароль для подтверждения" autoComplete="current-password" value={value} onChange={(e) => setValue(e.target.value)} />
          ) : (
            <Input label={`Введите ${me.email} для подтверждения`} autoComplete="off" value={value} onChange={(e) => setValue(e.target.value)} />
          )}
        </div>
      </Modal>
    </>
  );
}
