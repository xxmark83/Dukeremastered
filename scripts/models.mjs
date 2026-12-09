import * as T from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { alien, weapon } from "../src/world.ts";
import { writeFile, mkdir } from "node:fs/promises";
// GLTFExporter uses FileReader even when it only writes binary data.
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend?.();
  }
};
const exporter = new GLTFExporter();
await mkdir("public/models", { recursive: true });
async function save(name, object) {
  await writeFile(
    "public/models/" + name + ".glb",
    new Uint8Array(
      await exporter.parseAsync(object, { binary: true, onlyVisible: false }),
    ),
  );
}
const actor = alien();
actor.g.updateMatrixWorld();
const bones = new T.Skeleton([
  new T.Bone(),
  new T.Bone(),
  new T.Bone(),
  new T.Bone(),
]);
const [root, left, right, head] = bones.bones;
root.name = "Pelvis";
left.name = "LegL";
right.name = "LegR";
head.name = "Head";
root.add(left, right, head);
left.position.copy(actor.legs[0].position);
right.position.copy(actor.legs[1].position);
head.position.set(0, 2.04, 0.04);
const byMat = new Map();
actor.g.traverse((o) => {
  if (!o.isMesh) return;
  const geo = o.geometry.clone().applyMatrix4(o.matrixWorld);
  const joint = actor.legs[0].getObjectById(o.id)
    ? 1
    : actor.legs[1].getObjectById(o.id)
      ? 2
      : o.position.y > 1.99
        ? 3
        : 0;
  const n = geo.attributes.position.count,
    indices = new Uint16Array(n * 4),
    weights = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    indices[i * 4] = joint;
    weights[i * 4] = 1;
  }
  geo.setAttribute("skinIndex", new T.Uint16BufferAttribute(indices, 4));
  geo.setAttribute("skinWeight", new T.Float32BufferAttribute(weights, 4));
  const arr = byMat.get(o.material) || [];
  arr.push(geo);
  byMat.set(o.material, arr);
});
const groups = [...byMat.values()].map((g) => mergeGeometries(g));
const skin = new T.SkinnedMesh(mergeGeometries(groups, true), [
  ...byMat.keys(),
]);
skin.name = "ArmoredTrooper";
skin.add(root);
skin.bind(bones);
await save("trooper", skin);
const pistol = weapon();
pistol.g.name = "ServicePistol";
await save("pistol", pistol.g);
