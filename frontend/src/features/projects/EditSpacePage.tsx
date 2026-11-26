import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useParams } from "react-router";
import { projectsApi } from "../../api/projects";
import { ApiError } from "../../api/client";
import { CATALOG_INDEX } from "../../catalog/geometry";
import { sceneCheck, setSpace } from "../../editor/commands/commands";
import { propose } from "../../editor/commands/history";
import { Button, EmptyState } from "../../ui";
import { buildSpace, draftFromSpace, type Draft } from "../onboarding/draft";
import { Wizard } from "../onboarding/Wizard";

/**
 * Изменение пространства существующего проекта (TASKS 5.7, AC-10): конфликты с расставленными
 * объектами показываются до сохранения, изменение применяется целиком или не применяется.
 */
export function EditSpacePage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: p, error } = useQuery({ queryKey: ["project", id], queryFn: () => projectsApi.get(id), retry: false });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [conflict, setConflict] = useState<string | null>(null);

  useEffect(() => {
    if (p && !draft) setDraft(draftFromSpace(p.scene.space));
  }, [p, draft]);

  if (error) {
    return (
      <div className="mx-auto max-w-[1200px] px-4 py-16 md:px-6">
        <EmptyState headingLevel={1} title="Проект не найден" action={<Button onClick={() => navigate("/projects")}>К моим проектам</Button>} />
      </div>
    );
  }
  if (!p || !draft) return null;

  async function finish(d: Draft): Promise<string | null> {
    setConflict(null);
    const r = propose(p!.scene, setSpace(buildSpace(d)), sceneCheck(CATALOG_INDEX));
    if (!r.ok) {
      const msg = `Изменение не применено: ${r.message}. Уберите или передвиньте объекты либо измените размеры.`;
      setConflict(msg);
      return null;
    }
    try {
      await projectsApi.saveScene(p!.id, p!.revision, r.doc);
      await qc.invalidateQueries({ queryKey: ["project", id] });
      qc.invalidateQueries({ queryKey: ["projects"] });
      navigate(`/editor/${p!.id}`, { replace: true });
      return null;
    } catch (e) {
      if (e instanceof ApiError && e.code === "revision_conflict") return "Проект уже изменён в другой вкладке. Обновите страницу и повторите.";
      return e instanceof ApiError ? e.message : "Не удалось сохранить. Попробуйте ещё раз.";
    }
  }

  return (
    <>
      <title>{`Изменить пространство — ${p.name}`}</title>
      <Wizard
        mode="edit"
        draft={draft}
        onChange={(d) => {
          setDraft(d);
          setConflict(null);
        }}
        onFinish={finish}
        onCancel={() => navigate(`/editor/${p.id}`)}
        externalError={conflict}
      />
    </>
  );
}
