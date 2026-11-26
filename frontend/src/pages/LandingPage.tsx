import type { ReactNode } from "react";
import { useSearchParams } from "react-router";
import { Box, Footprints, Ruler } from "lucide-react";

/**
 * Временная главная страница каркаса (TASKS 2.7). Полный лендинг с 3D-сценой
 * и тарифами делается в задаче 11.6 — здесь нет выдуманных цифр и отзывов.
 */
export function LandingPage() {
  const [params] = useSearchParams();
  return (
    <div className="mx-auto flex max-w-[1200px] flex-col gap-16 px-4 py-16 md:px-6 md:py-24">
      {params.get("deleted") === "1" ? (
        <p role="status" className="rounded-card border border-border bg-surface px-4 py-3 text-base">
          Аккаунт удалён. Спасибо, что пользовались EventSpace.
        </p>
      ) : null}
      <section className="flex max-w-3xl flex-col gap-6">
        <h1 className="text-2xl leading-tight font-semibold tracking-tight md:text-3xl">
          Увидьте оформление до того, как потратите на него деньги
        </h1>
        <p className="text-md text-muted md:text-lg">
          Введите размеры двора, зала или комнаты, расставьте столы, цветы и свет — и пройдитесь по готовому пространству от первого лица.
        </p>
        <p className="text-sm text-muted">Редактор пространств появится на следующих этапах разработки.</p>
      </section>

      <section id="how" aria-labelledby="how-title" className="flex flex-col gap-6">
        <h2 id="how-title" className="text-xl font-semibold">
          Три шага
        </h2>
        <ol className="grid gap-4 md:grid-cols-3">
          <Step icon={<Ruler />} n={1} title="Введите параметры" text="Тип места, размеры, покрытие, окна и двери. Есть готовые варианты." />
          <Step icon={<Box />} n={2} title="Украсьте" text="Мебель, декор, цветы, текстиль и освещение из каталога." />
          <Step icon={<Footprints />} n={3} title="Пройдитесь" text="Осмотрите со всех сторон, днём и вечером, или прогуляйтесь внутри." />
        </ol>
      </section>
    </div>
  );
}

function Step({ icon, n, title, text }: { icon: ReactNode; n: number; title: string; text: string }) {
  return (
    <li className="flex flex-col gap-3 rounded-card border border-border bg-surface p-5">
      <div className="flex items-center gap-3">
        <span className="flex size-10 items-center justify-center rounded-control bg-surface-2 text-accent [&>svg]:size-5" aria-hidden>
          {icon}
        </span>
        <span className="text-sm text-muted">Шаг {n}</span>
      </div>
      <h3 className="text-md font-semibold">{title}</h3>
      <p className="text-base text-muted">{text}</p>
    </li>
  );
}
