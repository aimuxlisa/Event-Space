/**
 * Хранилище документа открытого проекта (ARCHITECTURE §4.1). Только данные проекта и история;
 * выделение, камера и черновик переноса — в uiStore (этапы 6–7).
 */
import { create } from "zustand";
import type { CatalogIndex } from "../domain/catalog";
import type { SceneDoc } from "../domain/scene";
import { sceneCheck } from "../commands/commands";
import { createHistory, execute, redo, undo, type Command, type ExecuteResult, type HistoryState } from "../commands/history";

export interface ProjectState {
  projectId: string | null;
  /** Ревизия на сервере, от которой сделаны изменения (SPEC §18). */
  baseRevision: number;
  history: HistoryState | null;
  catalog: CatalogIndex;
  load(projectId: string, doc: SceneDoc, revision: number, catalog: CatalogIndex): void;
  run(cmd: Command): ExecuteResult | null;
  undo(): void;
  redo(): void;
  markSaved(revision: number): void;
  /** Время суток меняется без шага отмены (SPEC D-12 примера): правится во всех снимках истории. */
  setEnvironment(env: SceneDoc["environment"]): void;
}

export const useProjectStore = create<ProjectState>((set, get) => ({
  projectId: null,
  baseRevision: 0,
  history: null,
  catalog: new Map(),
  load: (projectId, doc, revision, catalog) => set({ projectId, baseRevision: revision, history: createHistory(doc), catalog }),
  run: (cmd) => {
    const { history, catalog } = get();
    if (!history) return null;
    const r = execute(history, cmd, sceneCheck(catalog));
    if (r.ok) set({ history: r.history });
    return r;
  },
  undo: () => {
    const h = get().history;
    if (h) set({ history: undo(h) });
  },
  redo: () => {
    const h = get().history;
    if (h) set({ history: redo(h) });
  },
  markSaved: (revision) => set({ baseRevision: revision }),
  setEnvironment: (environment) => {
    const h = get().history;
    if (!h) return;
    const fix = (e: { doc: SceneDoc; label: string }) => ({ ...e, doc: { ...e.doc, environment } });
    set({ history: { ...h, present: { ...h.present, environment }, past: h.past.map(fix), future: h.future.map(fix) } });
  },
}));

export const selectDoc = (s: ProjectState): SceneDoc | null => s.history?.present ?? null;
