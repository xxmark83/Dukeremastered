import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { inspectGrp } from "../src/archive.ts";
import { buildMesh } from "../src/build-mesh.ts";
function group(names) {
  const b = new Uint8Array(16 + 16 * names.length + names.length);
  const v = new DataView(b.buffer);
  b.set(new TextEncoder().encode("KenSilverman"));
  v.setUint32(12, names.length, true);
  names.forEach((s, i) => {
    b.set(new TextEncoder().encode(s), 16 + i * 16);
    v.setUint32(28 + i * 16, 1, true);
  });
  return b;
}
test("local archive indexes episode one in numerical order", () => {
  assert.deepEqual(
    inspectGrp(group(["E1L2.MAP", "GAME.CON", "E1L1.MAP", "E2L1.MAP"])),
    ["E1L1.MAP", "E1L2.MAP"],
  );
});
test("rejects invalid headers, directories, entries, and unsupported game data", () => {
  for (const bad of [
    new Uint8Array(),
    group(["GAME.CON"]),
    group(["GAME.CON", "E1L1.MAP"]).slice(0, 20),
    group(["GAME.CON", "E1L1.MAP"]).slice(0, -1),
  ])
    assert.throws(() => inspectGrp(bad));
});
function sector(rings) {
  const rows = [];
  for (const ring of rings) {
    const first = rows.length;
    ring.forEach(([x, y], j) =>
      rows.push([
        x * 1024,
        y * 1024,
        first + ((j + 1) % ring.length),
        0,
        0,
        16384,
        -1,
        0,
        0,
        0,
        0,
        0,
        11,
        22,
        33,
        0,
        0,
      ]),
    );
  }
  return new Int32Array(rows.flat());
}
test("triangulates a sloped sector with a courtyard hole", () => {
  const r = sector([
    [
      [0, 0],
      [4, 0],
      [4, 4],
      [0, 4],
    ],
    [
      [1, 1],
      [1, 3],
      [3, 3],
      [3, 1],
    ],
  ]);
  for (let i = 0; i < 8; i++) r[i * 17 + 5] += r[i * 17] * 4;
  const mesh = buildMesh(r);
  let area = 0;
  for (let i = 0; i < mesh.length; i += 12) {
    if (mesh[i + 3] !== 33) continue;
    const [ax, ay, az, , bx, by, bz, , cx, cy, cz] = mesh.slice(i, i + 12);
    assert.equal(az, 1 + ax * 0.25);
    assert.equal(bz, 1 + bx * 0.25);
    assert.equal(cz, 1 + cx * 0.25);
    area += Math.abs((bx - ax) * (cy - ay) - (cx - ax) * (by - ay)) * 0.5;
  }
  assert.equal(area, 12);
});
test("open portals omit shared walls and invisible sectors emit no triangles", () => {
  const r = sector([
    [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
  ]);
  const whole = buildMesh(r);
  r[6] = 1;
  r[10] = r[16] = 16384;
  assert.equal(buildMesh(r).length, whole.length - 24);
  for (let i = 0; i < 4; i++) r[17 * i + 3] = -1;
  assert.equal(buildMesh(r).length, 0);
});
test("binary assets are valid WASM, GLB and KTX2 files", async () => {
  const wasm = await readFile("public/engine/eduke32.wasm");
  assert.ok(WebAssembly.validate(wasm));
  for (const name of ["pistol", "trooper"]) {
    const glb = await readFile("public/models/" + name + ".glb");
    assert.equal(glb.toString("ascii", 0, 4), "glTF");
    assert.equal(glb.readUInt32LE(8), glb.length);
    const doc = JSON.parse(glb.toString("utf8", 20, 20 + glb.readUInt32LE(12)));
    if (name === "trooper") assert.equal(doc.skins[0].joints.length, 4);
    if (name === "pistol") {
      const nodes = new Map(doc.nodes.map((node) => [node.name, node]));
      assert.ok(nodes.get("Slide")?.children?.length);
      assert.ok(nodes.get("SupportHand")?.children?.length);
      assert.ok(nodes.has("MuzzleFlash"));
    }
  }
  assert.equal(
    (await readFile("public/art/facade.ktx2")).subarray(0, 7).toString("hex"),
    "ab4b5458203230",
  );
});
test("textured Boulevard models fit the offline asset budget", async () => {
  const names = ["sentinel", "sidearm", "sedan", "energy-crate", "cinema-sign"];
  let bytes = 0;
  for (const name of names) {
    const glb = await readFile("public/models/boulevard/" + name + ".glb");
    bytes += glb.length;
    assert.equal(glb.toString("ascii", 0, 4), "glTF");
    assert.equal(glb.readUInt32LE(8), glb.length);
    const doc = JSON.parse(glb.toString("utf8", 20, 20 + glb.readUInt32LE(12)));
    assert.ok(
      doc.materials.some(
        (material) =>
          material.normalTexture &&
          material.pbrMetallicRoughness?.baseColorTexture &&
          material.pbrMetallicRoughness?.metallicRoughnessTexture,
      ),
      name,
    );
  }
  assert.ok(bytes < 8 * 1024 * 1024, "Keep the five game models below 8 MiB");
});
test("public assets exclude original game archives and maps", async () => {
  const entries = await readdir("public", { recursive: true });
  assert.deepEqual(
    entries.filter((x) => /\.(grp|map|art|con|voc|dmo)$/i.test(x)),
    [],
  );
});
