import { useState, type ReactNode } from "react";
import { FolderOpen, Plus, Sun, Trash2 } from "lucide-react";
import {
  Button,
  ChoiceCard,
  ConfirmDialog,
  EmptyState,
  IconButton,
  Input,
  Modal,
  NumberInput,
  PremiumLock,
  ProjectCard,
  Segmented,
  Select,
  Skeleton,
  Slider,
  Switch,
  Tabs,
  ThemeScope,
  Tooltip,
  useToast,
  type ThemeName,
} from "../ui";

/** Витрина дизайн-системы (TASKS 2.4). Только в режиме разработки. */
export default function DevUiPage() {
  return (
    <div className="mx-auto flex max-w-[1200px] flex-col gap-8 px-4 py-10 md:px-6">
      <title>Витрина компонентов — EventSpace</title>
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold">Витрина компонентов</h1>
        <p className="text-muted">Страница доступна только при разработке. Слева светлая тема сайта, справа тёмная тема редактора.</p>
      </header>
      <div className="grid gap-6 lg:grid-cols-2">
        <Showcase theme="light" />
        <Showcase theme="dark" />
      </div>
    </div>
  );
}

function Showcase({ theme }: { theme: ThemeName }) {
  const toast = useToast();
  const [size, setSize] = useState<number | null>(15);
  const [place, setPlace] = useState("yard");
  const [view, setView] = useState<"2d" | "3d" | "walk">("3d");
  const [shadows, setShadows] = useState(true);
  const [hour, setHour] = useState(19);
  const [tab, setTab] = useState<"profile" | "plan">("profile");
  const [modal, setModal] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const label = theme === "light" ? "светлая" : "тёмная";

  return (
    <ThemeScope theme={theme} className="flex flex-col gap-6 rounded-card border border-border p-5">
      <h2 className="text-lg font-semibold">Тема: {label}</h2>

      <Block title="Кнопки">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" icon={<Plus className="size-4" />}>
            Создать
          </Button>
          <Button>Отмена</Button>
          <Button variant="ghost">Подробнее</Button>
          <Button variant="danger" icon={<Trash2 className="size-4" />}>
            Удалить
          </Button>
          <Button variant="primary" loading>
            Сохранение
          </Button>
          <Button disabled>Недоступно</Button>
          <Tooltip text="Открыть проект" shortcut="Ctrl+O">
            <IconButton label="Открыть проект" icon={<FolderOpen className="size-5" />} />
          </Tooltip>
        </div>
      </Block>

      <Block title="Поля">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Название проекта" placeholder="Свадьба в саду" />
          <NumberInput label="Длина" unit="м" value={size} onChange={setSize} min={1} max={100} decimals={2} hint="От 1 до 100 м" />
          <Select
            label="Тип места"
            value={place}
            onChange={(e) => setPlace(e.target.value)}
            options={[
              { value: "yard", label: "Двор" },
              { value: "hall", label: "Банкетный зал" },
              { value: "room", label: "Комната" },
            ]}
          />
          <Input label="Email" type="email" error="Введите email в формате name@example.com" defaultValue="name@" />
        </div>
      </Block>

      <Block title="Выбор">
        <Segmented
          label="Режим просмотра"
          value={view}
          onChange={setView}
          options={[
            { value: "2d", label: "2D" },
            { value: "3d", label: "3D" },
            { value: "walk", label: "Прогулка" },
          ]}
        />
        <Switch label="Тени" description="Отключите на слабом компьютере" checked={shadows} onChange={setShadows} />
        <Slider label="Время суток" value={hour} onChange={setHour} min={0} max={24} step={0.5} format={(v) => `${String(Math.floor(v)).padStart(2, "0")}:${v % 1 ? "30" : "00"}`} />
        <div className="grid grid-cols-2 gap-3">
          <ChoiceCard title="Двор" description="Открытое место" image={<Sun className="size-8 text-muted" />} selected={place === "yard"} onSelect={() => setPlace("yard")} />
          <ChoiceCard title="Банкетный зал" description="Помещение" selected={place === "hall"} onSelect={() => setPlace("hall")} />
        </div>
      </Block>

      <Block title="Вкладки">
        <Tabs
          label="Разделы кабинета"
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "profile", label: "Профиль", content: <p className="text-muted">Имя, email, часовой пояс.</p> },
            { value: "plan", label: "Подписка", content: <p className="text-muted">Бесплатный тариф.</p> },
          ]}
        />
      </Block>

      <Block title="Окна и уведомления">
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setModal(true)}>Открыть окно</Button>
          <Button onClick={() => setConfirm(true)}>Подтверждение</Button>
          <Button onClick={() => toast.show({ kind: "success", text: "Проект сохранён" })}>Успех</Button>
          <Button onClick={() => toast.show({ kind: "error", text: "Не удалось сохранить. Проверьте интернет — изменения пока в браузере." })}>
            Ошибка
          </Button>
        </div>
        <Modal open={modal} onClose={() => setModal(false)} title="Новый проект" footer={<Button variant="primary" onClick={() => setModal(false)}>Готово</Button>}>
          <Input label="Название" />
        </Modal>
        <ConfirmDialog
          open={confirm}
          title="Удалить проект?"
          message="Проект попадёт в корзину и будет удалён через 30 дней."
          confirmLabel="Удалить проект"
          danger
          onConfirm={() => setConfirm(false)}
          onCancel={() => setConfirm(false)}
        />
      </Block>

      <Block title="Карточки и состояния">
        <div className="grid grid-cols-2 gap-3">
          <ProjectCard name="Гендер-пати во дворе у бабушки с очень длинным названием" typeLabel="Двор" updatedLabel="26 ноября 2026" onOpen={() => undefined} onMenu={() => undefined} />
          <div className="flex flex-col gap-2 rounded-card border border-border p-3">
            <Skeleton className="aspect-[16/10] w-full" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        </div>
        <EmptyState icon={<FolderOpen />} title="Здесь появятся ваши пространства" text="Создайте первое — это займёт пару минут." action={<Button variant="primary">Создать пространство</Button>} />
        <PremiumLock feature="Дизайн по фотографии" description="Загрузите фото помещения и расставьте декор прямо на нём." onMore={() => undefined} />
      </Block>
    </ThemeScope>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-sm font-semibold tracking-wide text-muted uppercase">{title}</h3>
      {children}
    </section>
  );
}
