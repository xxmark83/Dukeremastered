// Cache one complete build. Include both entry points and their lazy runtime dependencies.
import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";
const root = "dist",
  paths = [];
async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) await walk(full);
    else if (
      /\.(html|js|css|wasm|woff2?|webp|png|svg|glb|ktx2|webmanifest|txt)$/i.test(
        entry.name,
      ) &&
      entry.name !== "sw.js"
    )
      paths.push(relative(root, full));
  }
}
await walk(root);
paths.sort();
const worker = await readFile("scripts/worker.js", "utf8");
const h = createHash("sha256").update(worker);
for (const path of paths)
  h.update(path).update(await readFile(join(root, path)));
const version = h.digest("hex").slice(0, 20);
await writeFile(
  join(root, "sw.js"),
  worker
    .replace('"__CACHE__"', JSON.stringify("duke-remaster-" + version))
    .replace('"__ASSETS__"', JSON.stringify(paths.map((p) => "/" + p))),
);
console.log("Offline build", version, "·", paths.length, "assets");
