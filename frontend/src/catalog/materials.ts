/**
 * Материалы покрытий пола, стен и ограждений. Здесь — название и цвет для плана;
 * текстуры и PBR-параметры добавляются на этапе 10.
 */
export interface MaterialInfo {
  id: string;
  nameRu: string;
  /** Цвет на 2D-плане и в превью. */
  color: string;
  surface: "floor" | "wall" | "fence";
  outdoor?: boolean;
}

export const MATERIALS: readonly MaterialInfo[] = [
  { id: "laminate_light", nameRu: "Ламинат светлый", color: "#d8c3a0", surface: "floor" },
  { id: "parquet_oak", nameRu: "Паркет дуб", color: "#b98a5a", surface: "floor" },
  { id: "tile_white", nameRu: "Плитка светлая", color: "#e6e4df", surface: "floor" },
  { id: "marble_white", nameRu: "Мрамор белый", color: "#efede8", surface: "floor" },
  { id: "carpet_grey", nameRu: "Ковролин серый", color: "#9a9a9e", surface: "floor" },
  { id: "grass", nameRu: "Газон", color: "#8fbf6a", surface: "floor", outdoor: true },
  { id: "sand", nameRu: "Песок", color: "#e7d3a3", surface: "floor", outdoor: true },
  { id: "wood_deck", nameRu: "Деревянный настил", color: "#a7794d", surface: "floor", outdoor: true },
  { id: "paving_stone", nameRu: "Брусчатка", color: "#b3aea6", surface: "floor", outdoor: true },
  { id: "paint_white", nameRu: "Покраска белая", color: "#f4f3ef", surface: "wall" },
  { id: "wallpaper_light", nameRu: "Обои светлые", color: "#e9e1d3", surface: "wall" },
  { id: "panels_wood", nameRu: "Деревянные панели", color: "#a57c55", surface: "wall" },
  { id: "brick_red", nameRu: "Кирпич", color: "#a85a43", surface: "wall" },
  { id: "fence_wood", nameRu: "Деревянный забор", color: "#9b7b58", surface: "fence", outdoor: true },
];

export const materialById = new Map(MATERIALS.map((m) => [m.id, m]));
export const floorMaterials = (outdoor: boolean) => MATERIALS.filter((m) => m.surface === "floor" && (outdoor || !m.outdoor));
export const wallMaterials = MATERIALS.filter((m) => m.surface === "wall");
