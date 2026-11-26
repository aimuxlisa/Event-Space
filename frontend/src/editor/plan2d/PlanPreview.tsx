/**
 * План пространства на SVG (вид сверху). В опросе — живое превью; на этапе 6 становится основой 2D-редактора.
 * Координаты рисунка — сантиметры модели (viewBox), поэтому подписи и размеры совпадают с данными.
 */
import type { ReactNode, Ref } from "react";
import { materialById } from "../../catalog/materials";
import type { EdgeType, Space } from "../domain/scene";
import { formatAreaM2, formatLengthM } from "../domain/units";
import { area, bounds, type Vec } from "../geometry/polygon";
import { edgeFrame, obstacleFootprint, outlineVecs } from "../geometry/space";

export interface PlanPreviewProps {
  space: Space;
  /** Сторона, которую подсвечивать (выбор стены для проёма). */
  highlightEdge?: number | null;
  /** Номера проёмов и препятствий с ошибками — рисуются красным. */
  badIds?: ReadonlySet<string>;
  showEdgeNumbers?: boolean;
  className?: string;
  title?: string;
  /** Слой поверх пространства (объекты редактора), координаты — см. */
  children?: ReactNode;
  svgRef?: Ref<SVGSVGElement>;
}

const EDGE_STYLE: Record<EdgeType, { stroke: string; dash?: string; width: number }> = {
  wall: { stroke: "var(--text)", width: 1 },
  fence: { stroke: "#8a6a45", dash: "6 4", width: 0.7 },
  hedge: { stroke: "#3f7d3a", width: 1.2 },
  open: { stroke: "var(--text-muted)", dash: "2 5", width: 0.5 },
};

export function PlanPreview({ space, highlightEdge = null, badIds, showEdgeNumbers = true, className, title, children, svgRef }: PlanPreviewProps) {
  const poly = outlineVecs(space);
  const b = bounds(poly);
  const size = Math.max(b.maxX - b.minX, b.maxZ - b.minZ, 100);
  const pad = size * 0.12;
  const font = size / 32;
  const stroke = size / 160;
  const floor = materialById.get(space.floor.materialId)?.color ?? "#e8e4dc";
  const n = poly.length;
  const showLengths = n <= 12;
  const label = title ?? `План: площадь ${formatAreaM2(area(poly))}`;

  return (
    <svg
      ref={svgRef}
      viewBox={`${b.minX - pad} ${b.minZ - pad} ${b.maxX - b.minX + pad * 2} ${b.maxZ - b.minZ + pad * 2}`}
      className={className}
      role="img"
      aria-label={label}
      data-testid="plan-preview"
    >
      <title>{label}</title>
      <defs>
        <pattern id="grid-1m" width="100" height="100" patternUnits="userSpaceOnUse">
          <path d="M 100 0 L 0 0 0 100" fill="none" stroke="var(--border)" strokeWidth={stroke * 0.4} />
        </pattern>
      </defs>
      <polygon points={poly.map((p) => p.join(",")).join(" ")} fill={floor} fillOpacity={0.55} />
      <polygon points={poly.map((p) => p.join(",")).join(" ")} fill="url(#grid-1m)" />

      {space.terrain ? <TerrainHint space={space} font={font} /> : null}

      {space.obstacles.map((o) => {
        const foot = obstacleFootprint(o);
        const fill = o.kind === "pool" ? "#6db3d8" : o.kind === "tree" ? "#4f8f46" : o.kind === "flowerbed" ? "#c98fb0" : "var(--text-muted)";
        const bad = badIds?.has(o.id);
        return (
          <polygon
            key={o.id}
            data-obstacle={o.kind}
            points={foot.map((p) => p.join(",")).join(" ")}
            fill={fill}
            fillOpacity={0.75}
            stroke={bad ? "var(--danger)" : "none"}
            strokeWidth={bad ? stroke * 2 : 0}
          />
        );
      })}

      {poly.map((a, i) => {
        const c = poly[(i + 1) % n]!;
        const type = space.edges[i]?.type ?? "wall";
        const st = EDGE_STYLE[type];
        const hl = highlightEdge === i;
        return (
          <line
            key={`e${i}`}
            data-edge={i}
            x1={a[0]}
            y1={a[1]}
            x2={c[0]}
            y2={c[1]}
            stroke={hl ? "var(--accent)" : st.stroke}
            strokeWidth={stroke * (hl ? 3 : type === "wall" ? 2.4 : 1.6) * st.width}
            strokeDasharray={st.dash ? st.dash.split(" ").map((v) => Number(v) * stroke).join(" ") : undefined}
            strokeLinecap="round"
          />
        );
      })}

      {space.openings.map((o) => {
        if (o.edge >= n) return null;
        const f = edgeFrame(space, o.edge);
        const p0: Vec = [f.a[0] + f.dir[0] * o.offsetCm, f.a[1] + f.dir[1] * o.offsetCm];
        const p1: Vec = [p0[0] + f.dir[0] * o.widthCm, p0[1] + f.dir[1] * o.widthCm];
        const bad = badIds?.has(o.id);
        const color = bad ? "var(--danger)" : o.kind === "window" ? "#4a90c8" : "var(--accent)";
        return (
          <g key={o.id} data-opening={o.kind}>
            <line x1={p0[0]} y1={p0[1]} x2={p1[0]} y2={p1[1]} stroke="var(--bg)" strokeWidth={stroke * 3.2} />
            <line x1={p0[0]} y1={p0[1]} x2={p1[0]} y2={p1[1]} stroke={color} strokeWidth={stroke * (o.kind === "window" ? 1.4 : 2)} />
            {o.kind === "door" ? (
              <path
                d={`M ${p0[0]} ${p0[1]} L ${p0[0] + f.inward[0] * o.widthCm} ${p0[1] + f.inward[1] * o.widthCm} A ${o.widthCm} ${o.widthCm} 0 0 ${signedSweep(f)} ${p1[0]} ${p1[1]}`}
                fill="none"
                stroke={color}
                strokeWidth={stroke * 0.6}
                strokeOpacity={0.7}
              />
            ) : null}
          </g>
        );
      })}

      {showEdgeNumbers || showLengths
        ? poly.map((a, i) => {
            const c = poly[(i + 1) % n]!;
            const f = edgeFrame(space, i);
            if (!(f.length >= 1)) return null; // совпавшие вершины во время ввода точек
            // Подпись снаружи стороны; у вертикальных сторон выравнивается от стены, чтобы не налезать на неё.
            const out: Vec = [-f.inward[0], -f.inward[1]];
            const mid: Vec = [(a[0] + c[0]) / 2 + out[0] * font * 0.9, (a[1] + c[1]) / 2 + out[1] * font * 1.3];
            const anchor = out[0] > 0.5 ? "start" : out[0] < -0.5 ? "end" : "middle";
            // На коротких сторонах — только номер: длина не помещается и налезает на соседей.
            const short = f.length < size * 0.15;
            const text = [showEdgeNumbers ? `${i + 1}` : null, showLengths && !short ? formatLengthM(f.length) : null].filter(Boolean).join(" · ");
            return (
              <text
                key={`l${i}`}
                x={mid[0]}
                y={mid[1]}
                fontSize={font}
                textAnchor={anchor}
                dominantBaseline="middle"
                fill={highlightEdge === i ? "var(--accent)" : "var(--text-muted)"}
                fontWeight={highlightEdge === i ? 600 : 400}
              >
                {text}
              </text>
            );
          })
        : null}
      {children}
    </svg>
  );
}

function signedSweep(f: { dir: Vec; inward: Vec }): 0 | 1 {
  // Направление дуги створки: от петли (начало проёма) внутрь помещения к концу проёма.
  return f.dir[0] * f.inward[1] - f.dir[1] * f.inward[0] > 0 ? 0 : 1;
}

function TerrainHint({ space, font }: { space: Space; font: number }) {
  const t = space.terrain!;
  const flat = t.heights.flat();
  const lo = Math.min(...flat);
  const hi = Math.max(...flat);
  if (hi === lo) return null;
  const b = bounds(outlineVecs(space));
  return (
    <text x={b.minX + font * 0.6} y={b.minZ + font * 1.4} fontSize={font * 0.9} fill="var(--text-muted)">
      Перепад высот {hi - lo} см
    </text>
  );
}
