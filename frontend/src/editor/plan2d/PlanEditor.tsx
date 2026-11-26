/** 2D-план редактора: те же данные и тот же валидатор, что и в 3D (SPEC §9.1). */
import { useEffect, useRef } from "react";
import { CATALOG_BY_ID } from "../../catalog/geometry";
import type { Item } from "../domain/scene";
import { itemSolids } from "../geometry/placement";
import { registerProjector, useEditorStore } from "../store/editorStore";
import { selectDoc, useProjectStore } from "../store/projectStore";
import { PlanPreview } from "./PlanPreview";

export function itemColor(item: Item): string {
  const entry = CATALOG_BY_ID.get(item.catalogId);
  const part = entry?.parts.find((p) => p.slot) ?? entry?.parts[0];
  return (part?.slot && item.materials[part.slot]) || part?.color || (item.mount === "ceiling" ? "#d9b85c" : "#9a7a5c");
}

const ORDER: Record<Item["mount"], number> = { covering: 0, floor: 1, surface: 2, wall: 3, span: 4, ceiling: 5 };

export function PlanEditor({ className }: { className?: string }) {
  const doc = useProjectStore(selectDoc);
  const drag = useEditorStore((s) => s.drag);
  const selectedId = useEditorStore((s) => s.selectedId);
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(
    () =>
      registerProjector("plan", (clientX, clientY) => {
        const svg = svgRef.current;
        const m = svg?.getScreenCTM();
        if (!svg || !m) return null;
        const r = svg.getBoundingClientRect();
        if (clientX < r.left || clientX > r.right || clientY < r.top || clientY > r.bottom || r.width === 0) return null;
        const p = new DOMPoint(clientX, clientY).matrixTransform(m.inverse());
        return { x: p.x, z: p.y };
      }),
    [],
  );

  if (!doc) return null;
  const visible = doc.items.filter((i) => i.id !== drag?.item.id).sort((a, b) => ORDER[a.mount] - ORDER[b.mount]);

  const shape = (item: Item, state: "normal" | "selected" | "ok" | "bad") => {
    const entry = CATALOG_BY_ID.get(item.catalogId);
    if (!entry) return null;
    const outline = itemSolids(item, { ...entry, colliders: undefined })[0]!.foot;
    const stroke = state === "bad" ? "var(--danger)" : state === "ok" ? "var(--success)" : state === "selected" ? "var(--accent)" : "rgba(0,0,0,0.45)";
    const preview = state === "ok" || state === "bad";
    return (
      <g
        key={item.id}
        data-item={item.catalogId}
        data-state={state}
        style={{ cursor: preview ? "grabbing" : "grab" }}
        onPointerDown={(e) => {
          if (e.button !== 0 || preview) return;
          e.preventDefault();
          useEditorStore.getState().startMove(item.id, [e.clientX, e.clientY], e.altKey);
        }}
      >
        <title>{entry.nameRu}</title>
        <polygon
          points={outline.map((p) => p.join(",")).join(" ")}
          fill={state === "bad" ? "var(--danger)" : itemColor(item)}
          fillOpacity={preview ? 0.45 : item.mount === "ceiling" ? 0.25 : 0.88}
          stroke={stroke}
          strokeWidth={state === "normal" ? 1 : 3}
          vectorEffect="non-scaling-stroke"
          strokeDasharray={item.mount === "ceiling" ? "6 4" : undefined}
        />
        {item.mount !== "covering" ? (
          // Отметка лицевой стороны.
          <line x1={outline[3]![0]} y1={outline[3]![1]} x2={outline[2]![0]} y2={outline[2]![1]} stroke={stroke} strokeWidth={3} vectorEffect="non-scaling-stroke" />
        ) : null}
      </g>
    );
  };

  return (
    <div className={className} onPointerDown={(e) => e.target === svgRef.current && useEditorStore.getState().select(null)}>
      <PlanPreview space={doc.space} showEdgeNumbers={false} svgRef={svgRef} className="h-full w-full touch-none select-none">
        {visible.map((i) => shape(i, i.id === selectedId ? "selected" : "normal"))}
        {drag && drag.moved && drag.over ? shape(drag.item, drag.result.valid ? "ok" : "bad") : null}
      </PlanPreview>
    </div>
  );
}
