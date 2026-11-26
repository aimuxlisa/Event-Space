import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { projectsApi } from "../../api/projects";
import { ApiError } from "../../api/client";
import { useSession } from "../auth/session";
import { defaultDraft, finalCheck, type Draft } from "./draft";
import { Wizard } from "./Wizard";

/** Черновик опроса хранится в браузере до создания проекта (SPEC §5.1). */
const draftKey = (userId: string) => `es:onboarding:${userId}`;

export function loadDraft(userId: string): Draft {
  try {
    const raw = window.localStorage.getItem(draftKey(userId));
    if (raw) return { ...defaultDraft(), ...(JSON.parse(raw) as Partial<Draft>) };
  } catch {
    // Повреждённый или недоступный черновик — начинаем заново.
  }
  return defaultDraft();
}

function saveDraft(userId: string, d: Draft) {
  try {
    window.localStorage.setItem(draftKey(userId), JSON.stringify(d));
  } catch {
    // Хранилище браузера недоступно — опрос работает и без черновика.
  }
}

function clearDraft(userId: string) {
  try {
    window.localStorage.removeItem(draftKey(userId));
  } catch {
    // нечего удалять
  }
}

export function OnboardingPage() {
  const { data: me } = useSession();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [draft, setDraft] = useState<Draft | null>(null);

  useEffect(() => {
    if (me) setDraft(loadDraft(me.id));
  }, [me]);

  if (!me || !draft) return null;

  const change = (d: Draft) => {
    setDraft(d);
    saveDraft(me.id, d);
  };

  async function finish(d: Draft): Promise<string | null> {
    const r = finalCheck(d);
    if (!r.ok) return r.message;
    try {
      const p = await projectsApi.create({ name: d.name.trim(), scene: r.scene, eventType: d.eventType, eventDate: d.eventDate });
      clearDraft(me!.id);
      qc.invalidateQueries({ queryKey: ["projects"] });
      qc.invalidateQueries({ queryKey: ["session"] });
      navigate(`/editor/${p.id}`, { replace: true });
      return null;
    } catch (e) {
      return e instanceof ApiError ? e.message : "Не удалось создать проект. Попробуйте ещё раз.";
    }
  }

  return (
    <>
      <title>Новое пространство — EventSpace</title>
      <Wizard mode="create" draft={draft} onChange={change} onFinish={finish} onCancel={() => navigate("/projects")} />
    </>
  );
}
