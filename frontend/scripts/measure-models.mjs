// Габариты и число треугольников моделей public/models/*.glb → src/catalog/models.json
import { readdirSync, writeFileSync } from "node:fs";
import { NodeIO, getBounds } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptDecoder } from "meshoptimizer";

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder });
const out = {};
for (const f of readdirSync("public/models").filter((f) => f.endsWith(".glb")).sort()) {
  const doc = await io.read(`public/models/${f}`);
  const scene = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0];
  const { min, max } = getBounds(scene);
  let tris = 0;
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) tris += (p.getIndices()?.getCount() ?? p.getAttribute("POSITION").getCount()) / 3;
  const cm = (v) => Math.round(v * 1000) / 10;
  out[f.replace(".glb", "")] = { min: min.map(cm), max: max.map(cm), tris: Math.round(tris) };
}
writeFileSync("src/catalog/models.json", JSON.stringify(out, null, 1) + "\n");
console.log(Object.entries(out).map(([k, v]) => `${k} w${(v.max[0] - v.min[0]).toFixed(0)} h${(v.max[1] - v.min[1]).toFixed(0)} d${(v.max[2] - v.min[2]).toFixed(0)} t${v.tris}`).join("\n"));
