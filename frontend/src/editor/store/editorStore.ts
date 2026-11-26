/**
 * Состояние интерфейса редактора (ARCHITECTURE §4.1): выделение, вид, перенос.
 * Перенос един для плана и 3D: оба вида регистрируют «проектор» экранной точки в координаты проекта.
 */
import { create } from "zustand";
import { CATALOG_BY_ID } from "../../catalog/geometry";
import { addItems, moveItems, removeItems, updateItems, withDependents } from "../commands/commands";
import type { Item } from "../domain/scene";
import { normalizeDeg } from "../domain/units";
import { validatePlacement, type PlacementResult } from "../geometry/placement";
import { newItem, placeAt, type Pointer } from "../interaction/snap";
import { useProjectStore } from "./projectStore";

export type ViewMode = "split" | "2d" | "3d";
export type Projector = (clientX: number, clientY: number, mount: Item["mount"]) => Pointer | null;

export interface Drag {
  item: Item;
  isNew: boolean;
  result: PlacementResult;
  /** Смещение точки захвата от центра предмета, чтобы он не прыгал под курсор. */
  grab: [number, number];
  start: [number, number];
  moved: boolean;
  /** Новый предмет выбран кликом: ставится следующим кликом по сцене. */
  placing: boolean;
  over: boolean;
}

interface EditorState {
  view: ViewMode;
  selectedId: string | null;
  drag: Drag | null;
  message: string | null;
  setView(v: ViewMode): void;
  select(id: string | null): void;
  say(m: string | null): void;
  startNew(catalogId: string, client: [number, number]): void;
  startMove(id: string, client: [number, number], free: boolean): void;
  pointerMove(client: [number, number], free: boolean): void;
  pointerUp(client: [number, number]): void;
  cancelDrag(): void;
  rotateSelected(deg: number): void;
  nudgeSelected(dx: number, dz: number): void;
  duplicateSelected(): void;
  deleteSelected(): void;
  patchSelected(patch: Partial<Item>, label: string): boolean;
}

const projectors = new Map<string, Projector>();
export function registerProjector(name: string, p: Projector): () => void {
  projectors.set(name, p);
  return () => {
    if (projectors.get(name) === p) projectors.delete(name);
  };
}
function project(client: [number, number], mount: Item["mount"]): Pointer | null {
  for (const p of projectors.values()) {
    const r = p(client[0], client[1], mount);
    if (r) return r;
  }
  return null;
}

let seq = 0;
export const itemId = () => `i${Date.now().toString(36)}${(seq++).toString(36)}`;

/** Начало работы мышью в сцене снимает фокус с полей, чтобы заработали горячие клавиши. */
function leaveInputs() {
  const el = globalThis.document?.activeElement as HTMLElement | null | undefined;
  if (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) el.blur();
}

/** Время последней установки предмета: щелчок, которым его поставили, не должен снять выделение. */
let placedAt = 0;
export const justPlaced = () => Date.now() - placedAt < 400;

const doc = () => useProjectStore.getState().history?.present ?? null;
const catalog = () => useProjectStore.getState().catalog;
function check(item: Item): PlacementResult {
  const d = doc()!;
  return validatePlacement({ doc: d, catalog: catalog() }, item);
}

export const useEditorStore = create<EditorState>((set, get) => {
  const run = (cmd: Parameters<ReturnType<typeof useProjectStore.getState>["run"]>[0]): boolean => {
    const r = useProjectStore.getState().run(cmd);
    if (r && !r.ok) set({ message: r.message });
    else set({ message: null });
    return !!r?.ok;
  };
  const selected = () => doc()?.items.find((i) => i.id === get().selectedId) ?? null;

  return {
    view: "split",
    selectedId: null,
    drag: null,
    message: null,
    setView: (view) => set({ view, drag: null }),
    select: (selectedId) => set({ selectedId, message: null }),
    say: (message) => set({ message }),

    startNew: (catalogId, client) => {
      const d = doc();
      const entry = CATALOG_BY_ID.get(catalogId);
      if (!d || !entry) return;
      leaveInputs();
      if (entry.mount === "ceiling" && d.space.heightCm === null) {
        set({ message: `${entry.nameRu}: на открытой площадке нет потолка` });
        return;
      }
      const layer = d.layers.find((l) => !l.locked) ?? d.layers[0]!;
      const item = newItem(entry, itemId(), layer.id);
      set({ selectedId: null, message: null, drag: { item, isNew: true, result: check(item), grab: [0, 0], start: client, moved: false, placing: false, over: false } });
    },

    startMove: (id, client, free) => {
      const item = doc()?.items.find((i) => i.id === id);
      if (!item || get().drag) return;
      leaveInputs();
      const p = project(client, item.mount);
      const grab: [number, number] = p && !p.wall && item.mount !== "wall" ? [item.xCm - p.x, item.zCm - p.z] : [0, 0];
      void free;
      set({ selectedId: id, message: null, drag: { item, isNew: false, result: check(item), grab, start: client, moved: false, placing: false, over: true } });
    },

    pointerMove: (client, free) => {
      const drag = get().drag;
      const d = doc();
      if (!drag || !d) return;
      if (!drag.moved && Math.hypot(client[0] - drag.start[0], client[1] - drag.start[1]) < 4) return;
      const p = project(client, drag.item.mount);
      if (!p) {
        set({ drag: { ...drag, moved: true, over: false } });
        return;
      }
      const item = placeAt(d, catalog(), drag.item, { ...p, x: p.x + drag.grab[0], z: p.z + drag.grab[1], free });
      const result = check(item);
      set({ drag: { ...drag, item, result, moved: true, over: true }, message: result.valid ? null : result.messageRu });
    },

    pointerUp: (client) => {
      const drag = get().drag;
      if (!drag) return;
      if (!drag.moved) {
        // Клик по карточке каталога — режим «поставить следующим кликом»; клик по предмету — только выбор.
        if (drag.isNew && !drag.placing) set({ drag: { ...drag, placing: true }, message: "Щёлкните на плане или в 3D, чтобы поставить. Esc — отмена" });
        else if (drag.isNew) get().pointerMove([client[0] + 10, client[1] + 10], false);
        else set({ drag: null });
        return;
      }
      if (!drag.over) {
        set({ drag: null, message: null });
        return;
      }
      if (!drag.result.valid) {
        // Недопустимое положение не сохраняется: новый предмет не добавляется, старый остаётся на месте.
        set({ drag: drag.placing ? drag : null, message: drag.result.messageRu });
        return;
      }
      const d = doc()!;
      let ok = false;
      if (drag.isNew) ok = run(addItems([drag.item], `Добавить: ${catalog().get(drag.item.catalogId)?.nameRu ?? "объект"}`));
      else {
        const old = d.items.find((i) => i.id === drag.item.id)!;
        const dependents = [...withDependents(d, [old.id], "support")].filter((x) => x !== old.id);
        const dx = drag.item.xCm - old.xCm;
        const dz = drag.item.zCm - old.zCm;
        const dy = drag.item.yCm - old.yCm;
        const patches = [
          { id: old.id, patch: drag.item },
          ...d.items.filter((i) => dependents.includes(i.id)).map((i) => ({ id: i.id, patch: { xCm: i.xCm + dx, zCm: i.zCm + dz, yCm: i.yCm + dy } })),
        ];
        ok = run(updateItems(patches, "Переместить"));
      }
      if (ok) placedAt = Date.now();
      set({ drag: null, selectedId: ok ? drag.item.id : get().selectedId });
    },

    cancelDrag: () => set({ drag: null, message: null }),

    rotateSelected: (deg) => {
      const drag = get().drag;
      if (drag) {
        if (drag.item.mount === "wall") return;
        const item = { ...drag.item, rotationDeg: normalizeDeg(drag.item.rotationDeg + deg) };
        set({ drag: { ...drag, item, result: check(item) } });
        return;
      }
      const it = selected();
      if (!it || it.mount === "wall") return;
      run(updateItems([{ id: it.id, patch: { rotationDeg: normalizeDeg(it.rotationDeg + deg) } }], "Повернуть"));
    },

    nudgeSelected: (dx, dz) => {
      const it = selected();
      if (!it) return;
      if (it.mount === "wall") get().patchSelected(placeAt(doc()!, catalog(), it, { x: it.xCm + dx, z: it.zCm + dz, free: true }), "Сдвинуть");
      else run(moveItems([it.id], dx, dz, "Сдвинуть"));
    },

    duplicateSelected: () => {
      const it = selected();
      const d = doc();
      if (!it || !d) return;
      const g = catalog().get(it.catalogId);
      if (!g) return;
      const step = Math.max(g.sizeCm.w, g.sizeCm.d) * it.scale + 10;
      // Ищем свободное место вокруг исходного предмета.
      for (let r = 1; r <= 6; r++) {
        for (const [ux, uz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]] as const) {
          const copy = placeAt(d, catalog(), { ...it, id: itemId() }, { x: it.xCm + ux * step * r, z: it.zCm + uz * step * r });
          if (check(copy).valid) {
            if (run(addItems([copy], "Дублировать"))) set({ selectedId: copy.id });
            return;
          }
        }
      }
      set({ message: "Рядом нет свободного места для копии" });
    },

    deleteSelected: () => {
      const it = selected();
      const d = doc();
      if (!it || !d) return;
      const rm = removeItems(d, [it.id]);
      if (run(rm.command)) set({ selectedId: null, message: rm.dependents ? `Удалено вместе с опорой: ${rm.dependents}` : null });
    },

    patchSelected: (patch, label) => {
      const it = selected();
      return it ? run(updateItems([{ id: it.id, patch }], label)) : false;
    },
  };
});
