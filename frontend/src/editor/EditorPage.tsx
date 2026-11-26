/** Редактор (DESIGN §6.4): тёмная тема, каталог слева, план и 3D в центре, свойства справа. */
import { lazy, Suspense, useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router";
import { Redo2, Undo2 } from "lucide-react";
import { ApiError } from "../api/client";
import { projectsApi, type Project } from "../api/projects";
import { CATALOG_INDEX } from "../catalog/geometry";
import { Button, cn, EmptyState, IconButton, Segmented, Skeleton, Slider, ThemeScope } from "../ui";
import { redoLabel, undoLabel } from "./commands/history";
import { CatalogPanel } from "./panels/CatalogPanel";
import { SidePanel } from "./panels/SidePanel";
import { PlanEditor } from "./plan2d/PlanEditor";
import { formatHour, TIME_PRESETS } from "./scene3d/lighting";
import { useEditorStore, type ViewMode } from "./store/editorStore";
import { selectDoc, useProjectStore } from "./store/projectStore";
import { useAutosave, type SaveStatus } from "./useAutosave";

const Scene3D = lazy(() => import("./scene3d/Scene3D"));

export default function EditorPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["project", id], queryFn: () => projectsApi.get(id), retry: false, staleTime: Infinity, gcTime: 0, refetchOnMount: "always" });
  const [loaded, setLoaded] = useState<Project | null>(null);

  useEffect(() => {
    if (!q.data || q.isFetching || loaded?.id === q.data.id) return;
    useProjectStore.getState().load(q.data.id, q.data.scene, q.data.revision, CATALOG_INDEX);
    useEditorStore.setState({ selectedId: null, drag: null, message: null });
    setLoaded(q.data);
  }, [q.data, q.isFetching, loaded]);

  useEffect(() => () => void qc.invalidateQueries({ queryKey: ["projects"] }), [qc]);

  if (q.error) {
    const notFound = q.error instanceof ApiError && q.error.status === 404;
    return (
      <ThemeScope theme="dark" className="flex min-h-dvh items-center justify-center px-4">
        <EmptyState
          headingLevel={1}
          title={notFound ? "Проект не найден" : "Не удалось открыть проект"}
          text={notFound ? "Возможно, он удалён или принадлежит другому аккаунту." : "Проверьте интернет и попробуйте ещё раз."}
          action={<Button onClick={() => navigate("/projects")}>К моим проектам</Button>}
        />
      </ThemeScope>
    );
  }
  if (!loaded || loaded.id !== id) {
    return (
      <ThemeScope theme="dark" className="flex h-dvh flex-col gap-3 p-4">
        <Skeleton className="h-12" />
        <Skeleton className="flex-1" />
      </ThemeScope>
    );
  }
  return <Editor key={loaded.id} project={loaded} />;
}

const STATUS_TEXT: Record<SaveStatus, string> = {
  saved: "Сохранено",
  pending: "Есть изменения",
  saving: "Сохранение…",
  offline: "Нет связи — повторим",
  error: "Не удалось сохранить",
  conflict: "Конфликт: проект изменён в другом месте",
};

function useEditorInput() {
  useEffect(() => {
    const move = (e: PointerEvent) => useEditorStore.getState().pointerMove([e.clientX, e.clientY], e.altKey);
    const up = (e: PointerEvent) => useEditorStore.getState().pointerUp([e.clientX, e.clientY]);
    const cancel = () => useEditorStore.getState().cancelDrag();
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [contenteditable], dialog")) return;
      const s = useEditorStore.getState();
      const p = useProjectStore.getState();
      const ctrl = e.ctrlKey || e.metaKey;
      const step = e.shiftKey ? 10 : 1;
      // По физическому коду клавиши — работает и в русской раскладке.
      if (ctrl && e.code === "KeyZ" && !e.shiftKey) p.undo();
      else if (ctrl && (e.code === "KeyY" || (e.code === "KeyZ" && e.shiftKey))) p.redo();
      else if (ctrl && e.code === "KeyD") s.duplicateSelected();
      else if (ctrl) return;
      else if (e.code === "KeyR") s.rotateSelected(e.shiftKey ? -15 : 15);
      else if (e.key === "Delete") s.deleteSelected();
      else if (e.key === "Escape") s.drag ? s.cancelDrag() : s.select(null);
      else if (e.key === "ArrowLeft") s.nudgeSelected(-step, 0);
      else if (e.key === "ArrowRight") s.nudgeSelected(step, 0);
      else if (e.key === "ArrowUp") s.nudgeSelected(0, -step);
      else if (e.key === "ArrowDown") s.nudgeSelected(0, step);
      else return;
      e.preventDefault();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("blur", cancel);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("blur", cancel);
      window.removeEventListener("keydown", key);
    };
  }, []);
}

function Editor({ project }: { project: Project }) {
  const history = useProjectStore((s) => s.history)!;
  const doc = useProjectStore(selectDoc)!;
  const view = useEditorStore((s) => s.view);
  const message = useEditorStore((s) => s.message);
  const { status } = useAutosave(project.id, project.scene);
  useEditorInput();
  const hour = doc.environment.timeOfDay;
  const setEnv = useProjectStore.getState().setEnvironment;
  const un = undoLabel(history);
  const re = redoLabel(history);

  return (
    <ThemeScope theme="dark" className="flex h-dvh flex-col overflow-hidden">
      <title>{`${project.name} — EventSpace`}</title>
      <header className="flex flex-wrap items-center gap-3 border-b border-border bg-surface px-3 py-2">
        <Link to="/projects" className="text-sm whitespace-nowrap text-accent hover:underline">
          ← Мои проекты
        </Link>
        <h1 className="min-w-0 flex-1 truncate text-md font-semibold" title={project.name}>
          {project.name}
        </h1>
        <IconButton size="sm" label={un ? `Отменить: ${un}` : "Отменить"} icon={<Undo2 className="size-4" />} disabled={!un} onClick={() => useProjectStore.getState().undo()} />
        <IconButton size="sm" label={re ? `Повторить: ${re}` : "Повторить"} icon={<Redo2 className="size-4" />} disabled={!re} onClick={() => useProjectStore.getState().redo()} />
        <Segmented<ViewMode>
          label="Вид"
          size="sm"
          value={view}
          onChange={(v) => useEditorStore.getState().setView(v)}
          options={[
            { value: "split", label: "План + 3D" },
            { value: "2d", label: "2D" },
            { value: "3d", label: "3D" },
          ]}
        />
        <span role="status" data-testid="save-status" className={cn("text-sm whitespace-nowrap", status === "conflict" || status === "error" ? "text-danger" : status === "saved" ? "text-success" : "text-muted")}>
          {STATUS_TEXT[status]}
        </span>
        {status === "conflict" ? (
          <Button size="sm" onClick={() => window.location.reload()}>
            Загрузить свежую версию
          </Button>
        ) : null}
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-[240px_minmax(0,1fr)_260px] max-[1023px]:grid-cols-1 min-[1500px]:grid-cols-[280px_minmax(0,1fr)_300px]">
        <div className="flex min-h-0 flex-col *:min-h-0 *:flex-1 max-[1023px]:hidden">
          <CatalogPanel />
        </div>
        <main className="relative flex min-h-0 min-w-0">
          {view !== "2d" ? (
            <div className="min-w-0 flex-1" aria-label="3D-вид" role="region">
              <Suspense fallback={<p className="p-6 text-muted">Загрузка 3D…</p>}>
                <Scene3D />
              </Suspense>
            </div>
          ) : null}
          {view !== "3d" ? (
            <div
              aria-label="План"
              role="region"
              data-theme="light"
              className={cn("bg-bg", view === "2d" ? "flex-1" : "absolute right-3 bottom-3 h-[42%] w-[36%] min-w-64 overflow-hidden rounded-card border border-border shadow-float")}
            >
              <PlanEditor className="h-full w-full p-1" />
            </div>
          ) : null}
          {message ? (
            <p role="alert" className="pointer-events-none absolute top-3 left-1/2 max-w-[90%] -translate-x-1/2 rounded-card border border-border bg-surface px-3 py-2 text-sm shadow-float">
              {message}
            </p>
          ) : null}
        </main>
        <div className="flex min-h-0 flex-col *:min-h-0 *:flex-1 max-[1023px]:hidden">
          <SidePanel doc={doc} project={project} />
        </div>
      </div>

      <footer className="flex flex-wrap items-center gap-4 border-t border-border bg-surface px-3 py-2">
        <div className="w-64">
          <Slider label="Время суток" value={hour} min={0} max={24} step={0.5} format={formatHour} onChange={(h) => setEnv({ timeOfDay: h, preset: "custom" })} />
        </div>
        <Segmented<string>
          label="Быстрый выбор времени"
          size="sm"
          value={doc.environment.preset}
          onChange={(v) => {
            const p = TIME_PRESETS.find((x) => x.preset === v);
            if (p) setEnv({ timeOfDay: p.hour, preset: p.preset });
          }}
          options={TIME_PRESETS.map((p) => ({ value: p.preset, label: p.label }))}
        />
        <p className="ml-auto text-xs text-muted max-[1023px]:hidden">Мышь: вращать — левая кнопка, двигать — правая, приближать — колесо</p>
        <p className="hidden text-sm text-muted max-[1023px]:block">Редактирование доступно на компьютере.</p>
      </footer>
    </ThemeScope>
  );
}
