import { useState } from "react";
import { Search } from "lucide-react";
import { CATALOG, CATEGORIES, type CatalogEntry, type Category } from "../../catalog/geometry";
import { cn } from "../../ui";
import { useEditorStore } from "../store/editorStore";

export function CatalogPanel() {
  const [category, setCategory] = useState<Category | "Все">("Все");
  const [query, setQuery] = useState("");
  const dragging = useEditorStore((s) => (s.drag?.isNew ? s.drag.item.catalogId : null));
  const q = query.trim().toLowerCase();
  const list = CATALOG.filter((e) => (category === "Все" || e.category === category) && (!q || e.nameRu.toLowerCase().includes(q)));

  return (
    <aside aria-label="Каталог декора" className="flex min-h-0 flex-col gap-3 border-r border-border bg-surface p-3">
      <label className="relative block">
        <span className="sr-only">Поиск по каталогу</span>
        <Search aria-hidden className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Найти предмет"
          className="h-9 w-full rounded-control border border-border bg-surface-2 pr-2 pl-8 text-sm"
        />
      </label>
      <div className="flex flex-wrap gap-1" role="group" aria-label="Категории">
        {(["Все", ...CATEGORIES] as const).map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={category === c}
            onClick={() => setCategory(c)}
            className={cn("rounded-full border px-2.5 py-0.5 text-xs", category === c ? "border-accent bg-accent text-accent-text" : "border-border text-muted hover:text-text")}
          >
            {c}
          </button>
        ))}
      </div>
      <p className="text-xs text-muted">Перетащите на план или в 3D</p>
      <ul className="grid min-h-0 flex-1 auto-rows-min grid-cols-2 gap-2 overflow-y-auto pr-1">
        {list.map((e) => (
          <li key={e.id}>
            <button
              type="button"
              data-catalog={e.id}
              onPointerDown={(ev) => {
                if (ev.button !== 0) return;
                ev.preventDefault();
                useEditorStore.getState().startNew(e.id, [ev.clientX, ev.clientY]);
              }}
              onClick={(ev) => {
                // Клавиатура (Enter, пробел): выбрать и поставить щелчком по сцене.
                if (ev.detail === 0) {
                  const s = useEditorStore.getState();
                  s.startNew(e.id, [0, 0]);
                  s.pointerUp([0, 0]);
                }
              }}
              className={cn(
                "flex h-full w-full touch-none flex-col items-stretch gap-1 rounded-card border p-1.5 text-left transition-colors select-none",
                dragging === e.id ? "border-accent ring-1 ring-accent" : "border-border hover:border-muted",
              )}
            >
              <Preview entry={e} />
              <span className="text-xs leading-tight">{e.nameRu}</span>
              <span className="tabular text-[11px] text-muted">
                {e.sizeCm.w} × {e.sizeCm.d} × {e.sizeCm.h} см
              </span>
            </button>
          </li>
        ))}
        {list.length === 0 ? <li className="col-span-2 py-6 text-center text-sm text-muted">Ничего не найдено</li> : null}
      </ul>
    </aside>
  );
}

/** Миниатюра: фото модели или рисунок формы спереди. */
function Preview({ entry }: { entry: CatalogEntry }) {
  if (entry.model) {
    return <img src={entry.model.preview} alt="" loading="lazy" draggable={false} className="aspect-square w-full rounded-control bg-surface-2 object-contain" />;
  }
  const w = Math.max(entry.sizeCm.w, entry.sizeCm.h) * 1.1 || 100;
  const cy = entry.sizeCm.h / 2;
  return (
    <svg aria-hidden viewBox={`${-w / 2} ${-cy - w / 2} ${w} ${w}`} className="aspect-square w-full rounded-control bg-surface-2">
      {[...entry.parts]
        .sort((a, b) => a.at[2] - b.at[2])
        .map((p, i) => {
          const [x, y] = [p.at[0], -p.at[1]];
          if (p.shape === "sphere") return <circle key={i} cx={x} cy={y} r={p.size[0]} fill={p.color} />;
          if (p.shape === "torus") return <ellipse key={i} cx={x} cy={y} rx={p.size[0]} ry={p.size[1] * 2} fill="none" stroke={p.color} strokeWidth={p.size[1]} />;
          const width = p.shape === "box" ? p.size[0] : Math.max(p.size[0], p.size[2]) * 2;
          const height = Math.max(p.size[1], w / 80);
          return <rect key={i} x={x - width / 2} y={y - height / 2} width={width} height={height} fill={p.color} />;
        })}
    </svg>
  );
}
