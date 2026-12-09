import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { weapon } from "../src/world.ts";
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
const pistol = weapon();
pistol.g.name = "ServicePistol";
await save("pistol", pistol.g);
