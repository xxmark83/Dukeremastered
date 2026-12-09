import * as T from "three/webgpu";
import { seeded } from "./world";
import type { Weather } from "./settings";

export function createWeather(
  scene: T.Scene,
  mode: Weather,
  count: number,
  ceiling: (x: number, z: number) => number,
) {
  if (mode === "Dry") return { update: () => 0 };
  const random = seeded(161);
  const storm = mode === "Storm";
  const extent = 29;
  const vertices = new Float32Array(count * 6);
  const geometry = new T.BufferGeometry();
  const positions = new T.BufferAttribute(vertices, 3).setUsage(
    T.DynamicDrawUsage,
  );
  geometry.setAttribute("position", positions);
  const streaks = new T.LineSegments(
    geometry,
    new T.LineBasicMaterial({
      color: 0xa1c3de,
      transparent: true,
      opacity: storm ? 0.31 : 0.24,
      depthWrite: false,
    }),
  );
  streaks.frustumCulled = false;
  scene.add(streaks);

  const ripples = new T.InstancedMesh(
    new T.RingGeometry(0.7, 1, 16).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      color: 0xb0ccdf,
      opacity: storm ? 0.18 : 0.12,
      transparent: true,
      depthWrite: false,
    }),
    Math.max(12, Math.floor(count / 11)),
  );
  ripples.instanceMatrix.setUsage(T.DynamicDrawUsage);
  ripples.frustumCulled = false;
  scene.add(ripples);
  const drops = Array.from({ length: count }, () => ({
    x: random() * extent,
    z: random() * extent,
    y: random() * 12,
    speed: 9 + random() * 7,
  }));
  const rings = Array.from({ length: ripples.count }, () => ({
    x: 0,
    z: 1000,
    age: 1 + random(),
    span: 0.23 + random() * 0.2,
  }));
  const matrix = new T.Matrix4();
  const wrap = (value: number) => ((value % extent) + extent) % extent;
  let time = 0,
    thunder = 7 + random() * 4,
    flash = 0;
  return {
    update(dt: number, camera: T.Vector3) {
      time += dt;
      const wind = (storm ? 2.9 : 1.55) + Math.sin(time * 0.57) * 0.65;
      const minX = camera.x - extent / 2,
        minZ = camera.z - extent / 2;
      for (let i = 0; i < drops.length; i++) {
        const d = drops[i];
        d.y -= dt * d.speed;
        d.x += wind * dt;
        d.z += dt * 0.42;
        if (d.y < 0) d.y += 12;
        const x = minX + wrap(d.x - minX),
          z = minZ + wrap(d.z - minZ);
        const i6 = i * 6;
        // Roofs catch the rain. Keep the visible segment entirely above the cover.
        const y = Math.max(d.y, ceiling(x, z));
        const length = d.y < y ? 0 : 0.19 + d.speed * 0.011;
        vertices[i6] = x;
        vertices[i6 + 1] = y;
        vertices[i6 + 2] = z;
        vertices[i6 + 3] = x - (length * wind) / d.speed;
        vertices[i6 + 4] = y + length;
        vertices[i6 + 5] = z - (length * 0.42) / d.speed;
      }
      positions.needsUpdate = true;
      for (let i = 0; i < rings.length; i++) {
        const r = rings[i];
        r.age += dt;
        if (r.age > r.span) {
          r.x = camera.x + (random() - 0.5) * 23;
          r.z = camera.z + (random() - 0.5) * 23;
          r.age = 0;
        }
        const lifetime = r.age / r.span;
        const radius =
          ceiling(r.x, r.z) > 0 || Math.abs(r.x) > 10
            ? 0
            : (0.025 + 0.18 * lifetime) * (1 - lifetime * lifetime);
        matrix.makeScale(radius, 1, radius);
        matrix.setPosition(r.x, 0.016, r.z);
        ripples.setMatrixAt(i, matrix);
      }
      ripples.instanceMatrix.needsUpdate = true;
      flash *= Math.exp(-5 * dt);
      if (storm && time >= thunder) {
        flash = 0.75;
        thunder = time + 9 + random() * 12;
      }
      return flash;
    },
  };
}
