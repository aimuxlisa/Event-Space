/** Правая панель: свойства выбранного предмета или отделка пространства и его параметры. */
import { useNavigate } from "react-router";
import { Copy, Pencil, RotateCcw, RotateCw, Trash2 } from "lucide-react";
import type { Project } from "../../api/projects";
import { CATALOG_BY_ID, COLOR_CHOICES } from "../../catalog/geometry";
import { floorMaterials, materialById, wallMaterials } from "../../catalog/materials";
import { EVENT_LABEL, SEATINGS, SPACE_TYPE_LABEL } from "../../features/onboarding/options";
import { formatDateRu } from "../../features/projects/ProjectsPage";
import { Button, cn, NumberInput, Select, Switch } from "../../ui";
import { setSpace } from "../commands/commands";
import type { Item, SceneDoc } from "../domain/scene";
import { formatAreaM2, formatLengthM } from "../domain/units";
import { area } from "../geometry/polygon";
import { outlineVecs } from "../geometry/space";
import { placeAt } from "../interaction/snap";
import { useEditorStore } from "../store/editorStore";
import { useProjectStore } from "../store/projectStore";

export function SidePanel({ doc, project }: { doc: SceneDoc; project: Project }) {
  const selected = useEditorStore((s) => doc.items.find((i) => i.id === s.selectedId) ?? null);
  return (
    <aside aria-label="Свойства" className="flex min-h-0 flex-col gap-5 overflow-y-auto border-l border-border bg-surface p-4">
      {selected ? <ItemProps item={selected} /> : <SpaceProps doc={doc} project={project} />}
    </aside>
  );
}

function Swatches({ value, onPick, label }: { value: string; onPick: (c: string) => void; label: string }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {COLOR_CHOICES.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={`${label}: ${c}`}
            aria-pressed={value === c}
            onClick={() => onPick(c)}
            className={cn("size-6 rounded-full border border-border", value === c && "ring-2 ring-accent ring-offset-2 ring-offset-surface")}
            style={{ background: c }}
          />
        ))}
      </div>
    </fieldset>
  );
}

function ItemProps({ item }: { item: Item }) {
  const entry = CATALOG_BY_ID.get(item.catalogId);
  const s = useEditorStore.getState();
  if (!entry) {
    return (
      <>
        <p className="text-sm">Модель недоступна.</p>
        <Button variant="danger" onClick={s.deleteSelected}>
          Удалить
        </Button>
      </>
    );
  }
  /** Положение меняется через ту же функцию установки, что и перетаскивание. */
  const move = (patch: Partial<{ x: number; z: number }>) => {
    const { history, catalog } = useProjectStore.getState();
    s.patchSelected(placeAt(history!.present, catalog, item, { x: patch.x ?? item.xCm, z: patch.z ?? item.zCm, free: true }), "Переместить");
  };
  return (
    <>
      <div>
        <h2 className="text-md font-semibold">{entry.nameRu}</h2>
        <p className="tabular text-sm text-muted">
          {Math.round(entry.sizeCm.w * item.scale)} × {Math.round(entry.sizeCm.d * item.scale)} × {Math.round(entry.sizeCm.h * item.scale)} см
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {item.mount !== "wall" ? (
          <>
            <Button size="sm" icon={<RotateCcw className="size-4" />} onClick={() => s.rotateSelected(-15)} aria-label="Повернуть влево">
              15°
            </Button>
            <Button size="sm" icon={<RotateCw className="size-4" />} onClick={() => s.rotateSelected(15)} aria-label="Повернуть вправо">
              15°
            </Button>
          </>
        ) : null}
        <Button size="sm" icon={<Copy className="size-4" />} onClick={s.duplicateSelected}>
          Дублировать
        </Button>
        <Button size="sm" variant="danger" icon={<Trash2 className="size-4" />} onClick={s.deleteSelected}>
          Удалить
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <NumberInput label="Слева" unit="см" min={-1000} max={11000} value={Math.round(item.xCm)} onChange={(v) => v !== null && move({ x: v })} />
        <NumberInput label="Сверху" unit="см" min={-1000} max={11000} value={Math.round(item.zCm)} onChange={(v) => v !== null && move({ z: v })} />
        {item.mount === "wall" ? (
          <NumberInput label="Высота" unit="см" min={0} max={1500} value={Math.round(item.yCm)} onChange={(v) => v !== null && s.patchSelected({ yCm: v }, "Высота")} />
        ) : (
          <NumberInput label="Угол" unit="°" min={0} max={359} value={Math.round(item.rotationDeg)} onChange={(v) => v !== null && s.patchSelected({ rotationDeg: v }, "Повернуть")} />
        )}
        {entry.scaleMax > entry.scaleMin ? (
          <NumberInput
            label="Масштаб"
            unit="%"
            min={Math.round(entry.scaleMin * 100)}
            max={Math.round(entry.scaleMax * 100)}
            value={Math.round(item.scale * 100)}
            onChange={(v) => {
              if (v === null) return;
              const { history, catalog } = useProjectStore.getState();
              s.patchSelected(placeAt(history!.present, catalog, { ...item, scale: v / 100 }, { x: item.xCm, z: item.zCm, free: true }), "Масштаб");
            }}
          />
        ) : null}
      </div>
      {entry.light && item.light ? <Switch label="Свет включён" checked={item.light.on} onChange={(on) => s.patchSelected({ light: { ...item.light!, on } }, on ? "Включить свет" : "Выключить свет")} /> : null}
      {Object.entries(entry.slots ?? {}).map(([slot, label]) => (
        <Swatches key={slot} label={label} value={item.materials[slot] ?? ""} onPick={(c) => s.patchSelected({ materials: { ...item.materials, [slot]: c } }, `Цвет: ${label}`)} />
      ))}
      <p className="text-xs text-muted">R — повернуть · стрелки — сдвинуть · Delete — удалить · Ctrl+D — копия</p>
    </>
  );
}

function SpaceProps({ doc, project }: { doc: SceneDoc; project: Project }) {
  const navigate = useNavigate();
  const run = useProjectStore((s) => s.run);
  const space = doc.space;
  const outdoor = space.kind === "outdoor";
  const wallMaterial = space.edges.find((e) => e.type === "wall")?.materialId ?? "paint_white";
  const apply = (next: SceneDoc["space"], label: string) => {
    const r = run(setSpace(next, label));
    if (r && !r.ok) useEditorStore.getState().say(r.message);
  };
  const seats = doc.items.reduce((n, i) => n + (CATALOG_BY_ID.get(i.catalogId)?.seats ?? 0), 0);
  const seating = SEATINGS.find((x) => x.value === doc.event.seating)?.label;
  const facts: Array<[string, string | null]> = [
    ["Место", SPACE_TYPE_LABEL(space.type)],
    ["Событие", EVENT_LABEL(project.eventType)],
    ["Дата", project.eventDate ? formatDateRu(project.eventDate) : null],
    ["Гостей", doc.event.guests !== null ? String(doc.event.guests) : null],
    ["Формат", doc.event.seating !== "none" ? (seating ?? null) : null],
    ["Площадь", formatAreaM2(area(outlineVecs(space)))],
    ["Высота", space.heightCm !== null ? formatLengthM(space.heightCm) : "открытая площадка"],
    ["Объектов", String(doc.items.length)],
    ["Сидячих мест", String(seats)],
    ["Не хватает мест", doc.event.guests !== null && doc.event.guests > seats ? String(doc.event.guests - seats) : null],
  ];
  return (
    <>
      <dl className="grid grid-cols-2 gap-2 text-sm">
        {facts
          .filter((f): f is [string, string] => f[1] !== null)
          .map(([k, v]) => (
            <div key={k} className="rounded-control bg-surface-2 px-2.5 py-1.5">
              <dt className="text-xs text-muted">{k}</dt>
              <dd className="tabular font-medium">{v}</dd>
            </div>
          ))}
      </dl>
      <Button size="sm" icon={<Pencil className="size-4" />} onClick={() => navigate(`/editor/${project.id}/space`)}>
        Изменить пространство
      </Button>
      <Select
        label="Покрытие пола"
        value={space.floor.materialId}
        options={floorMaterials(outdoor).map((x) => ({ value: x.id, label: x.nameRu }))}
        onChange={(e) => apply({ ...space, floor: { materialId: e.target.value } }, "Покрытие пола")}
      />
      {space.edges.some((e) => e.type === "wall") ? (
        <>
          <Select
            label="Отделка всех стен"
            value={wallMaterial}
            options={wallMaterials.map((x) => ({ value: x.id, label: x.nameRu }))}
            onChange={(e) => apply({ ...space, edges: space.edges.map((w) => (w.type === "wall" ? { ...w, materialId: e.target.value } : w)) }, "Отделка стен")}
          />
          {space.edges.length <= 8 ? (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-sm font-medium">Отдельные стены</legend>
              {space.edges.map((w, i) =>
                w.type === "wall" ? (
                  <div key={i} className="flex items-center gap-2">
                    <span aria-hidden className="size-6 shrink-0 rounded-control border border-border" style={{ background: materialById.get(w.materialId ?? "")?.color }} />
                    <select
                      aria-label={`Отделка стены ${i + 1}`}
                      value={w.materialId ?? "paint_white"}
                      onChange={(e) => apply({ ...space, edges: space.edges.map((x, j) => (j === i ? { ...x, materialId: e.target.value } : x)) }, `Отделка стены ${i + 1}`)}
                      className="h-8 w-full rounded-control border border-border bg-surface-2 px-2 text-sm"
                    >
                      {wallMaterials.map((x) => (
                        <option key={x.id} value={x.id}>
                          Стена {i + 1}: {x.nameRu}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null,
              )}
            </fieldset>
          ) : null}
        </>
      ) : null}
      <p className="text-xs text-muted">Щёлкните по предмету, чтобы изменить его.</p>
    </>
  );
}
