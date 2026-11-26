/**
 * Мастер создания пространства (SPEC §5, DESIGN §6.2). Режим create — 8 шагов;
 * режим edit — шаги 3–7 для изменения пространства существующего проекта (TASKS 5.7).
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Armchair,
  Building2,
  Castle,
  Flower2,
  Home,
  Hotel,
  Mic,
  Palmtree,
  PartyPopper,
  Plus,
  Presentation,
  Sofa,
  Sun,
  Tent,
  Trash2,
  Trees,
  UtensilsCrossed,
  Warehouse,
  X,
} from "lucide-react";
import { floorMaterials, wallMaterials } from "../../catalog/materials";
import { EDGE_TYPES, type EdgeType, type Obstacle, type Opening, type Space } from "../../editor/domain/scene";
import { formatAreaM2, formatLengthM } from "../../editor/domain/units";
import { area } from "../../editor/geometry/polygon";
import { edgeLength, outlineVecs, validateSpace } from "../../editor/geometry/space";
import { PlanPreview } from "../../editor/plan2d/PlanPreview";
import { Button, ChoiceCard, cn, IconButton, Input, NumberInput, Segmented, Select } from "../../ui";
import { FormError } from "../auth/AuthLayout";
import {
  applyEvent,
  applyPlace,
  applyPreset,
  buildSpace,
  checkStep,
  defaultProjectName,
  isOutdoor,
  newObstacle,
  placeOpening,
  TOTAL_STEPS,
  type Draft,
  type SizePreset,
  type SlopeDir,
} from "./draft";
import { EDGE_TYPE_LABELS, EVENTS, OBSTACLE_DEFAULTS, OPENING_DEFAULTS, PLACES, placeOf, SEATINGS, SHAPES, type SpaceType } from "./options";

export const STEP_TITLES = [
  "Что за место?",
  "Что за событие?",
  "Какой формы пространство?",
  "Какие размеры?",
  "Пол или покрытие",
  "Стены и границы",
  "Проёмы и особенности",
  "Гости и название",
] as const;

export interface WizardProps {
  mode: "create" | "edit";
  draft: Draft;
  onChange: (d: Draft) => void;
  onFinish: (d: Draft) => Promise<string | null>;
  onCancel: () => void;
  /** Сообщение о конфликте с объектами проекта (режим edit). */
  externalError?: string | null;
}

const FIRST_EDIT_STEP = 3;
const LAST_EDIT_STEP = 7;

export function Wizard({ mode, draft: d, onChange, onFinish, onCancel, externalError }: WizardProps) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [highlightEdge, setHighlightEdge] = useState<number | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const first = mode === "edit" ? FIRST_EDIT_STEP : 1;
  const last = mode === "edit" ? LAST_EDIT_STEP : TOTAL_STEPS;
  const step = Math.min(Math.max(d.step, first), last);
  const set = (patch: Partial<Draft> | ((x: Draft) => Draft)) => onChange(typeof patch === "function" ? patch(d) : { ...d, ...patch });

  useEffect(() => {
    setError(null);
    headingRef.current?.focus();
  }, [step]);

  const space = useMemo<Space | null>(() => {
    if (!d.placeType) return null;
    try {
      return buildSpace(d);
    } catch {
      return null;
    }
  }, [d]);
  const issues = useMemo(() => (space ? validateSpace(space) : []), [space]);
  const badIds = useMemo(() => {
    const ids = new Set<string>();
    for (const i of issues) {
      const m = /^space\.(openings|obstacles)\.(\d+)/.exec(i.path);
      if (m && space) {
        const list = m[1] === "openings" ? space.openings : space.obstacles;
        const it = list[Number(m[2])];
        if (it) ids.add(it.id);
      }
    }
    return ids;
  }, [issues, space]);

  const optional = step !== 1 && step !== 4 && step !== 8;

  async function next() {
    const c = checkStep(d, step);
    if (!c.ok) {
      setError(c.message ?? "Проверьте данные");
      return;
    }
    setError(null);
    if (step < last) {
      set({ step: step + 1 });
      return;
    }
    setBusy(true);
    try {
      const msg = await onFinish(d);
      if (msg) setError(msg);
    } finally {
      setBusy(false);
    }
  }

  function skip() {
    setError(null);
    set({ step: step + 1 });
  }

  const total = last - first + 1;
  const index = step - first + 1;
  const title = mode === "edit" ? "Изменить пространство" : "Новое пространство";

  return (
    <div className="flex min-h-[calc(100dvh-64px)] flex-col">
      <div className="border-b border-border bg-surface">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-4 py-3 md:px-6">
          <div className="flex items-center gap-2">
            <IconButton label="Закрыть" icon={<X className="size-5" />} onClick={onCancel} />
            <span className="text-base font-medium">{title}</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="tabular text-sm text-muted">
              Шаг {index} из {total}
            </span>
            <div className="hidden h-1.5 w-40 overflow-hidden rounded-full bg-surface-2 sm:block" role="progressbar" aria-label="Прогресс" aria-valuemin={1} aria-valuemax={total} aria-valuenow={index}>
              <div className="h-full bg-accent transition-[width] duration-200" style={{ width: `${(index / total) * 100}%` }} />
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto grid w-full max-w-[1200px] flex-1 gap-8 px-4 py-8 md:px-6 lg:grid-cols-[minmax(0,1fr)_420px]">
        <section aria-labelledby="step-title" className="flex min-w-0 flex-col gap-6">
          <h1 id="step-title" ref={headingRef} tabIndex={-1} className="text-xl font-semibold outline-none">
            {STEP_TITLES[step - 1]}
          </h1>
          <FormError message={error ?? externalError ?? null} />
          {step === 1 ? <StepPlace d={d} set={set} /> : null}
          {step === 2 ? <StepEvent d={d} set={set} /> : null}
          {step === 3 ? <StepShape d={d} set={set} /> : null}
          {step === 4 ? <StepSize d={d} set={set} /> : null}
          {step === 5 ? <StepFloor d={d} set={set} /> : null}
          {step === 6 ? <StepWalls d={d} set={set} space={space} onHighlight={setHighlightEdge} /> : null}
          {step === 7 && space ? <StepFeatures d={d} set={set} space={space} issues={issues} onHighlight={setHighlightEdge} /> : null}
          {step === 8 ? <StepGuests d={d} set={set} /> : null}

          <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
            <Button onClick={() => (step > first ? set({ step: step - 1 }) : onCancel())}>{step > first ? "← Назад" : "Отмена"}</Button>
            <div className="flex gap-2">
              {optional && mode === "create" ? (
                <Button variant="ghost" onClick={skip}>
                  Пропустить
                </Button>
              ) : null}
              <Button variant="primary" onClick={next} loading={busy}>
                {step < last ? "Дальше →" : mode === "edit" ? "Сохранить изменения" : "Создать пространство"}
              </Button>
            </div>
          </div>
        </section>

        <aside aria-label="Превью плана" className={cn("order-first lg:order-none", !space && "hidden lg:block")}>
          <div className="sticky top-4 flex flex-col gap-3 rounded-card border border-border bg-surface p-4">
            {space ? (
              <>
                <PlanPreview space={space} highlightEdge={highlightEdge} badIds={badIds} className="aspect-square w-full" />
                <dl className="grid grid-cols-2 gap-2 text-sm">
                  <Fact label="Место" value={placeOf(space.type).label} />
                  <Fact label="Площадь" value={formatAreaM2(area(outlineVecs(space)))} testId="plan-area" />
                  {space.heightCm !== null ? <Fact label="Высота" value={formatLengthM(space.heightCm)} /> : <Fact label="Потолок" value="нет" />}
                  <Fact label="Проёмы / препятствия" value={`${space.openings.length} / ${space.obstacles.length}`} />
                </dl>
              </>
            ) : (
              <p className="flex aspect-square items-center justify-center text-center text-sm text-muted">Выберите место — здесь появится план</p>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

function Fact({ label, value, testId }: { label: string; value: string; testId?: string }) {
  return (
    <div className="rounded-control bg-surface-2 px-3 py-2">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="tabular font-medium" data-testid={testId}>
        {value}
      </dd>
    </div>
  );
}

type StepProps = { d: Draft; set: (p: Partial<Draft> | ((x: Draft) => Draft)) => void };

const PLACE_ICONS: Partial<Record<SpaceType, ReactNode>> = {
  room: <Sofa />,
  studio: <Home />,
  yard: <Trees />,
  garden: <Flower2 />,
  terrace: <Sun />,
  roof: <Building2 />,
  banquet_hall: <Castle />,
  restaurant: <UtensilsCrossed />,
  hotel_lobby: <Hotel />,
  conference_hall: <Presentation />,
  office: <Armchair />,
  beach: <Palmtree />,
  park: <Trees />,
  pavilion: <Tent />,
  custom: <Warehouse />,
};

function Icon({ children }: { children: ReactNode }) {
  return <span className="text-muted [&>svg]:size-8">{children}</span>;
}

function StepPlace({ d, set }: StepProps) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5" role="group" aria-label="Тип места">
      {PLACES.map((p) => (
        <ChoiceCard
          key={p.value}
          title={p.label}
          description={p.kind === "outdoor" ? "На улице" : "Помещение"}
          image={<Icon>{PLACE_ICONS[p.value]}</Icon>}
          selected={d.placeType === p.value}
          onSelect={() => set((x) => applyPlace(x, p.value))}
        />
      ))}
    </div>
  );
}

function StepEvent({ d, set }: StepProps) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5" role="group" aria-label="Событие">
      {EVENTS.map((e) => (
        <ChoiceCard
          key={e.value}
          title={e.label}
          image={<Icon>{e.value === "conference" ? <Mic /> : <PartyPopper />}</Icon>}
          selected={d.eventType === e.value}
          onSelect={() => set((x) => applyEvent(x, e.value))}
        />
      ))}
    </div>
  );
}

function StepShape({ d, set }: StepProps) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" role="group" aria-label="Форма">
      {SHAPES.map((s) => (
        <ChoiceCard key={s.value} title={s.label} image={<ShapeIcon shape={s.value} />} selected={d.shape === s.value} onSelect={() => set({ shape: s.value })} />
      ))}
    </div>
  );
}

function ShapeIcon({ shape }: { shape: Draft["shape"] }) {
  const common = { fill: "var(--surface)", stroke: "var(--text-muted)", strokeWidth: 3 };
  return (
    <svg viewBox="0 0 100 80" className="h-16 w-20" aria-hidden>
      {shape === "rect" ? <rect x="10" y="10" width="80" height="60" {...common} /> : null}
      {shape === "l" ? <polygon points="10,10 90,10 90,45 55,45 55,70 10,70" {...common} /> : null}
      {shape === "circle" ? <circle cx="50" cy="40" r="32" {...common} /> : null}
      {shape === "polygon" ? <polygon points="15,15 80,10 92,55 50,72 10,55" {...common} /> : null}
    </svg>
  );
}

const m = (cm: number) => Math.round(cm) / 100;
const cm = (mValue: number | null) => (mValue === null ? 0 : Math.round(mValue * 100));

function StepSize({ d, set }: StepProps) {
  const place = d.placeType ? placeOf(d.placeType) : null;
  const outdoor = isOutdoor(d);
  const presetLabel = (k: "s" | "m" | "l") => {
    const p = place?.presets[k];
    return p ? `${m(p[0])} × ${m(p[1])} м` : "";
  };
  return (
    <div className="flex flex-col gap-6">
      {(d.shape === "rect" || d.shape === "l") && place ? (
        <Segmented<SizePreset>
          label="Готовые размеры"
          value={d.sizePreset}
          onChange={(v) => set((x) => applyPreset(x, v))}
          options={[
            { value: "s", label: `Малое ${presetLabel("s")}` },
            { value: "m", label: `Среднее ${presetLabel("m")}` },
            { value: "l", label: `Большое ${presetLabel("l")}` },
            { value: "custom", label: "Свои" },
          ]}
        />
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        {d.shape === "rect" || d.shape === "l" ? (
          <>
            <NumberInput label="Длина (по горизонтали плана)" unit="м" decimals={2} min={1} max={100} value={m(d.widthCm)} onChange={(v) => set({ widthCm: cm(v), sizePreset: "custom" })} />
            <NumberInput label="Ширина (по вертикали плана)" unit="м" decimals={2} min={1} max={100} value={m(d.depthCm)} onChange={(v) => set({ depthCm: cm(v), sizePreset: "custom" })} />
          </>
        ) : null}
        {d.shape === "l" ? (
          <>
            <NumberInput label="Вырез: длина" unit="м" decimals={2} min={0.5} max={99} value={m(d.cutWidthCm)} onChange={(v) => set({ cutWidthCm: cm(v) })} hint="Вырез — в правом нижнем углу плана" />
            <NumberInput label="Вырез: ширина" unit="м" decimals={2} min={0.5} max={99} value={m(d.cutDepthCm)} onChange={(v) => set({ cutDepthCm: cm(v) })} />
          </>
        ) : null}
        {d.shape === "circle" ? <NumberInput label="Диаметр" unit="м" decimals={2} min={1} max={100} value={m(d.diameterCm)} onChange={(v) => set({ diameterCm: cm(v) })} /> : null}
        {!outdoor ? <NumberInput label="Высота потолка" unit="м" decimals={2} min={2.2} max={15} value={m(d.heightCm)} onChange={(v) => set({ heightCm: cm(v) })} /> : null}
      </div>

      {d.shape === "polygon" ? <PointsEditor d={d} set={set} /> : null}
    </div>
  );
}

function PointsEditor({ d, set }: StepProps) {
  const update = (i: number, axis: 0 | 1, v: number | null) =>
    set((x) => ({ ...x, points: x.points.map((p, j) => (j === i ? (axis === 0 ? [cm(v), p[1]] : [p[0], cm(v)]) : p)) as Array<[number, number]> }));
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">Вершины по порядку обхода, в метрах от левого верхнего угла. От 3 до 32 точек; стороны не должны пересекаться.</p>
      <ol className="flex flex-col gap-2">
        {d.points.map((p, i) => (
          <li key={i} className="grid grid-cols-[2rem_1fr_1fr_auto] items-end gap-2">
            <span className="pb-2.5 text-sm text-muted">{i + 1}.</span>
            <NumberInput label={`Точка ${i + 1}: X`} unit="м" decimals={2} min={0} max={100} value={m(p[0])} onChange={(v) => update(i, 0, v)} />
            <NumberInput label={`Точка ${i + 1}: Y`} unit="м" decimals={2} min={0} max={100} value={m(p[1])} onChange={(v) => update(i, 1, v)} />
            <IconButton
              label={`Удалить точку ${i + 1}`}
              icon={<Trash2 className="size-4" />}
              disabled={d.points.length <= 3}
              onClick={() => set((x) => ({ ...x, points: x.points.filter((_, j) => j !== i) }))}
            />
          </li>
        ))}
      </ol>
      <div>
        <Button
          icon={<Plus className="size-4" />}
          disabled={d.points.length >= 32}
          onClick={() =>
            set((x) => {
              const a = x.points[x.points.length - 1]!;
              const b = x.points[0]!;
              return { ...x, points: [...x.points, [Math.round((a[0] + b[0]) / 2), Math.round((a[1] + b[1]) / 2)] as [number, number]] };
            })
          }
        >
          Добавить точку
        </Button>
      </div>
    </div>
  );
}

function Swatch({ color }: { color: string }) {
  return <span aria-hidden className="block h-full w-full" style={{ background: color }} />;
}

function StepFloor({ d, set }: StepProps) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4" role="group" aria-label="Покрытие">
      {floorMaterials(isOutdoor(d)).map((mat) => (
        <ChoiceCard key={mat.id} title={mat.nameRu} image={<Swatch color={mat.color} />} selected={d.floorMaterial === mat.id} onSelect={() => set({ floorMaterial: mat.id })} />
      ))}
    </div>
  );
}

function edgeOptions(space: Space) {
  return space.outline.map((_, i) => ({ value: String(i), label: `Сторона ${i + 1} · ${formatLengthM(edgeLength(space, i))}` }));
}

function StepWalls({ d, set, space, onHighlight }: StepProps & { space: Space | null; onHighlight: (e: number | null) => void }) {
  const outdoor = isOutdoor(d);
  const types: EdgeType[] = outdoor ? [...EDGE_TYPES] : ["wall", "open"];
  return (
    <div className="flex flex-col gap-6">
      {!outdoor ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" role="group" aria-label="Отделка стен">
          {wallMaterials.map((mat) => (
            <ChoiceCard key={mat.id} title={mat.nameRu} image={<Swatch color={mat.color} />} selected={d.wallMaterial === mat.id} onSelect={() => set({ wallMaterial: mat.id })} />
          ))}
        </div>
      ) : (
        <Segmented<EdgeType>
          label="Граница участка"
          value={d.boundary}
          onChange={(v) => set({ boundary: v, edgeOverrides: {} })}
          options={(["fence", "hedge", "open"] as const).map((t) => ({ value: t, label: EDGE_TYPE_LABELS[t] }))}
        />
      )}
      {space && space.outline.length <= 12 ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">Отдельные стороны</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {space.outline.map((_, i) => (
              <div key={i} onMouseEnter={() => onHighlight(i)} onMouseLeave={() => onHighlight(null)} onFocus={() => onHighlight(i)} onBlur={() => onHighlight(null)}>
                <Select
                  label={`Сторона ${i + 1} · ${formatLengthM(edgeLength(space, i))}`}
                  value={space.edges[i]!.type}
                  onChange={(e) => set((x) => ({ ...x, edgeOverrides: { ...x.edgeOverrides, [i]: e.target.value as EdgeType } }))}
                  options={types.map((t) => ({ value: t, label: EDGE_TYPE_LABELS[t] }))}
                />
              </div>
            ))}
          </div>
        </fieldset>
      ) : null}
    </div>
  );
}

function StepFeatures({ d, set, space, issues, onHighlight }: StepProps & { space: Space; issues: ReturnType<typeof validateSpace>; onHighlight: (e: number | null) => void }) {
  const outdoor = isOutdoor(d);
  const edges = edgeOptions(space);
  const firstUsable = space.edges.findIndex((e) => e.type !== "open");
  const issueFor = (kind: "openings" | "obstacles", i: number) => issues.find((x) => x.path === `space.${kind}.${i}`)?.message;
  const bb = outlineVecs(space).reduce((a, p) => ({ x: Math.max(a.x, p[0]), z: Math.max(a.z, p[1]) }), { x: 0, z: 0 });

  const setOpening = (i: number, patch: Partial<Opening>) => set((x) => ({ ...x, openings: x.openings.map((o, j) => (j === i ? { ...o, ...patch } : o)) }));
  const setObstacle = (i: number, patch: Partial<Obstacle>) => set((x) => ({ ...x, obstacles: x.obstacles.map((o, j) => (j === i ? { ...o, ...patch } : o)) }));

  const openingKinds: Array<Opening["kind"]> = outdoor ? ["arch"] : ["door", "window", "arch"];
  const [noRoom, setNoRoom] = useState<string | null>(null);
  const obstacleKinds = (Object.keys(OBSTACLE_DEFAULTS) as Array<Obstacle["kind"]>).filter((k) => outdoor || !OBSTACLE_DEFAULTS[k].outdoorOnly);

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <h2 className="text-md font-semibold">{outdoor ? "Проходы и калитки" : "Двери, окна, арки"}</h2>
        {firstUsable < 0 ? <p className="text-sm text-muted">У площадки нет стен или ограды — проёмы не нужны.</p> : null}
        {d.openings.map((o, i) => (
          <div key={o.id} className={cn("flex flex-col gap-3 rounded-card border p-3", issueFor("openings", i) ? "border-danger" : "border-border")} onMouseEnter={() => onHighlight(o.edge)} onMouseLeave={() => onHighlight(null)}>
            <div className="flex items-center justify-between">
              <span className="font-medium">
                {OPENING_DEFAULTS[o.kind].label} {i + 1}
              </span>
              <IconButton label={`Удалить: ${OPENING_DEFAULTS[o.kind].label} ${i + 1}`} icon={<Trash2 className="size-4" />} size="sm" onClick={() => set((x) => ({ ...x, openings: x.openings.filter((_, j) => j !== i) }))} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Select label="Сторона" value={String(o.edge)} options={edges} onChange={(e) => setOpening(i, { edge: Number(e.target.value), offsetCm: 0 })} />
              <NumberInput label="Отступ от начала стороны" unit="м" decimals={2} min={0} max={100} value={m(o.offsetCm)} onChange={(v) => setOpening(i, { offsetCm: cm(v) })} />
              <NumberInput label="Ширина" unit="м" decimals={2} min={0.3} max={6} value={m(o.widthCm)} onChange={(v) => setOpening(i, { widthCm: cm(v) })} />
              <NumberInput label="Высота" unit="м" decimals={2} min={0.3} max={6} value={m(o.heightCm)} onChange={(v) => setOpening(i, { heightCm: cm(v) })} />
              {o.kind === "window" ? <NumberInput label="Подоконник от пола" unit="м" decimals={2} min={0} max={2} value={m(o.sillCm)} onChange={(v) => setOpening(i, { sillCm: cm(v) })} /> : null}
            </div>
            {issueFor("openings", i) ? (
              <p role="alert" className="text-sm text-danger">
                {issueFor("openings", i)}
              </p>
            ) : null}
          </div>
        ))}
        {noRoom ? (
          <p role="alert" className="text-sm text-danger">
            {noRoom}
          </p>
        ) : null}
        {firstUsable >= 0 ? (
          <div className="flex flex-wrap gap-2">
            {openingKinds.map((k) => (
              <Button
                key={k}
                icon={<Plus className="size-4" />}
                onClick={() => {
                  const o = placeOpening(space, k);
                  if (o) set((x) => ({ ...x, openings: [...x.openings, o] }));
                  else setNoRoom(`${OPENING_DEFAULTS[k].label}: на сторонах не осталось свободного места`);
                }}
              >
                {OPENING_DEFAULTS[k].label}
              </Button>
            ))}
          </div>
        ) : null}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-md font-semibold">Колонны, деревья и другие препятствия</h2>
        {d.obstacles.map((o, i) => (
          <div key={o.id} className={cn("flex flex-col gap-3 rounded-card border p-3", issueFor("obstacles", i) ? "border-danger" : "border-border")}>
            <div className="flex items-center justify-between">
              <span className="font-medium">
                {OBSTACLE_DEFAULTS[o.kind].label} {i + 1}
              </span>
              <IconButton label={`Удалить: ${OBSTACLE_DEFAULTS[o.kind].label} ${i + 1}`} icon={<Trash2 className="size-4" />} size="sm" onClick={() => set((x) => ({ ...x, obstacles: x.obstacles.filter((_, j) => j !== i) }))} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <NumberInput label="Центр: X от левого края" unit="м" decimals={2} min={0} max={100} value={m(o.xCm)} onChange={(v) => setObstacle(i, { xCm: cm(v) })} />
              <NumberInput label="Центр: Y от верхнего края" unit="м" decimals={2} min={0} max={100} value={m(o.zCm)} onChange={(v) => setObstacle(i, { zCm: cm(v) })} />
              <NumberInput label={o.shape === "round" ? "Диаметр" : "Длина"} unit="м" decimals={2} min={0.1} max={50} value={m(o.widthCm)} onChange={(v) => setObstacle(i, o.shape === "round" ? { widthCm: cm(v), depthCm: cm(v) } : { widthCm: cm(v) })} />
              {o.shape === "rect" ? <NumberInput label="Ширина" unit="м" decimals={2} min={0.1} max={50} value={m(o.depthCm)} onChange={(v) => setObstacle(i, { depthCm: cm(v) })} /> : null}
            </div>
            {issueFor("obstacles", i) ? (
              <p role="alert" className="text-sm text-danger">
                {issueFor("obstacles", i)}
              </p>
            ) : null}
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          {obstacleKinds.map((k) => (
            <Button key={k} icon={<Plus className="size-4" />} onClick={() => set((x) => ({ ...x, obstacles: [...x.obstacles, newObstacle(k, bb.x / 2, bb.z / 2)] }))}>
              {OBSTACLE_DEFAULTS[k].label}
            </Button>
          ))}
        </div>
      </section>

      {outdoor ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-md font-semibold">Перепад высот</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Земля поднимается"
              value={d.slopeDir}
              onChange={(e) => set({ slopeDir: e.target.value as SlopeDir })}
              options={[
                { value: "none", label: "Ровный участок" },
                { value: "north", label: "К верхней стороне плана" },
                { value: "south", label: "К нижней стороне плана" },
                { value: "west", label: "К левой стороне плана" },
                { value: "east", label: "К правой стороне плана" },
              ]}
            />
            {d.slopeDir !== "none" ? <NumberInput label="На сколько" unit="см" min={1} max={200} value={d.slopeCm || null} onChange={(v) => set({ slopeCm: v ?? 0 })} hint="От 1 до 200 см" /> : null}
          </div>
        </section>
      ) : null}
    </div>
  );
}

function StepGuests({ d, set }: StepProps) {
  useEffect(() => {
    if (!d.name) set({ name: defaultProjectName(d) });
    // Название по умолчанию подставляется один раз при входе на шаг.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="grid max-w-xl gap-4">
      <NumberInput label="Сколько гостей" min={1} max={2000} required={false} value={d.guests} onChange={(v) => set({ guests: v })} hint="Необязательно. Нужно для расчёта столов и стульев" />
      <Select label="Формат" value={d.seating} options={[...SEATINGS]} onChange={(e) => set({ seating: e.target.value as Draft["seating"] })} />
      <Input label="Дата мероприятия" type="date" value={d.eventDate ?? ""} onChange={(e) => set({ eventDate: e.target.value || null })} hint="Необязательно. Бот напомнит о ней заранее" />
      <Input label="Название проекта" value={d.name} maxLength={100} onChange={(e) => set({ name: e.target.value })} />
    </div>
  );
}
