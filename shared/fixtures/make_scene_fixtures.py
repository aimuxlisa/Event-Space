"""Генератор общих примеров документа сцены (TASKS 4.1).

    python shared/fixtures/make_scene_fixtures.py

valid/*.json — документ обязан приниматься и сайтом (Zod), и сервером (Pydantic).
invalid/*.json — обязан отклоняться обоими; в каждом ровно одна ошибка, имя файла её называет.
"""

import copy
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent / "scene"


def item(id_: str, catalog: str, x: float, z: float, **kw: object) -> dict:
    base = {
        "id": id_, "catalogId": catalog, "assetVersion": 1, "xCm": x, "zCm": z, "yCm": 0, "rotationDeg": 0,
        "scale": 1, "mount": "floor", "supportId": None, "wallEdge": None, "materials": {},
        "layerId": "furniture", "groupId": None, "light": None, "span": None,
    }  # fmt: skip
    base.update(kw)
    return base


BANQUET = {
    "schemaVersion": 1,
    "space": {
        "kind": "indoor",
        "type": "banquet_hall",
        "outline": [[0, 0], [2400, 0], [2400, 1600], [0, 1600]],
        "heightCm": 450,
        "edges": [{"type": "wall", "materialId": "paint_white"} for _ in range(4)],
        "floor": {"materialId": "parquet_oak"},
        "openings": [
            {"id": "o1", "kind": "door", "edge": 0, "offsetCm": 300, "widthCm": 180, "heightCm": 250, "sillCm": 0},
            {"id": "o2", "kind": "window", "edge": 1, "offsetCm": 400, "widthCm": 200, "heightCm": 180, "sillCm": 90},
        ],
        "obstacles": [
            {"id": "b1", "kind": "column", "shape": "round", "xCm": 600, "zCm": 800, "widthCm": 40, "depthCm": 40, "heightCm": None, "rotationDeg": 0},
        ],
        "terrain": None,
    },
    "items": [
        item("t1", "table_round_8", 900, 700, materials={"cloth": "fabric_blush"}, groupId="g1"),
        item("c1", "chair_banquet", 900, 590.5, rotationDeg=180, groupId="g1"),
        item("v1", "vase_small", 900, 700, yCm=76, mount="surface", supportId="t1", layerId="decor"),
        item("w1", "mirror_wall", 2390, 800, yCm=120, rotationDeg=270, mount="wall", wallEdge=1, layerId="decor"),
        item("l1", "chandelier", 1200, 800, yCm=330, mount="ceiling", layerId="light", light={"on": True, "color": "#FFE2B8", "intensity": 2.5}),
        item("r1", "rug_round", 900, 700, mount="covering"),
        item(
            "s1", "garland_lights", 0, 0, mount="span", layerId="light",
            span={"a": {"kind": "point", "xCm": 10, "zCm": 400, "yCm": 300}, "b": {"kind": "item", "itemId": "t1"}, "sagCm": 40},
        ),  # fmt: skip
    ],
    "layers": [
        {"id": "furniture", "name": "Мебель", "visible": True, "locked": False},
        {"id": "decor", "name": "Декор", "visible": True, "locked": False},
        {"id": "light", "name": "Свет", "visible": True, "locked": True},
    ],
    "groups": [{"id": "g1", "name": "Стол 1"}],
    "environment": {"timeOfDay": 19.5, "preset": "evening"},
    "event": {"guests": 150, "seating": "banquet"},
}

YARD = {
    "schemaVersion": 1,
    "space": {
        "kind": "outdoor",
        "type": "yard",
        "outline": [[0, 0], [1500, 0], [1500, 1000], [0, 1000]],
        "heightCm": None,
        "edges": [
            {"type": "fence", "materialId": "fence_wood"},
            {"type": "hedge", "materialId": None},
            {"type": "open", "materialId": None},
            {"type": "fence", "materialId": "fence_wood"},
        ],
        "floor": {"materialId": "grass"},
        "openings": [{"id": "gate", "kind": "arch", "edge": 0, "offsetCm": 600, "widthCm": 200, "heightCm": 220, "sillCm": 0}],
        "obstacles": [
            {"id": "tree1", "kind": "tree", "shape": "round", "xCm": 300, "zCm": 300, "widthCm": 120, "depthCm": 120, "heightCm": 600, "rotationDeg": 0},
            {"id": "pool1", "kind": "pool", "shape": "rect", "xCm": 1100, "zCm": 600, "widthCm": 400, "depthCm": 300, "heightCm": None, "rotationDeg": 15.5},
        ],
        "terrain": {"stepCm": 100, "heights": [[0] * 16 for _ in range(11)]},
    },
    "items": [item("arch1", "arch_flower", 750, 500, layerId="main")],
    "layers": [{"id": "main", "name": "Основной", "visible": True, "locked": False}],
    "groups": [],
    "environment": {"timeOfDay": 13, "preset": "day"},
    "event": {"guests": 40, "seating": "buffet"},
}

L_ROOM = {
    "schemaVersion": 1,
    "space": {
        "kind": "indoor",
        "type": "room",
        "outline": [[0, 0], [600, 0], [600, 300], [300, 300], [300, 500], [0, 500]],
        "heightCm": 270,
        "edges": [{"type": "wall", "materialId": None} for _ in range(6)],
        "floor": {"materialId": "laminate_light"},
        "openings": [],
        "obstacles": [],
        "terrain": None,
    },
    "items": [],
    "layers": [{"id": "main", "name": "Основной", "visible": True, "locked": False}],
    "groups": [],
    "environment": {"timeOfDay": 0, "preset": "night"},
    "event": {"guests": None, "seating": "none"},
}


def mutate(base: dict, fn) -> dict:  # type: ignore[no-untyped-def]
    doc = copy.deepcopy(base)
    fn(doc)
    return doc


def setp(path: str, value: object):  # type: ignore[no-untyped-def]
    def f(doc: dict) -> None:
        keys = [int(k) if k.isdigit() else k for k in path.split(".")]
        cur = doc
        for k in keys[:-1]:
            cur = cur[k]
        cur[keys[-1]] = value

    return f


def delp(path: str):  # type: ignore[no-untyped-def]
    def f(doc: dict) -> None:
        keys = [int(k) if k.isdigit() else k for k in path.split(".")]
        cur = doc
        for k in keys[:-1]:
            cur = cur[k]
        del cur[keys[-1]]

    return f


INVALID = {
    "schema-version-2": (BANQUET, setp("schemaVersion", 2)),
    "unknown-top-field": (BANQUET, setp("camera", {"x": 1})),
    "unknown-item-field": (BANQUET, setp("items.0.selected", True)),
    "missing-layers": (BANQUET, delp("layers")),
    "no-layers": (BANQUET, setp("layers", [])),
    "outline-two-points": (L_ROOM, setp("space.outline", [[0, 0], [100, 0]])),
    "outline-fractional": (L_ROOM, setp("space.outline.1", [600.5, 0])),
    "outline-negative": (L_ROOM, setp("space.outline.0", [-1, 0])),
    "outline-string-number": (L_ROOM, setp("space.outline.1", ["600", 0])),
    "edges-count-mismatch": (L_ROOM, setp("space.edges", [{"type": "wall", "materialId": None}] * 5)),
    "indoor-without-height": (BANQUET, setp("space.heightCm", None)),
    "outdoor-with-height": (YARD, setp("space.heightCm", 300)),
    "indoor-with-terrain": (L_ROOM, setp("space.terrain", {"stepCm": 100, "heights": [[0, 0], [0, 0]]})),
    "height-too-low": (BANQUET, setp("space.heightCm", 219)),
    "edge-type-unknown": (BANQUET, setp("space.edges.0.type", "glass")),
    "opening-edge-missing": (BANQUET, setp("space.openings.0.edge", 4)),
    "opening-kind-unknown": (BANQUET, setp("space.openings.0.kind", "hatch")),
    "duplicate-ids": (BANQUET, setp("items.1.id", "t1")),
    "duplicate-id-across-kinds": (BANQUET, setp("space.obstacles.0.id", "o1")),
    "id-bad-chars": (BANQUET, setp("items.0.id", "стол 1")),
    "item-nan-like": (BANQUET, setp("items.0.xCm", "NaN")),
    "item-coord-too-far": (BANQUET, setp("items.0.xCm", 20000)),
    "item-rotation-360": (BANQUET, setp("items.0.rotationDeg", 360)),
    "item-scale-zero": (BANQUET, setp("items.0.scale", 0)),
    "item-mount-unknown": (BANQUET, setp("items.0.mount", "air")),
    "item-layer-missing": (BANQUET, setp("items.0.layerId", "nope")),
    "item-group-missing": (BANQUET, setp("items.0.groupId", "nope")),
    "support-missing": (BANQUET, setp("items.2.supportId", "nope")),
    "support-self": (BANQUET, setp("items.2.supportId", "v1")),
    "support-cycle": (BANQUET, lambda d: (d["items"][0].update(supportId="v1"))),
    "surface-without-support": (BANQUET, setp("items.2.supportId", None)),
    "wall-without-edge": (BANQUET, setp("items.3.wallEdge", None)),
    "wall-edge-on-floor-item": (BANQUET, setp("items.0.wallEdge", 0)),
    "span-missing": (BANQUET, setp("items.6.span", None)),
    "span-on-floor-item": (BANQUET, setp("items.0.span", {"a": {"kind": "point", "xCm": 0, "zCm": 0, "yCm": 0}, "b": {"kind": "point", "xCm": 1, "zCm": 1, "yCm": 1}, "sagCm": 0})),
    "span-anchor-missing": (BANQUET, setp("items.6.span.b.itemId", "nope")),
    "light-bad-color": (BANQUET, setp("items.4.light.color", "warm")),
    "too-many-materials": (BANQUET, setp("items.0.materials", {f"m{i}": "x" for i in range(17)})),
    "time-over-24": (BANQUET, setp("environment.timeOfDay", 25)),
    "guests-zero": (BANQUET, setp("event.guests", 0)),
    "guests-fractional": (BANQUET, setp("event.guests", 10.5)),
    "terrain-ragged": (YARD, setp("space.terrain.heights.1", [0] * 15)),
    "terrain-too-high": (YARD, setp("space.terrain.heights.0.0", 201)),
    "terrain-step-50": (YARD, setp("space.terrain.stepCm", 50)),
    "obstacle-too-small": (BANQUET, setp("space.obstacles.0.widthCm", 5)),
    "layer-name-blank": (BANQUET, setp("layers.0.name", "   ")),
    "bool-as-number": (BANQUET, setp("layers.0.visible", 1)),
}

VALID_EXTRA = {
    # 900.0 в JSON — то же число, что 900: принимают обе стороны.
    "banquet-float-integers": (BANQUET, setp("space.openings.0.offsetCm", 300.0)),
}


def write(path: Path, doc: dict) -> None:
    path.write_text(json.dumps(doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main() -> None:
    for sub in ("valid", "invalid"):
        (HERE / sub).mkdir(parents=True, exist_ok=True)
        for old in (HERE / sub).glob("*.json"):
            old.unlink()
    write(HERE / "valid" / "banquet-hall.json", BANQUET)
    write(HERE / "valid" / "yard-outdoor.json", YARD)
    write(HERE / "valid" / "l-shaped-room.json", L_ROOM)
    for name, (base, fn) in VALID_EXTRA.items():
        write(HERE / "valid" / f"{name}.json", mutate(base, fn))
    for name, (base, fn) in INVALID.items():
        write(HERE / "invalid" / f"{name}.json", mutate(base, fn))
    print(f"valid: {3 + len(VALID_EXTRA)}, invalid: {len(INVALID)}")


if __name__ == "__main__":
    main()
