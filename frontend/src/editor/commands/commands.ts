/**
 * Базовые команды над документом сцены и проверка их результата.
 * Инструменты редактора (этап 9) строятся из этих команд.
 */
import { produce } from "immer";
import type { CatalogIndex } from "../domain/catalog";
import { sceneSchema, type Item, type SceneDoc, type Space } from "../domain/scene";
import { validateAllItems, validatePlacement } from "../geometry/placement";
import { validateSpace } from "../geometry/space";
import { CommandError, type Check, type Command } from "./history";

const plural = (n: number, one: string, few: string, many: string) => {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
};
export const objectsWord = (n: number) => `${n} ${plural(n, "объект", "объекта", "объектов")}`;

export function addItems(items: Item[], label = items.length === 1 ? "Добавить объект" : `Добавить ${objectsWord(items.length)}`): Command {
  return {
    label,
    apply: (doc) =>
      produce(doc, (d) => {
        for (const it of items) {
          if (d.items.some((x) => x.id === it.id)) throw new CommandError("BAD_DATA", "Объект с таким идентификатором уже есть");
          d.items.push(it);
        }
      }),
  };
}

export function updateItems(patches: ReadonlyArray<{ id: string; patch: Partial<Omit<Item, "id">> }>, label: string): Command {
  return {
    label,
    apply: (doc) =>
      produce(doc, (d) => {
        for (const { id, patch } of patches) {
          const it = d.items.find((x) => x.id === id);
          if (!it) throw new CommandError("BAD_DATA", "Объект не найден");
          Object.assign(it, patch);
        }
      }),
  };
}

/** Сдвинуть объекты; предметы, стоящие на сдвигаемых, едут вместе с опорой. */
export function moveItems(ids: readonly string[], dx: number, dz: number, label = "Переместить"): Command {
  return {
    label,
    apply: (doc) =>
      produce(doc, (d) => {
        const moving = withDependents(doc, ids, "support");
        for (const it of d.items) {
          if (!moving.has(it.id)) continue;
          it.xCm += dx;
          it.zCm += dz;
          if (it.span) {
            for (const end of [it.span.a, it.span.b]) {
              if (end.kind === "point") {
                end.xCm += dx;
                end.zCm += dz;
              }
            }
          }
        }
      }),
  };
}

/**
 * Объекты и всё, что от них зависит: стоит на них (support) или крепится к ним (span),
 * рекурсивно. Для удаления — оба вида; для переноса — только стоящие сверху.
 */
export function withDependents(doc: SceneDoc, ids: readonly string[], mode: "support" | "all" = "all"): Set<string> {
  const out = new Set(ids);
  let changed = true;
  while (changed) {
    changed = false;
    for (const it of doc.items) {
      if (out.has(it.id)) continue;
      const onTop = it.supportId !== null && out.has(it.supportId);
      const hanging = mode === "all" && it.span !== null && [it.span.a, it.span.b].some((a) => a.kind === "item" && out.has(a.itemId));
      if (onTop || hanging) {
        out.add(it.id);
        changed = true;
      }
    }
  }
  return out;
}

/** Удалить объекты вместе с зависимыми — одним шагом истории (SPEC §8.3). */
export function removeItems(doc: SceneDoc, ids: readonly string[]): { command: Command; removed: number; dependents: number } {
  const all = withDependents(doc, ids);
  const dependents = all.size - new Set(ids).size;
  return {
    removed: all.size,
    dependents,
    command: {
      label: `Удалить ${objectsWord(all.size)}`,
      apply: (d) =>
        produce(d, (draft) => {
          draft.items = draft.items.filter((it) => !all.has(it.id));
          const used = new Set(draft.items.map((it) => it.groupId).filter(Boolean));
          draft.groups = draft.groups.filter((g) => used.has(g.id));
        }),
    },
  };
}

export function setSpace(space: Space, label = "Изменить пространство"): Command {
  return { label, apply: (doc) => produce(doc, (d) => void (d.space = space)) };
}

/**
 * Проверка результата команды: структура документа (схема), геометрия пространства,
 * размещение изменённых и новых объектов. При изменении пространства проверяются все объекты,
 * включая скрытые слоем (AC-10).
 */
export function sceneCheck(catalog: CatalogIndex): Check {
  return (before, after) => {
    const parsed = sceneSchema.safeParse(after);
    if (!parsed.success) return { ok: false, code: "BAD_DATA", message: parsed.error.issues[0]?.message ?? "Некорректные данные" };

    if (after.space !== before.space) {
      const spaceIssue = validateSpace(after.space)[0];
      if (spaceIssue) return { ok: false, code: spaceIssue.code, message: spaceIssue.message };
      const bad = validateAllItems({ doc: after, catalog });
      const first = bad.entries().next().value as [string, { messageRu: string; code: string | null }] | undefined;
      if (first) {
        const [id, r] = first;
        const more = bad.size > 1 ? ` и ещё ${objectsWord(bad.size - 1)}` : "";
        return { ok: false, code: r.code ?? "BAD_DATA", message: `${r.messageRu}${more}`, conflictIds: [id, ...[...bad.keys()].slice(1)] };
      }
      return { ok: true };
    }

    // Только изменённые или новые объекты (immer меняет ссылку лишь у них) и те, кто на них опирается.
    const prev = new Map(before.items.map((it) => [it.id, it]));
    const changed = after.items.filter((it) => prev.get(it.id) !== it).map((it) => it.id);
    if (!changed.length) return { ok: true };
    const toCheck = withDependents(after, changed);
    for (const it of after.items) {
      if (!toCheck.has(it.id)) continue;
      const r = validatePlacement({ doc: after, catalog }, it);
      if (!r.valid) return { ok: false, code: r.code ?? "BAD_DATA", message: r.messageRu, conflictIds: [it.id, ...r.conflictIds] };
    }
    return { ok: true };
  };
}
