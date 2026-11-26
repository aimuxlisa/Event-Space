"""Схема документа сцены (SPEC §7) — серверная копия frontend/src/editor/domain/scene.ts.

Ограничения обязаны совпадать: это проверяют общие примеры shared/fixtures/scene
(tests/test_scene_schema.py и frontend/tests/unit/editor/scene.test.ts).
Сервер проверяет структуру и ссылки; геометрию проверяет редактор.
"""

from typing import Annotated, Literal

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, StringConstraints, field_validator, model_validator

SCHEMA_VERSION = 1
DOC_BYTES_MAX = 2 * 1024 * 1024

COORD_MIN, COORD_MAX = -1000, 11000
SIDE_MAX = 10_000
HEIGHT_MIN, HEIGHT_MAX = 220, 1500
OUTLINE_MIN, OUTLINE_MAX = 3, 32

SpaceType = Literal[
    "room", "studio", "yard", "garden", "terrace", "roof", "banquet_hall", "restaurant",
    "hotel_lobby", "conference_hall", "office", "beach", "park", "pavilion", "custom",
]  # fmt: skip
EdgeType = Literal["wall", "fence", "hedge", "open"]
Mount = Literal["floor", "wall", "ceiling", "surface", "covering", "span"]

Id = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]+$", min_length=1, max_length=64)]
MaterialId = Annotated[str, StringConstraints(min_length=1, max_length=64)]
Coord = Annotated[float, Field(ge=COORD_MIN, le=COORD_MAX, allow_inf_nan=False)]
Angle = Annotated[float, Field(ge=0, lt=360, allow_inf_nan=False)]
Name40 = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]


def _integral(v: object) -> object:
    # В JSON 900 и 900.0 — одно число (так считает и Zod); дробные значения отклоняются.
    if isinstance(v, float) and v.is_integer():
        return int(v)
    return v


def int_cm(lo: int, hi: int) -> type[int]:
    return Annotated[int, BeforeValidator(_integral), Field(ge=lo, le=hi, strict=True)]  # type: ignore[return-value]


class Strict(BaseModel):
    # strict: 1.0 вместо 1 и "5" вместо 5 не принимаются — как в Zod.
    model_config = ConfigDict(extra="forbid", strict=True)


class EdgeModel(Strict):
    type: EdgeType
    materialId: MaterialId | None


class Opening(Strict):
    id: Id
    kind: Literal["door", "window", "arch"]
    edge: int_cm(0, OUTLINE_MAX - 1)
    offsetCm: int_cm(0, SIDE_MAX)
    widthCm: int_cm(30, 600)
    heightCm: int_cm(30, 600)
    sillCm: int_cm(0, 200)


class Obstacle(Strict):
    id: Id
    kind: Literal["column", "pool", "flowerbed", "tree", "block"]
    shape: Literal["rect", "round"]
    xCm: Coord
    zCm: Coord
    widthCm: int_cm(10, 5000)
    depthCm: int_cm(10, 5000)
    heightCm: int_cm(1, 1500) | None
    rotationDeg: Angle


class Terrain(Strict):
    stepCm: Literal[100]
    heights: Annotated[list[Annotated[list[int_cm(-200, 200)], Field(min_length=2, max_length=101)]], Field(min_length=2, max_length=101)]


class PointAnchor(Strict):
    kind: Literal["point"]
    xCm: Coord
    zCm: Coord
    yCm: Annotated[float, Field(ge=0, le=HEIGHT_MAX, allow_inf_nan=False)]


class ItemAnchor(Strict):
    kind: Literal["item"]
    itemId: Id


Anchor = Annotated[PointAnchor | ItemAnchor, Field(discriminator="kind")]


class SpanModel(Strict):
    a: Anchor
    b: Anchor
    sagCm: Annotated[float, Field(ge=0, le=300, allow_inf_nan=False)]


class Light(Strict):
    on: bool
    color: Annotated[str, StringConstraints(pattern=r"^#[0-9a-fA-F]{6}$")]
    intensity: Annotated[float, Field(ge=0, le=10, allow_inf_nan=False)]


class Item(Strict):
    id: Id
    catalogId: Annotated[str, StringConstraints(min_length=1, max_length=80)]
    assetVersion: Annotated[int, BeforeValidator(_integral), Field(ge=1, strict=True)]
    xCm: Coord
    zCm: Coord
    yCm: Annotated[float, Field(ge=-300, le=HEIGHT_MAX, allow_inf_nan=False)]
    rotationDeg: Angle
    scale: Annotated[float, Field(ge=0.1, le=5, allow_inf_nan=False)]
    mount: Mount
    supportId: Id | None
    wallEdge: int_cm(0, OUTLINE_MAX - 1) | None
    materials: dict[Annotated[str, StringConstraints(min_length=1, max_length=32)], MaterialId]
    layerId: Id
    groupId: Id | None
    light: Light | None
    span: SpanModel | None

    @field_validator("materials")
    @classmethod
    def _materials_count(cls, v: dict[str, str]) -> dict[str, str]:
        if len(v) > 16:
            raise ValueError("Не больше 16 материалов")
        return v


class Layer(Strict):
    id: Id
    name: Name40
    visible: bool
    locked: bool


class Group(Strict):
    id: Id
    name: Name40


class Space(Strict):
    kind: Literal["indoor", "outdoor"]
    type: SpaceType
    outline: Annotated[list[tuple[int_cm(0, SIDE_MAX), int_cm(0, SIDE_MAX)]], Field(min_length=OUTLINE_MIN, max_length=OUTLINE_MAX)]
    heightCm: int_cm(HEIGHT_MIN, HEIGHT_MAX) | None
    edges: Annotated[list[EdgeModel], Field(min_length=OUTLINE_MIN, max_length=OUTLINE_MAX)]
    floor: "Floor"
    openings: Annotated[list[Opening], Field(max_length=64)]
    obstacles: Annotated[list[Obstacle], Field(max_length=100)]
    terrain: Terrain | None


class Floor(Strict):
    materialId: MaterialId


class Environment(Strict):
    timeOfDay: Annotated[float, Field(ge=0, le=24, allow_inf_nan=False)]
    preset: Literal["morning", "day", "evening", "night", "custom"]


class Event(Strict):
    guests: int_cm(1, 2000) | None
    seating: Literal["banquet", "buffet", "theater", "conference", "dance", "none"]


class SceneDoc(Strict):
    schemaVersion: Literal[1]
    space: Space
    items: Annotated[list[Item], Field(max_length=500)]
    layers: Annotated[list[Layer], Field(min_length=1, max_length=20)]
    groups: Annotated[list[Group], Field(max_length=200)]
    environment: Environment
    event: Event

    @model_validator(mode="after")
    def _references(self) -> "SceneDoc":
        issues = reference_issues(self)
        if issues:
            raise ValueError("; ".join(f"{'.'.join(map(str, p))}: {m}" for p, m in issues))
        return self


Space.model_rebuild()


def reference_issues(doc: SceneDoc) -> list[tuple[list[str | int], str]]:
    """Совпадает с referenceIssues во frontend/src/editor/domain/scene.ts."""
    out: list[tuple[list[str | int], str]] = []
    s = doc.space
    n = len(s.outline)
    if len(s.edges) != n:
        out.append((["space", "edges"], "Число границ должно совпадать с числом вершин контура"))
    if s.kind == "indoor" and s.heightCm is None:
        out.append((["space", "heightCm"], "У помещения должна быть высота"))
    if s.kind == "outdoor" and s.heightCm is not None:
        out.append((["space", "heightCm"], "У открытой площадки нет потолка"))
    if s.kind == "indoor" and s.terrain is not None:
        out.append((["space", "terrain"], "Рельеф бывает только у открытой площадки"))
    if s.terrain is not None:
        width = len(s.terrain.heights[0])
        if any(len(row) != width for row in s.terrain.heights):
            out.append((["space", "terrain", "heights"], "Строки рельефа разной длины"))
    for i, o in enumerate(s.openings):
        if o.edge >= n:
            out.append((["space", "openings", i, "edge"], "Проём ссылается на несуществующую границу"))

    seen: set[str] = set()

    def dup(value: str, path: list[str | int]) -> None:
        if value in seen:
            out.append((path, f"Идентификатор {value} повторяется"))
        seen.add(value)

    for i, o in enumerate(s.openings):
        dup(o.id, ["space", "openings", i, "id"])
    for i, ob in enumerate(s.obstacles):
        dup(ob.id, ["space", "obstacles", i, "id"])
    for i, it in enumerate(doc.items):
        dup(it.id, ["items", i, "id"])
    for i, la in enumerate(doc.layers):
        dup(la.id, ["layers", i, "id"])
    for i, g in enumerate(doc.groups):
        dup(g.id, ["groups", i, "id"])

    layers = {la.id for la in doc.layers}
    groups = {g.id for g in doc.groups}
    items = {it.id: it for it in doc.items}
    for i, it in enumerate(doc.items):
        if it.layerId not in layers:
            out.append((["items", i, "layerId"], "Нет такого слоя"))
        if it.groupId is not None and it.groupId not in groups:
            out.append((["items", i, "groupId"], "Нет такой группы"))
        if it.supportId is not None:
            if it.supportId == it.id:
                out.append((["items", i, "supportId"], "Объект не может стоять сам на себе"))
            elif it.supportId not in items:
                out.append((["items", i, "supportId"], "Нет объекта-опоры"))
        if it.mount == "surface" and it.supportId is None:
            out.append((["items", i, "supportId"], "Предмету на поверхности нужна опора"))
        if it.mount == "wall" and (it.wallEdge is None or it.wallEdge >= n):
            out.append((["items", i, "wallEdge"], "Настенному предмету нужна стена"))
        if it.mount != "wall" and it.wallEdge is not None:
            out.append((["items", i, "wallEdge"], "Стена указывается только у настенных предметов"))
        if (it.mount == "span") != (it.span is not None):
            out.append((["items", i, "span"], "Точки крепления есть только у гирлянд"))
        if it.span is not None:
            for end in ("a", "b"):
                a = getattr(it.span, end)
                if isinstance(a, ItemAnchor) and (a.itemId == it.id or a.itemId not in items):
                    out.append((["items", i, "span", end, "itemId"], "Нет объекта для крепления"))

    for i, it in enumerate(doc.items):
        visited = {it.id}
        cur = items.get(it.supportId) if it.supportId else None
        while cur is not None:
            if cur.id in visited:
                out.append((["items", i, "supportId"], "Опоры образуют цикл"))
                break
            visited.add(cur.id)
            cur = items.get(cur.supportId) if cur.supportId else None
    return out
