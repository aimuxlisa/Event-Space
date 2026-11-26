/** Автосохранение через 2 секунды после изменения (SPEC §18). Один запрос одновременно. */
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "../api/client";
import { projectsApi } from "../api/projects";
import type { SceneDoc } from "./domain/scene";
import { useProjectStore } from "./store/projectStore";

export type SaveStatus = "saved" | "pending" | "saving" | "offline" | "conflict" | "error";
export const SAVE_DELAY_MS = 2000;

export function useAutosave(projectId: string, initial: SceneDoc): { status: SaveStatus; saveNow: () => void } {
  const [status, setStatus] = useState<SaveStatus>("saved");
  const saved = useRef(initial);
  const busy = useRef(false);
  const blocked = useRef(false);
  const timer = useRef<number | undefined>(undefined);

  const save = useCallback(async () => {
    window.clearTimeout(timer.current);
    const { history, baseRevision, projectId: loaded } = useProjectStore.getState();
    if (busy.current || blocked.current || !history || loaded !== projectId) return;
    const doc = history.present;
    if (doc === saved.current) return setStatus("saved");
    busy.current = true;
    setStatus("saving");
    let retry = 0;
    try {
      const r = await projectsApi.saveScene(projectId, baseRevision, doc);
      saved.current = doc;
      useProjectStore.getState().markSaved(r.revision);
      setStatus("saved");
    } catch (e) {
      if (e instanceof ApiError && e.code === "revision_conflict") {
        blocked.current = true;
        setStatus("conflict");
      } else {
        const offline = e instanceof ApiError && e.status === 0;
        setStatus(offline ? "offline" : "error");
        retry = 5000;
      }
    } finally {
      busy.current = false;
    }
    // Пока шёл запрос, документ мог измениться.
    if (!blocked.current && useProjectStore.getState().history?.present !== saved.current) {
      timer.current = window.setTimeout(() => void save(), retry || SAVE_DELAY_MS);
    }
  }, [projectId]);

  useEffect(
    () =>
      useProjectStore.subscribe((s, prev) => {
        if (s.history?.present === prev.history?.present || !s.history || s.projectId !== projectId || blocked.current) return;
        window.clearTimeout(timer.current);
        if (s.history.present === saved.current) return setStatus("saved");
        setStatus("pending");
        timer.current = window.setTimeout(() => void save(), SAVE_DELAY_MS);
      }),
    [projectId, save],
  );

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (useProjectStore.getState().history?.present !== saved.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      void save(); // уход из редактора внутри сайта
    };
  }, [save]);

  return { status, saveNow: () => void save() };
}
