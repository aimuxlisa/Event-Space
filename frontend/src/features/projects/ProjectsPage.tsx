import { useQuery } from "@tanstack/react-query";
import { Navigate, useNavigate } from "react-router";
import { FolderOpen, LayoutGrid, Plus } from "lucide-react";
import { projectsApi } from "../../api/projects";
import { Button, EmptyState, ProjectCard, Skeleton } from "../../ui";
import { useSession } from "../auth/session";
import { EVENT_LABEL, SPACE_TYPE_LABEL } from "../onboarding/options";

export function formatDateRu(iso: string): string {
  return new Date(iso).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" });
}

/**
 * Мои проекты (DESIGN §6.3). Полная версия — с превью, корзиной и меню — задача 11.3.
 * Новый пользователь без проектов сразу попадает в опрос (PRD FR-06).
 */
export function ProjectsPage() {
  const { data: me } = useSession();
  const navigate = useNavigate();
  const { data, isPending, isError, refetch } = useQuery({ queryKey: ["projects"], queryFn: () => projectsApi.list() });

  if (me && !me.onboarding_done && data && data.length === 0) return <Navigate to="/onboarding" replace />;

  return (
    <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-4 py-10 md:px-6">
      <title>Мои проекты — EventSpace</title>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Мои проекты</h1>
        <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => navigate("/onboarding")}>
          Новое пространство
        </Button>
      </div>

      {isPending ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="aspect-[16/12]" />
          ))}
        </div>
      ) : isError ? (
        <EmptyState title="Не удалось загрузить проекты" text="Проверьте интернет и попробуйте ещё раз." action={<Button onClick={() => refetch()}>Повторить</Button>} />
      ) : data.length === 0 ? (
        <EmptyState
          icon={<FolderOpen />}
          title="Здесь появятся ваши пространства"
          text="Создайте первое — это займёт пару минут."
          action={
            <Button variant="primary" onClick={() => navigate("/onboarding")}>
              Создать пространство
            </Button>
          }
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.map((p) => (
            <li key={p.id}>
              <ProjectCard
                name={p.name}
                typeLabel={[SPACE_TYPE_LABEL(p.spaceType), EVENT_LABEL(p.eventType)].filter(Boolean).join(" · ")}
                updatedLabel={`изменён ${formatDateRu(p.updatedAt)}`}
                preview={<LayoutGrid aria-hidden className="size-10" />}
                onOpen={() => navigate(`/editor/${p.id}`)}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
