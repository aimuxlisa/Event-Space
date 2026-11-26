import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router";
import { Pencil } from "lucide-react";
import { projectsApi } from "../../api/projects";
import { ApiError } from "../../api/client";
import { formatAreaM2, formatLengthM } from "../../editor/domain/units";
import { area, perimeter } from "../../editor/geometry/polygon";
import { outlineVecs } from "../../editor/geometry/space";
import { PlanPreview } from "../../editor/plan2d/PlanPreview";
import { Button, EmptyState, Skeleton } from "../../ui";
import { EVENT_LABEL, SEATINGS, SPACE_TYPE_LABEL } from "../onboarding/options";
import { formatDateRu } from "./ProjectsPage";

/**
 * Страница проекта: план и параметры. На этапах 6–7 здесь появится редактор (2D и 3D).
 */
export function ProjectPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const { data: p, isPending, error } = useQuery({ queryKey: ["project", id], queryFn: () => projectsApi.get(id), retry: false });

  if (isPending) {
    return (
      <div className="mx-auto grid max-w-[1200px] gap-6 px-4 py-10 md:px-6 lg:grid-cols-[1fr_360px]">
        <Skeleton className="aspect-square" />
        <Skeleton className="h-64" />
      </div>
    );
  }
  if (error || !p) {
    const notFound = error instanceof ApiError && error.status === 404;
    return (
      <div className="mx-auto max-w-[1200px] px-4 py-16 md:px-6">
        <EmptyState
          headingLevel={1}
          title={notFound ? "Проект не найден" : "Не удалось открыть проект"}
          text={notFound ? "Возможно, он удалён или принадлежит другому аккаунту." : "Проверьте интернет и попробуйте ещё раз."}
          action={<Button onClick={() => navigate("/projects")}>К моим проектам</Button>}
        />
      </div>
    );
  }

  const s = p.scene.space;
  const poly = outlineVecs(s);
  const seating = SEATINGS.find((x) => x.value === p.scene.event.seating)?.label;
  const facts: Array<[string, string | null]> = [
    ["Место", SPACE_TYPE_LABEL(s.type)],
    ["Событие", EVENT_LABEL(p.eventType)],
    ["Дата", p.eventDate ? formatDateRu(p.eventDate) : null],
    ["Гостей", p.scene.event.guests !== null ? String(p.scene.event.guests) : null],
    ["Формат", p.scene.event.seating !== "none" ? (seating ?? null) : null],
    ["Площадь", formatAreaM2(area(poly))],
    ["Периметр", formatLengthM(perimeter(poly))],
    ["Высота", s.heightCm !== null ? formatLengthM(s.heightCm) : "открытая площадка"],
    ["Проёмов", String(s.openings.length)],
    ["Препятствий", String(s.obstacles.length)],
    ["Объектов", String(p.itemCount)],
  ];

  return (
    <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-4 py-8 md:px-6">
      <title>{`${p.name} — EventSpace`}</title>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/projects" className="text-sm text-accent hover:underline">
            ← Мои проекты
          </Link>
          <h1 className="text-2xl font-semibold">{p.name}</h1>
        </div>
        <Button icon={<Pencil className="size-4" />} onClick={() => navigate(`/editor/${p.id}/space`)}>
          Изменить пространство
        </Button>
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="rounded-card border border-border bg-surface p-4">
          <PlanPreview space={s} className="aspect-[4/3] w-full" />
        </div>
        <aside className="flex flex-col gap-4">
          <dl className="grid grid-cols-2 gap-2 text-sm">
            {facts
              .filter((f): f is [string, string] => f[1] !== null)
              .map(([k, v]) => (
                <div key={k} className="rounded-control bg-surface-2 px-3 py-2">
                  <dt className="text-xs text-muted">{k}</dt>
                  <dd className="tabular font-medium">{v}</dd>
                </div>
              ))}
          </dl>
          <p className="rounded-card border border-dashed border-border p-4 text-sm text-muted">
            Здесь появится редактор: расстановка мебели и декора на плане и в 3D (этапы 6–9 плана разработки).
          </p>
        </aside>
      </div>
    </div>
  );
}
