import { apiFetch } from "./client";
import type { SceneDoc } from "../editor/domain/scene";

export type EventType = "wedding" | "gender_party" | "birthday" | "anniversary" | "corporate" | "conference" | "exhibition" | "concert" | "decor_only" | "custom";

export interface ProjectSummary {
  id: string;
  name: string;
  spaceType: SceneDoc["space"]["type"];
  spaceKind: SceneDoc["space"]["kind"];
  eventType: EventType | null;
  eventDate: string | null;
  guests: number | null;
  itemCount: number;
  revision: number;
  mode: "parametric" | "photo";
  createdAt: string;
  updatedAt: string;
  lastOpenedAt: string | null;
  deletedAt: string | null;
}

export interface Project extends ProjectSummary {
  scene: SceneDoc;
}

const json = (body: unknown): RequestInit => ({ body: JSON.stringify(body) });

export const projectsApi = {
  list: (trash = false) => apiFetch<ProjectSummary[]>(`/projects${trash ? "?trash=true" : ""}`),
  get: (id: string) => apiFetch<Project>(`/projects/${id}`),
  create: (b: { name: string; scene: SceneDoc; eventType?: EventType | null; eventDate?: string | null }) => apiFetch<Project>("/projects", { method: "POST", ...json(b) }),
  patch: (id: string, b: { name?: string; eventType?: EventType | null; eventDate?: string | null }) => apiFetch<ProjectSummary>(`/projects/${id}`, { method: "PATCH", ...json(b) }),
  remove: (id: string) => apiFetch<null>(`/projects/${id}`, { method: "DELETE" }),
  restore: (id: string) => apiFetch<ProjectSummary>(`/projects/${id}/restore`, { method: "POST" }),
  duplicate: (id: string) => apiFetch<ProjectSummary>(`/projects/${id}/duplicate`, { method: "POST" }),
  getScene: (id: string) => apiFetch<{ revision: number; updatedAt: string; scene: SceneDoc }>(`/projects/${id}/scene`),
  /** 409 revision_conflict — проект уже изменён в другом месте (SPEC §18). */
  saveScene: (id: string, baseRevision: number, scene: SceneDoc) =>
    apiFetch<{ revision: number; updatedAt: string }>(`/projects/${id}/scene`, { method: "PUT", ...json({ baseRevision, scene }) }),
};
