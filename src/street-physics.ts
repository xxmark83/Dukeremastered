import * as T from "three/webgpu";
import { box, material, seeded, vec, type Bounds } from "./world";
import { sfx } from "./sound";

type Surface = "glass" | "metal" | "wood";
type Matter = Surface | "paper";
type BodySave = [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];
export type StreetSave = {
  damage: Record<string, number>;
  bodies: Record<string, BodySave>;
};
type Body = {
  id: string;
  node: T.Mesh;
  surface: Matter;
  mass: number;
  radius: number;
  restY: number;
  velocity: T.Vector3;
  spin: number;
  sleep: number;
  contents?: Body[];
};
type Breakable = {
  id: string;
  surface: Surface;
  stages: T.Group[];
  bounds: Bounds[];
  hp: number;
  max: number;
  fragments: Body[];
};
const bodyLimit = 28;
const sound = {
  glass: "glass",
  metal: "case",
  wood: "wood",
  paper: "paper",
} as const;

export function createStreetPhysics(
  scene: T.Scene,
  wet: boolean,
  saved?: StreetSave,
) {
  const rand = seeded(936);
  const crateMat = material(0x73634f, 0.07, 0.85);
  const steel = material(0x505e66, 0.72, 0.46);
  const binMat = material(0x435865, 0.55, 0.82);
  const paper = material(0x958877, 0.04, 0.94);
  const clear = new T.MeshPhysicalMaterial({
    color: 0x7dacc8,
    roughness: 0.17,
    metalness: 0.13,
    opacity: 0.43,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
  });
  const pointerToBody = new Map<T.Object3D, Body>();
  const pointerToSurface = new Map<T.Object3D, Breakable>();
  const bodies: Body[] = [];
  const active = new Set<Body>();
  const breakables: Breakable[] = [];
  const targetDirection = vec();
  const floor = (x: number) =>
    Math.abs(x) > 10.5 && Math.abs(x) < 15.5 ? 0.204 : 0.021;
  function groundSound(type: Matter, point: T.Vector3, listener: T.Vector3) {
    const distance = point.distanceTo(listener);
    if (distance < 18)
      sfx(
        sound[type],
        T.MathUtils.clamp(
          (point.x - listener.x) / Math.max(1, distance),
          -1,
          1,
        ),
        distance,
      );
  }
  function body(
    id: string,
    geometry: T.BufferGeometry,
    mat: T.Material,
    x: number,
    z: number,
    type: Matter,
    radius: number,
    restY: number,
    mass: number,
    visible = true,
  ) {
    const node = new T.Mesh(geometry, mat);
    node.position.set(x, floor(x) + restY, z);
    node.rotation.y = rand() * Math.PI * 2;
    node.visible = visible;
    node.castShadow = mass >= 1.8;
    scene.add(node);
    const entry: Body = {
      id,
      node,
      surface: type,
      radius,
      restY,
      mass,
      velocity: vec(),
      spin: 0,
      sleep: 0,
    };
    const stored = saved?.bodies?.[id];
    if (stored?.length === 11 && stored.every(Number.isFinite)) {
      node.position.fromArray(stored);
      node.rotation.set(stored[3], stored[4], stored[5]);
      entry.velocity.fromArray(stored, 6);
      entry.spin = stored[9];
      node.visible = !!stored[10];
      if (
        node.visible &&
        (entry.velocity.lengthSq() > 0.02 || Math.abs(entry.spin) > 0.15)
      )
        active.add(entry);
    }
    bodies.push(entry);
    if (!id.includes("-fragment-")) pointerToBody.set(node, entry);
    return entry;
  }
  let previousWind = -1;
  function activate(entry: Body, direction: T.Vector3, strength: number) {
    if (!entry.node.visible) return;
    if (active.size >= bodyLimit && !active.has(entry)) {
      const oldest = active.values().next().value;
      if (oldest) {
        active.delete(oldest);
        oldest.velocity.set(0, 0, 0);
        oldest.spin = 0;
        oldest.node.position.y = floor(oldest.node.position.x) + oldest.restY;
      }
    }
    entry.velocity
      .addScaledVector(direction, strength / entry.mass)
      .clampLength(0, 10);
    entry.spin += (rand() - 0.5) * 8 * Math.min(strength, 3);
    entry.sleep = 0;
    active.add(entry);
  }
  function spawnContents(bin: Body) {
    if (!bin.contents || bin.contents.some((entry) => entry.node.visible))
      return;
    for (const entry of bin.contents) {
      entry.node.visible = true;
      entry.node.position.copy(bin.node.position);
      entry.node.position.y += 0.31;
      activate(
        entry,
        targetDirection.set(
          (rand() - 0.5) * 1.3,
          0.24 + rand() * 0.45,
          (rand() - 0.5) * 1.3,
        ),
        0.8,
      );
    }
  }
  const canGeo = new T.CylinderGeometry(0.065, 0.068, 0.2, 9).rotateZ(
    Math.PI / 2,
  );
  const scrapGeo = new T.BoxGeometry(0.2, 0.022, 0.13);
  const cartonGeo = new T.BoxGeometry(0.28, 0.22, 0.21);
  const bottleGeo = new T.CapsuleGeometry(0.048, 0.15, 2, 7).rotateZ(
    Math.PI / 2,
  );
  for (const [index, [x, z]] of [
    [10, -8.25],
    [-10.5, 17.1],
    [9.8, 9.3],
  ].entries()) {
    const trash = body(
      "bin-" + index,
      new T.CylinderGeometry(0.3, 0.25, 0.72, 12),
      binMat,
      x,
      z,
      "metal",
      0.3,
      0.365,
      2.1,
    );
    trash.contents = Array.from({ length: 4 }, (_, j) =>
      body(
        "bin-" + index + "-" + j,
        j % 2 ? canGeo : cartonGeo,
        j % 2 ? steel : paper,
        x,
        z,
        j % 2 ? "metal" : "paper",
        0.1,
        0.07,
        0.45,
        false,
      ),
    );
  }
  for (const [index, [x, z]] of [
    [9.55, -7.1],
    [8.95, -9.3],
    [-11.8, 11],
    [10.5, 8],
    [6.4, 14],
    [-10.7, 18.3],
    [9.7, -10.65],
    [10.8, 5.9],
    [-8.75, 22],
  ].entries())
    body(
      "loose-" + index,
      index % 3 === 0 ? canGeo : index % 3 === 1 ? cartonGeo : bottleGeo,
      index % 3 === 0 ? steel : index % 3 === 1 ? paper : clear,
      x,
      z,
      index % 3 === 0 ? "metal" : index % 3 === 1 ? "paper" : "glass",
      0.12,
      index % 3 === 1 ? 0.12 : 0.069,
      0.38,
    );
  const windPaper = Array.from({ length: 6 }, (_, i) =>
    body(
      "paper-" + i,
      scrapGeo,
      paper,
      8.75 + rand() * 1.7,
      -10.8 + 3.4 * i,
      "paper",
      0.08,
      0.015,
      0.25,
    ),
  );

  function breakable(
    id: string,
    type: Surface,
    x: number,
    z: number,
    d: number,
    max: number,
    stages: T.Group[],
  ) {
    const hp = Math.max(0, Math.min(max, saved?.damage?.[id] ?? max));
    const bounds =
      type === "glass"
        ? [
            { x, z, w: 0.12, d },
            { x, z, w: 0.12, d },
          ]
        : [
            { x, z, w: 0.2, d },
            { x: x + 0.18, z, w: 0.58, d: d * 0.84 },
          ];
    const shardShape =
      type === "glass"
        ? new T.TetrahedronGeometry(0.081)
        : type === "wood"
          ? new T.BoxGeometry(0.14, 0.07, 0.58)
          : new T.BoxGeometry(0.27, 0.042, 0.41);
    const fragMat =
      type === "glass" ? clear : type === "wood" ? crateMat : steel;
    const fragments = Array.from({ length: 5 }, (_, i) =>
      body(
        id + "-fragment-" + i,
        shardShape,
        fragMat,
        x,
        z,
        type,
        0.065,
        0.037,
        0.39,
        false,
      ),
    );
    const entry = { id, surface: type, stages, bounds, hp, max, fragments };
    stages.forEach((stage, index) => {
      stage.position.set(x, floor(x), z);
      stage.visible = index === (hp === 0 ? 2 : hp < max ? 1 : 0);
      stage.traverse((o) => {
        if (o instanceof T.Mesh) pointerToSurface.set(o, entry);
      });
      scene.add(stage);
    });
    breakables.push(entry);
  }
  const frame = new T.Group();
  scene.add(frame);
  for (const z of [-10.54, -8.04])
    box(frame, 10.48, 1.35, z, 0.16, 2.7, 0.11, steel);
  for (const y of [0.22, 2.65])
    box(frame, 10.48, y, -9.29, 0.17, 0.1, 2.61, steel);
  const glassStages = [new T.Group(), new T.Group(), new T.Group()];
  for (const stage of glassStages.slice(0, 2))
    box(stage, 0, 1.42, 0, 0.043, 2.33, 2.44, clear);
  const crackMaterial = new T.LineBasicMaterial({
    color: 0xc2e8ef,
    transparent: true,
    opacity: 0.91,
  });
  for (const [side, z] of [
    [-1, -0.28],
    [1, 0.21],
  ]) {
    const paths: number[] = [];
    for (let i = 0; i < 11; i++) {
      const angle = (i * Math.PI * 2) / 11;
      const dy = Math.sin(angle) * (0.29 + rand() * 0.49),
        dz = Math.cos(angle) * (0.38 + rand() * 0.36);
      const x = side * 0.035;
      paths.push(
        x,
        1.5,
        z,
        x,
        1.5 + dy * 0.43,
        z + dz * 0.54,
        x,
        1.5 + dy * 0.43,
        z + dz * 0.54,
        x,
        1.5 + dy,
        z + dz,
      );
      paths.push(
        x,
        1.5 + dy * 0.43,
        z + dz * 0.54,
        x,
        1.59 + dy * 0.62,
        z + dz * 0.34,
      );
    }
    const geo = new T.BufferGeometry().setAttribute(
      "position",
      new T.Float32BufferAttribute(paths, 3),
    );
    glassStages[1].add(new T.LineSegments(geo, crackMaterial));
    box(
      glassStages[2],
      side * 0.034,
      0.51,
      side * 1.03,
      0.024,
      0.52,
      0.33,
      clear,
    ).rotation.x = 0.26 * side;
  }
  breakable("shop-window", "glass", 10.48, -9.29, 2.49, 2, glassStages);

  const rails = [new T.Group(), new T.Group(), new T.Group()];
  for (let stage = 0; stage < 3; stage++) {
    const group = rails[stage];
    for (const y of [0.39, 0.87]) {
      const bent = stage === 1;
      const drop = stage === 2;
      const path = new T.CatmullRomCurve3([
        vec(0, drop ? 0.13 : y, -1.34),
        vec(bent ? 0.51 : 0.0, drop ? 0.07 : y - (bent ? 0.13 : 0), -0.4),
        vec(bent ? 0.35 : 0.0, drop ? 0.12 : y - (bent ? 0.17 : 0), 0.64),
        vec(0, drop ? 0.08 : y, 1.34),
      ]);
      group.add(
        new T.Mesh(new T.TubeGeometry(path, 15, 0.039, 6, false), steel),
      );
    }
    for (const side of [-1, 1])
      box(
        group,
        0,
        stage === 2 ? 0.18 : 0.48,
        1.34 * side,
        0.11,
        stage === 2 ? 0.34 : 0.95,
        0.12,
        steel,
      );
  }
  breakable("street-railing", "metal", 10.28, -12.1, 2.74, 4, rails);

  const boards = [new T.Group(), new T.Group(), new T.Group()];
  for (let stage = 0; stage < 3; stage++) {
    for (let j = 0; j < 4; j++) {
      const plank = box(
        boards[stage],
        stage === 2 ? 0.34 * (j % 2) : 0,
        stage === 2 ? 0.1 : 0.27 + 0.22 * j,
        (j - 1.6) * 0.18,
        0.13,
        0.2,
        stage === 2 ? 0.73 : 1.55,
        crateMat,
      );
      if (stage > 0) {
        plank.rotation.x = stage === 2 ? 0.23 * j : 0.1 * (j - 2);
        plank.rotation.y = (j - 1) * 0.14;
        plank.rotation.z = stage === 2 ? -0.4 * j : 0.17;
      }
    }
    if (stage === 0)
      for (const z of [-0.61, 0.62])
        box(
          boards[stage],
          -0.1,
          0.63,
          z,
          0.14,
          1.13,
          0.14,
          crateMat,
        ).rotation.x = 0.16;
  }
  breakable("work-barricade", "wood", 10.8, -6.85, 1.86, 3, boards);

  // The recurring street dressing is batched and stays off the physics budget.
  const ticketColors = [0x9c8171, 0x897563, 0xb5b0a0];
  const transform = new T.Object3D();
  for (const color of ticketColors) {
    const scatter = new T.InstancedMesh(
      new T.PlaneGeometry(0.17, 0.085).rotateX(-Math.PI / 2),
      new T.MeshStandardMaterial({
        color,
        roughness: 0.95,
        side: T.DoubleSide,
      }),
      25,
    );
    for (let i = 0; i < 25; i++) {
      const x = 8.7 + rand() * 6.2,
        z = -13 + rand() * 26;
      transform.position.set(x, floor(x) + 0.006, z);
      transform.rotation.y = rand() * 6.28;
      transform.scale.setScalar(0.45 + rand() * 0.8);
      transform.updateMatrix();
      scatter.setMatrixAt(i, transform.matrix);
    }
    scene.add(scatter);
  }
  if (wet) {
    const water = new T.MeshStandardMaterial({
      color: 0x394751,
      roughness: 0.13,
      metalness: 0.71,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const marks = new T.InstancedMesh(
      new T.CircleGeometry(1, 11).rotateX(-Math.PI / 2),
      water,
      8,
    );
    for (let i = 0; i < 8; i++) {
      const x = 11.15 + rand() * 0.51;
      transform.position.set(x, floor(x) + 0.002, -11.8 + i * 2.7);
      transform.scale.set(0.18 + rand() * 0.37, 1, 0.25 + rand() * 0.55);
      transform.updateMatrix();
      marks.setMatrixAt(i, transform.matrix);
    }
    scene.add(marks);
  }

  function stageDamage(
    prop: Breakable,
    amount: number,
    at: T.Vector3,
    direction: T.Vector3,
    listener: T.Vector3,
  ) {
    if (!prop.hp) return;
    prop.hp = Math.max(0, prop.hp - amount);
    const stage = prop.hp === 0 ? 2 : prop.hp < prop.max ? 1 : 0;
    prop.stages.forEach((group, i) => (group.visible = i === stage));
    groundSound(prop.surface, at, listener);
    if (stage !== 2) return;
    for (const entry of prop.fragments) {
      entry.node.visible = true;
      entry.node.position
        .copy(at)
        .add(vec((rand() - 0.5) * 0.35, rand() * 0.26, (rand() - 0.5) * 0.6));
      const fly = vec(
        direction.x + (rand() - 0.5) * 0.9,
        0.4 + rand() * 0.35,
        direction.z + (rand() - 0.5) * 0.9,
      );
      activate(entry, fly, 1.4);
    }
  }
  function blocked(x: number, z: number, r: number) {
    return breakables.some((prop) => {
      if (!prop.hp) return false;
      const bound = prop.bounds[Number(prop.hp < prop.max)];
      return (
        Math.abs(x - bound.x) < bound.w / 2 + r &&
        Math.abs(z - bound.z) < bound.d / 2 + r
      );
    });
  }
  return {
    blocked,
    targets() {
      const targets: T.Object3D[] = bodies
        .filter((b) => b.node.visible && pointerToBody.has(b.node))
        .map((b) => b.node);
      for (const prop of breakables) {
        if (!prop.hp) continue;
        prop.stages[Number(prop.hp < prop.max)].traverse((part) => {
          if (part instanceof T.Mesh) targets.push(part);
        });
      }
      return targets;
    },
    impact(
      object: T.Object3D,
      at: T.Vector3,
      direction: T.Vector3,
      listener: T.Vector3,
    ) {
      const prop = pointerToSurface.get(object);
      if (prop) {
        stageDamage(prop, 1, at, direction, listener);
        return true;
      }
      const entry = pointerToBody.get(object);
      if (!entry) return false;
      activate(entry, targetDirection.set(direction.x, 0.32, direction.z), 1.4);
      groundSound(entry.surface, entry.node.position, listener);
      spawnContents(entry);
      return true;
    },
    blast(at: T.Vector3, radius: number, listener: T.Vector3) {
      for (const entry of bodies) {
        const dist = entry.node.position.distanceTo(at);
        if (!entry.node.visible || dist >= radius) continue;
        targetDirection.copy(entry.node.position).sub(at).normalize();
        targetDirection.y = Math.max(targetDirection.y, 0.36);
        activate(entry, targetDirection, 2 * (1 - dist / radius));
        if (entry.contents) spawnContents(entry);
      }
      for (const prop of breakables) {
        const center = prop.stages[0].position;
        if (!prop.hp || center.distanceTo(at) >= radius) continue;
        targetDirection.copy(center).sub(at).normalize();
        stageDamage(
          prop,
          prop.max,
          vec(center.x, 1.3, center.z),
          targetDirection,
          listener,
        );
      }
    },
    tick(
      dt: number,
      listener: T.Vector3,
      dx: number,
      dz: number,
      elapsed: number,
      wall: (x: number, z: number, r: number) => boolean,
    ) {
      const moving = Math.hypot(dx, dz) > 0.009;
      if (moving) {
        for (const entry of bodies) {
          if (!entry.node.visible || !pointerToBody.has(entry.node)) continue;
          const p = entry.node.position;
          if (
            Math.hypot(p.x - listener.x, p.z - listener.z) >
              0.33 + entry.radius ||
            listener.y - p.y > 2.2
          )
            continue;
          if (entry.velocity.lengthSq() < 0.35) {
            activate(
              entry,
              targetDirection.set(dx / dt, 0.34, dz / dt).clampLength(0, 5),
              0.72,
            );
            groundSound(entry.surface, p, listener);
          }
          if (entry.contents && entry.velocity.lengthSq() > 1.4)
            spawnContents(entry);
        }
      }
      const wind = Math.floor(elapsed / (wet ? 2.2 : 3.4));
      if (wind !== previousWind) {
        previousWind = wind;
        const entry = windPaper[wind % windPaper.length];
        if (entry.node.position.distanceTo(listener) < 19)
          activate(
            entry,
            targetDirection.set(0.24, 0.17, 1),
            wet ? 0.29 : 0.21,
          );
      }
      for (const entry of [...active]) {
        const p = entry.node.position;
        const v = entry.velocity;
        v.y -= 9.8 * dt;
        const x = p.x + v.x * dt,
          z = p.z + v.z * dt;
        if (wall(x, p.z, entry.radius) || blocked(x, p.z, entry.radius))
          v.x *= -0.21;
        else p.x = x;
        if (wall(p.x, z, entry.radius) || blocked(p.x, z, entry.radius))
          v.z *= -0.21;
        else p.z = z;
        if (v.x * v.x + v.z * v.z > 0.16 && pointerToBody.has(entry.node)) {
          for (const other of pointerToBody.values()) {
            if (other === entry || !other.node.visible) continue;
            const q = other.node.position;
            if (Math.abs(q.y - p.y) > other.restY + entry.restY + 0.04)
              continue;
            const dx = q.x - p.x,
              dz = q.z - p.z,
              distance = Math.hypot(dx, dz);
            if (distance < 0.001 || distance >= entry.radius + other.radius)
              continue;
            const nx = dx / distance,
              nz = dz / distance;
            const closing =
              (v.x - other.velocity.x) * nx + (v.z - other.velocity.z) * nz;
            if (closing <= 0.4) continue;
            const transfer =
              (1.18 * closing) / (1 / entry.mass + 1 / other.mass);
            v.x -= (nx * transfer) / entry.mass;
            v.z -= (nz * transfer) / entry.mass;
            activate(other, targetDirection.set(nx, 0.07, nz), transfer);
            groundSound(other.surface, q, listener);
            if (transfer > 1.1) spawnContents(other);
          }
        }
        p.y += v.y * dt;
        const rest = floor(p.x) + entry.restY;
        if (p.y <= rest) {
          p.y = rest;
          if (v.y < -1.12) groundSound(entry.surface, p, listener);
          v.y = Math.abs(v.y) > 0.6 ? -v.y * 0.29 : 0;
          v.x *= Math.exp(-4.2 * dt);
          v.z *= Math.exp(-4.2 * dt);
          entry.spin *= Math.exp(-3.9 * dt);
          entry.sleep =
            v.lengthSq() < 0.04 && Math.abs(entry.spin) < 0.2
              ? entry.sleep + dt
              : 0;
        }
        entry.node.rotation.x += entry.spin * dt;
        entry.node.rotation.z -= entry.spin * 0.65 * dt;
        if (entry.sleep > 0.28) {
          v.set(0, 0, 0);
          entry.spin = 0;
          active.delete(entry);
        }
      }
    },
    save(): StreetSave {
      return {
        damage: Object.fromEntries(
          breakables.map((prop) => [prop.id, prop.hp]),
        ),
        bodies: Object.fromEntries(
          bodies.map(({ id, node, velocity, spin }) => [
            id,
            [
              ...node.position.toArray(),
              node.rotation.x,
              node.rotation.y,
              node.rotation.z,
              ...velocity.toArray(),
              spin,
              Number(node.visible),
            ] as BodySave,
          ]),
        ),
      };
    },
  };
}
