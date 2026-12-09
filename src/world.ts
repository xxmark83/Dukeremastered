import { fitModel, type BoulevardModels } from "./boulevard-models.ts";
import * as T from "three/webgpu";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { reflector, texture, mix, vec2 } from "three/tsl";
import type { Weather } from "./settings";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
export const vec = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export function seeded(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
export type Bounds = { x: number; z: number; w: number; d: number };
export function material(
  c: T.ColorRepresentation,
  metalness = 0.1,
  roughness = 0.65,
) {
  return new T.MeshStandardMaterial({ color: c, metalness, roughness });
}
export function glow(c: T.ColorRepresentation, intensity = 1) {
  return new T.MeshStandardMaterial({
    color: c,
    emissive: c,
    emissiveIntensity: intensity,
    roughness: 0.36,
  });
}
const cube = new T.BoxGeometry(),
  ball = new T.SphereGeometry(1, 12, 10);
export function box(
  parent: T.Object3D,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  mat: T.Material,
) {
  const m = new T.Mesh(cube, mat);
  m.position.set(x, y, z);
  m.scale.set(w, h, d);
  parent.add(m);
  return m;
}
export function oval(
  parent: T.Object3D,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  mat: T.Material,
) {
  const m = new T.Mesh(ball, mat);
  m.position.set(x, y, z);
  m.scale.set(w, h, d);
  parent.add(m);
  return m;
}
function surface(type: "street" | "brick" | "pavement") {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 256;
  const c = cv.getContext("2d")!,
    r = seeded(88);
  const img = c.createImageData(256, 256);
  for (let i = 0; i < img.data.length; i += 4) {
    const x = (i / 4) % 256,
      y = Math.floor(i / 1024);
    let n = type === "street" ? 35 : type === "brick" ? 81 : 96;
    n +=
      (r() - 0.5) * (type === "street" ? 40 : 23) +
      Math.sin(y * 0.2 + Math.cos(x * 0.17)) * 2;
    if (
      type === "brick" &&
      (y % 16 < 2 || (x + (Math.floor(y / 16) % 2) * 23) % 48 < 2)
    )
      n *= 0.46;
    img.data.set([n * (type === "brick" ? 1.15 : 1), n, n * 0.93, 255], i);
  }
  c.putImageData(img, 0, 0);
  for (let i = 0; i < 45; i++) {
    let x = r() * 256,
      y = r() * 256;
    c.strokeStyle = "#00000039";
    c.beginPath();
    c.moveTo(x, y);
    for (let j = 0; j < 4; j++) {
      x += r() * 5 - 1;
      y += r() * 7;
      c.lineTo(x, y);
    }
    c.stroke();
  }
  const t = new T.CanvasTexture(cv);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function sign(
  text: string,
  bg: string,
  fg: string,
  w: number,
  h: number,
  vertical = false,
) {
  const cv = document.createElement("canvas");
  cv.width = vertical ? 160 : 768;
  cv.height = vertical ? 900 : 160;
  const c = cv.getContext("2d")!;
  c.fillStyle = bg;
  c.fillRect(0, 0, cv.width, cv.height);
  c.lineWidth = 7;
  c.strokeStyle = fg;
  c.shadowColor = fg;
  c.shadowBlur = 9;
  c.strokeRect(7, 7, cv.width - 14, cv.height - 14);
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = fg;
  c.font = "900 " + (vertical ? 115 : 100) + 'px "Barlow Condensed",sans-serif';
  if (vertical)
    [...text].forEach((a, i) =>
      c.fillText(a, cv.width / 2, ((i + 0.5) * cv.height) / text.length),
    );
  else c.fillText(text, cv.width / 2, cv.height * 0.49, cv.width - 36);
  const t = new T.CanvasTexture(cv);
  t.colorSpace = T.SRGBColorSpace;
  return new T.Mesh(
    new T.PlaneGeometry(w, h),
    new T.MeshStandardMaterial({
      map: t,
      emissiveMap: t,
      emissive: 0xffffff,
      emissiveIntensity: 1.55,
      roughness: 0.4,
      side: T.DoubleSide,
    }),
  );
}
export function createWorld(
  scene: T.Scene,
  reflections: boolean,
  facadeTex: T.Texture,
  weather: Weather,
  assets: BoulevardModels,
) {
  const staticRoot = new T.Group();
  scene.add(staticRoot);
  const r = seeded(349);
  const walls: Bounds[] = [],
    pavement = material(0x9ca5a5),
    metal = material(0x454954, 0.76, 0.35),
    black = material(0x141820),
    cream = material(0xb19479),
    gold = glow(0xffbb60, 2.4),
    red = glow(0xf82e22, 3),
    blue = glow(0x50cbd6, 1.8);
  const point = (
    x: number,
    y: number,
    z: number,
    c: number,
    power: number,
    dist: number,
  ) => {
    const a = new T.PointLight(c, power, dist, 2);
    a.position.set(x, y, z);
    scene.add(a);
    return a;
  };
  const solid = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    m: T.Material,
  ) => {
    walls.push({ x, z, w, d });
    return box(staticRoot, x, y, z, w, h, d, m);
  };
  const lamp = (
    s: string,
    bg: string,
    fg: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    rot = 0,
    v = false,
  ) => {
    const a = sign(s, bg, fg, w, h, v);
    a.position.set(x, y, z);
    a.rotation.y = rot;
    staticRoot.add(a);
    return a;
  };
  const asphalt = surface("street");
  asphalt.repeat.set(10, 30);
  const ground = new T.MeshStandardNodeMaterial({
    map: asphalt,
    roughness: weather === "Dry" ? 0.79 : 0.27,
    metalness: weather === "Dry" ? 0.08 : 0.29,
  });
  const plane = new T.Mesh(new T.PlaneGeometry(33, 100), ground);
  plane.rotation.x = -Math.PI / 2;
  plane.receiveShadow = true;
  scene.add(plane);
  if (reflections) {
    const mirror = reflector({ resolutionScale: 0.4, bounces: false });
    plane.add(mirror.target);
    mirror.uvNode = mirror.uvNode!.add(
      texture(asphalt).rg.mul(0.009).sub(vec2(0.001)),
    );
    ground.colorNode = mix(
      texture(asphalt),
      mirror,
      texture(asphalt)
        .r.mul(8)
        .add(0.08)
        .clamp(0.09, 0.64)
        .mul(weather === "Dry" ? 0.15 : weather === "Storm" ? 1.17 : 1),
    );
  }
  pavement.map = surface("pavement");
  const brick = material(0xc3b4aa);
  brick.map = surface("brick");
  brick.map.repeat.set(3, 3);
  box(staticRoot, 0, -0.35, 0, 100, 0.5, 140, black);
  const palmMat = material(0x263328, 0.13, 0.75);
  palmMat.side = T.DoubleSide;
  const facadeMat = new T.MeshStandardMaterial({
    map: facadeTex,
    roughness: 0.71,
    emissiveMap: facadeTex,
    emissive: 0x9ca5c3,
    emissiveIntensity: 0.3,
  });
  for (const side of [-1, 1]) {
    box(staticRoot, side * 13, 0.08, 0, 5, 0.24, 98, pavement);
    for (let i = 0; i < 9; i++) {
      const alley = side === 1 && (i === 3 || i === 5);
      const z = 42 - i * 10 + (alley ? (i === 3 ? 1.65 : -1.65) : 0),
        h = 8 + r() * 13,
        x = side * 20;
      if ((i === 4 && side === 1) || (side === -1 && (i === 2 || i === 3)))
        continue;
      const width = alley ? 6.55 : 9.85;
      solid(x, h / 2, z, 12, h, width, brick);
      box(staticRoot, x + side * 0.8, h + 0.9, z, 9.6, 1.8, 8.6, brick);
      box(staticRoot, x + side * 1.1, h + 2, z - 0.7, 7.5, 0.45, 6.7, metal);
      const facade = new T.Mesh(
        new T.PlaneGeometry(width - 0.01, h),
        facadeMat,
      );
      facade.position.set(side * 13.97, h / 2, z);
      facade.rotation.y = (-side * Math.PI) / 2;
      staticRoot.add(facade);
      for (const story of [3.7, h - 0.3])
        box(staticRoot, side * 13.83, story, z, 0.36, 0.15, width + 0.1, metal);
      if (i % 2 === 0) {
        for (let floor = 1; floor < 4; floor++) {
          const y = h * (0.24 + floor * 0.175);
          box(staticRoot, side * 13.16, y, z - 0.75, 1.7, 0.1, 3.4, metal);
          box(
            staticRoot,
            side * 12.35,
            y + 0.69,
            z - 0.75,
            0.05,
            0.06,
            3.4,
            metal,
          );
          for (let n = 0; n < 9; n++)
            box(
              staticRoot,
              side * 12.35,
              y + 0.34,
              z - 2.34 + n * 0.4,
              0.04,
              0.68,
              0.038,
              metal,
            );
        }
      }
      if (i % 3 === 0)
        lamp(
          side > 0 ? "LIQUOR" : "VACANCY",
          "#251e25",
          side > 0 ? "#ff7651" : "#5ee1ed",
          side * 13.1,
          4.7,
          z,
          6,
          1.25,
          (-side * Math.PI) / 2,
        );
    }
    for (let z = -36; z <= 36; z += 18) {
      box(staticRoot, side * 10.4, 3, z, 0.14, 6, 0.14, metal);
      box(staticRoot, side * 9.7, 6, z, 1.5, 0.15, 0.15, metal);
      box(staticRoot, side * 9, 5.93, z, 0.62, 0.12, 0.43, gold);
    }
  }
  for (let z = -46; z < 47; z += 5) {
    box(staticRoot, -0.18, 0.012, z, 0.1, 0.01, 2.6, cream);
    box(staticRoot, 0.18, 0.012, z, 0.1, 0.01, 2.6, cream);
  }
  // The western arcade is open at each arch and capped by a recessed service wall.
  const stone = material(0x9b8270, 0.14, 0.57);
  const brass = material(0x825c40, 0.72, 0.36);
  const archProfile = new T.Shape();
  const archRadius = 1.6,
    spring = 2.16;
  archProfile.moveTo(archRadius, spring);
  archProfile.absarc(0, spring, archRadius, 0, Math.PI, false);
  archProfile.lineTo(-1.86, spring);
  archProfile.absarc(0, spring, 1.86, Math.PI, 0, true);
  archProfile.closePath();
  const archGeometry = new T.ExtrudeGeometry(archProfile, {
    depth: 0.8,
    curveSegments: 12,
    bevelEnabled: true,
    bevelSize: 0.027,
    bevelThickness: 0.026,
    bevelSegments: 1,
  });
  archGeometry.setIndex(
    Array.from(
      { length: archGeometry.getAttribute("position").count },
      (_, index) => index,
    ),
  );
  solid(-22, 3.8, 17, 1, 7.6, 20.2, brick);
  for (const z of [7, 27]) solid(-18, 2.1, z, 7.4, 4.2, 0.56, brick);
  box(staticRoot, -18, 4.33, 17, 8, 1, 20.4, brick);
  box(staticRoot, -18.7, 8.35, 17, 6.65, 7, 20.4, brick);
  box(staticRoot, -20, 12.4, 16, 5.4, 1.1, 17.1, brick);
  box(staticRoot, -17.8, 0.03, 17, 7.7, 0.12, 19.65, pavement);
  box(staticRoot, -13.93, 4.46, 17, 0.4, 0.19, 20.52, brass);
  for (let bay = 0; bay < 5; bay++) {
    const z = 9 + bay * 4;
    const arch = new T.Mesh(archGeometry, stone);
    arch.position.set(-14.65, 0, z);
    arch.rotation.y = Math.PI / 2;
    staticRoot.add(arch);
    solid(-14.2, 1.08, z - 2, 0.94, 2.16, 0.52, stone);
    box(staticRoot, -14.2, 0.23, z - 2, 1.1, 0.37, 0.76, stone);
    box(staticRoot, -14.2, 2.02, z - 2, 1.04, 0.18, 0.72, brass);
    box(staticRoot, -18, 3.75, z, 7.1, 0.15, 0.19, brass);
    box(staticRoot, -20.4, 1.8, z, 0.12, 2.7, 2.6, metal);
    box(staticRoot, -20.28, 2.9, z, 0.14, 0.16, 2.44, blue);
    box(staticRoot, -17.8, 3.69, z, 0.6, 0.07, 0.29, gold);
  }
  for (const z of [11, 23]) {
    solid(-20.1, 0.48, z, 1.3, 0.96, 2.1, metal);
    box(staticRoot, -20.1, 0.99, z, 1.52, 0.13, 2.34, brass);
    box(staticRoot, -19.42, 0.61, z, 0.04, 0.43, 1.81, stone);
  }
  for (const z of [9, 13, 17, 21, 25]) {
    for (let slat = 0; slat < 10; slat++)
      box(staticRoot, -20.31, 0.67 + slat * 0.19, z, 0.046, 0.032, 2.52, brass);
    for (const side of [-1, 1])
      box(staticRoot, -20.2, 1.58, z + side * 1.35, 0.2, 2.68, 0.083, stone);
  }
  for (const x of [-16.1, -19.1])
    box(staticRoot, x, 0.096, 17, 0.048, 0.009, 19.1, brass);
  point(-17.2, 3.24, 13.2, 0x63acda, 51, 10.5);
  point(-16.5, 3.4, 22, 0xe5aa65, 58, 11);
  lamp(
    "ARCADE",
    "#253335",
    "#83e0d6",
    -13.72,
    4.83,
    17,
    7.1,
    0.86,
    Math.PI / 2,
  );
  // Walk-in picture palace on the east sidewalk.
  solid(24, 5, 2, 0.6, 10, 10, brick);
  const serviceGates = [-3, 7].map((z) => {
    solid(14.98, 5, z, 1.96, 10, 0.5, brick);
    solid(21.86, 5, z, 4.28, 10, 0.5, brick);
    box(staticRoot, 17.99, 6.7, z, 4.08, 6.6, 0.5, brick);
    box(staticRoot, 18, 3.18, z, 4.15, 0.12, 0.62, brass);
    const gate = box(scene, 18, 1.65, z, 4.08, 3.3, 0.26, metal);
    gate.receiveShadow = true;
    const stripMaterial = glow(0x50cbd6, 0.45);
    box(scene, 18, 3.3, z + Math.sign(z) * 0.27, 2, 0.07, 0.08, stripMaterial);
    return { gate, stripMaterial };
  });
  box(staticRoot, 19, 4.5, 2, 11, 0.4, 10, metal);
  box(staticRoot, 19, 0.08, 2, 10, 0.2, 10, pavement);
  box(staticRoot, 17, 9, 2, 6, 8, 10, brick);
  for (let z = -2; z < 8; z += 3) {
    box(staticRoot, 14.2, 1.7, z, 0.45, 3.4, 0.4, cream);
    box(staticRoot, 22.7, 2.2, z, 0.2, 1.9, 1.4, red);
  }
  for (const z of [-1.9, 0.7, 3.3, 5.9]) {
    const rib = new T.Mesh(archGeometry, brass);
    rib.position.set(17.6, 0.06, z);
    staticRoot.add(rib);
    for (const x of [15.85, 19.35]) {
      box(staticRoot, x, 1.12, z, 0.15, 2.2, 0.2, brass);
      box(staticRoot, x, 2.1, z, 0.17, 0.13, 0.23, gold);
    }
  }
  for (const z of [-1.65, 5.65])
    box(staticRoot, 21.74, 0.94, z, 1.35, 1.65, 1.35, metal).rotation.y =
      Math.PI / 4;
  const marquee = new T.Group();
  scene.add(marquee);
  box(marquee, 13.2, 4.3, 2, 4, 1.35, 11, cream);
  marquee.add(
    lamp(
      "MIDNIGHT SHOW",
      "#e4ac68",
      "#31241c",
      11.16,
      4.29,
      2,
      10.5,
      1.1,
      -Math.PI / 2,
    ),
  );
  marquee.add(
    lamp("HOLLYWOOD", "#36261b", "#ffca73", 13.2, 4.32, 7.53, 3.95, 1.12),
  );
  const bulbRows = [3.58, 5.02, 5.18];
  const bulbs = new T.InstancedMesh(
    new T.SphereGeometry(0.068, 8, 6),
    gold,
    bulbRows.length * 26,
  );
  const bulbTransform = new T.Matrix4();
  for (const [row, y] of bulbRows.entries()) {
    box(marquee, 13.1, y, 2, 4.4, 0.08, 11.3, red);
    for (let i = 0; i < 26; i++)
      bulbs.setMatrixAt(
        row * 26 + i,
        bulbTransform.makeTranslation(10.94, y - 0.09, -3.3 + i * 0.42),
      );
  }
  marquee.add(bulbs);
  const anchor = vec(13.2, 4.3, 2);
  for (const node of marquee.children) node.position.sub(anchor);
  const relay = box(
    scene,
    10.96,
    1.68,
    3.8,
    0.26,
    0.62,
    0.78,
    glow(0xff3b24, 2.45),
  );
  const relayLabel = lamp(
    "CANOPY RELAY",
    "#442219",
    "#ff8962",
    10.8,
    2.13,
    3.8,
    1.36,
    0.31,
    -Math.PI / 2,
  );
  scene.add(relayLabel);
  const pieces = new T.Group();
  scene.add(pieces);
  const debris = Array.from({ length: 18 }, (_, index) => {
    const z = -3.3 + index * 0.62;
    const x = 11.6 + Math.sin(index * 3.7) * 1.14;
    const mesh = box(
      pieces,
      x,
      0.19,
      z,
      0.5 + r() * 0.8,
      0.18 + r() * 0.48,
      0.18 + r() * 0.91,
      index % 3 === 0 ? cream : metal,
    );
    mesh.castShadow = true;
    mesh.rotation.set(r() * 0.8, r() * 4, r() * 0.8);
    return { mesh, y: mesh.position.y, offset: r() * 0.4 };
  });
  const marqueeLight = point(10.5, 3.65, 5.2, 0xff853c, 148, 23);
  marquee.traverse((object) => {
    if (object instanceof T.Mesh) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });
  const collapsedBounds = { x: 13.13, z: 2, w: 2.6, d: 10.8 };
  let canopyDown = false;
  function showCollapse(progress: number, clock: number) {
    const collapsed = progress > 0;
    canopyDown = collapsed;
    relay.visible = relayLabel.visible = !collapsed;
    pieces.visible = collapsed;
    const fall = Math.min(1, progress) ** 2;
    marquee.position.copy(anchor).addScaledVector(vec(-0.68, -3.13, 0), fall);
    marquee.rotation.set(0.095 * fall, 0, 0.091 * fall);
    for (const entry of debris) {
      const drop = Math.max(
        0,
        Math.min(1, (progress - entry.offset) / (1 - entry.offset)),
      );
      entry.mesh.position.y =
        entry.y + (1 - drop * drop) * (1.9 + entry.offset * 3);
    }
    const flicker = Math.sin(clock * 4.1) + Math.sin(clock * 7.3) > 0.42;
    marqueeLight.position.y = 3.65 - 2.85 * fall;
    marqueeLight.intensity = collapsed ? (flicker ? 49 : 31) : 148;
    for (const { gate, stripMaterial } of serviceGates) {
      gate.position.y = 1.65 + fall * 3.45;
      stripMaterial.emissiveIntensity = collapsed ? 2.7 : 0.45;
    }
  }
  showCollapse(0, 0);
  box(staticRoot, 13.2, 9, 5, 1.9, 8, 0.6, black);
  if (assets["cinema-sign"]) {
    const sign = fitModel(assets["cinema-sign"], 7.6, "y", 0, false);
    sign.position.set(13.2, 9, 5.63);
    sign.traverse((object) => {
      if (
        object instanceof T.Mesh &&
        object.material instanceof T.MeshStandardMaterial
      ) {
        object.material.emissiveMap = object.material.map;
        object.material.emissive.set(0xff964a);
        object.material.emissiveIntensity = 0.9;
      }
    });
    staticRoot.add(sign);
  } else
    lamp("CINEMA", "#430e15", "#ff573f", 13.2, 9, 5.33, 1.83, 7.9, 0, true);
  point(-4.2, 2.9, 10.1, 0x61baf2, 46, 11);
  point(20, 2, 2, 0x24dbe8, 75, 15);
  point(-11, 4, -18, 0x00b2ea, 120, 23);
  point(-9, 5, 22, 0xff9a54, 100, 24);
  lamp("BOX OFFICE", "#143b40", "#67f6ec", 22.92, 2.6, 2, 4, 1, -Math.PI / 2);
  const glass = new T.MeshPhysicalMaterial({
    color: 0x9ccfce,
    transparent: true,
    opacity: 0.32,
    roughness: 0.16,
    metalness: 0.3,
    transmission: 0.36,
    thickness: 0.12,
    ior: 1.45,
  });
  const panes = [-1.3, 4.9].map((z) =>
    box(scene, 14, 1.69, z, 0.1, 3.05, 2.4, glass),
  );
  const door = box(scene, 14, 1.65, 2, 0.19, 3.15, 3.95, metal);
  box(door, -0.54, 0, 0, 0.1, 0.049, 0.85, blue);
  // Police cruiser with wheel hubs, roof beacons, and a fractured windshield.
  const car = new T.Group();
  car.position.set(3.2, 0, 6);
  car.rotation.y = -0.37;
  staticRoot.add(car);
  if (assets.sedan) car.add(fitModel(assets.sedan, 4.8, "z", Math.PI / 2));
  else {
    box(car, 0, 0.68, 0, 2.18, 0.7, 4.8, black);
    box(car, 0, 1.23, -0.2, 1.96, 0.6, 2.25, metal);
    box(car, 0, 1.58, -0.2, 1.8, 0.14, 2, black);
    for (const x of [-1.04, 1.04]) {
      box(car, x, 0.85, -0.22, 0.11, 0.44, 2.15, cream);
      for (const z of [-1.48, 1.48]) {
        oval(car, x, 0.43, z, 0.21, 0.45, 0.45, black);
        oval(car, x * 1.12, 0.43, z, 0.1, 0.24, 0.24, metal);
      }
    }
    for (const s of [-1, 1]) {
      box(car, s * 0.39, 1.73, -0.22, 0.67, 0.2, 0.35, s > 0 ? blue : red);
      box(car, s * 0.73, 0.76, 2.42, 0.51, 0.21, 0.05, gold);
    }
  }
  walls.push({ x: 3.2, z: 6, w: 3, d: 4.7 });
  for (let i = 0; i < 40; i++) {
    const x = (r() - 0.5) * 140,
      z = r() > 0.5 ? -54 - r() * 16 : 53 + r() * 16,
      h = 5 + r() * 33;
    box(staticRoot, x, h / 2, z, 3 + r() * 8, h, 6, black);
    for (let k = 0; k < 12; k++)
      box(
        staticRoot,
        x + (r() - 0.5) * 3,
        2 + r() * (h - 2),
        z + (z < 0 ? 3.02 : -3.02),
        0.3,
        0.44,
        0.03,
        r() > 0.5 ? gold : blue,
      );
  }
  for (const z of [-48, 48]) solid(0, 2, z, 32, 4, 0.8, brick);
  for (let i = 0; i < 32; i++) {
    const x = (r() - 0.5) * 23,
      z = (r() - 0.5) * 84;
    const scrap = box(
      staticRoot,
      x,
      0.03,
      z,
      0.06 + r() * 0.4,
      0.045,
      0.15 + r() * 0.35,
      metal,
    );
    scrap.rotation.y = r() * 6;
  }
  // Road markings, service cabinets, overhead cables, and palm silhouettes.
  for (let i = 0; i < 10; i++)
    box(staticRoot, -9 + i * 2, 0.021, -1, 1.1, 0.022, 2.9, pavement);
  for (const side of [-1, 1])
    for (const z of [-32, -12, 16, 34]) {
      const x = side * 12.5;
      box(staticRoot, x, 0.62, z, 0.71, 1.15, 0.62, metal);
      for (let n = 0; n < 5; n++)
        box(
          staticRoot,
          x - side * 0.363,
          0.45 + n * 0.12,
          z,
          0.035,
          0.03,
          0.43,
          black,
        );
      const tree = new T.Mesh(
        new T.CylinderGeometry(0.13, 0.27, 7.7, 9),
        brick,
      );
      tree.position.set(x, 3.85, z + 3.1);
      tree.rotation.z = 0.045 * side;
      staticRoot.add(tree);
      for (let n = 0; n < 10; n++) {
        const angle = n * 2.399 + z;
        const pts: number[] = [];
        for (let j = 0; j < 10; j++) {
          const f = j / 10,
            k = (j + 1) / 10;
          const A = vec(
              x + Math.cos(angle) * f * 3.1,
              7.6 + Math.sin(f * 3) * 0.65 - f * 0.9,
              z + 3.1 + Math.sin(angle) * f * 3.1,
            ),
            B = vec(
              x + Math.cos(angle) * k * 3.1,
              7.6 + Math.sin(k * 3) * 0.65 - k * 0.9,
              z + 3.1 + Math.sin(angle) * k * 3.1,
            );
          const leaf = 0.35 * Math.sin(k * 3.14);
          for (const q of [-1, 1])
            pts.push(
              ...A.toArray(),
              ...B.toArray(),
              B.x + Math.sin(angle) * leaf * q,
              B.y - 0.27,
              B.z - Math.cos(angle) * leaf * q,
            );
        }
        const geo = new T.BufferGeometry();
        geo.setAttribute("position", new T.Float32BufferAttribute(pts, 3));
        geo.computeVertexNormals();
        geo.setAttribute(
          "uv",
          new T.Float32BufferAttribute(
            new Float32Array((pts.length / 3) * 2),
            2,
          ),
        );
        geo.setIndex(Array.from({ length: pts.length / 3 }, (_, i) => i));
        staticRoot.add(new T.Mesh(geo, palmMat));
      }
    }
  for (const z of [-24, 5, 30])
    for (let n = 0; n < 3; n++) {
      const wire = new T.CatmullRomCurve3([
        vec(-14, 9 + n * 0.23, z),
        vec(-2, 7.3 + n * 0.23, z + 0.3),
        vec(14, 9.5 + n * 0.23, z),
      ]);
      staticRoot.add(
        new T.Mesh(new T.TubeGeometry(wire, 12, 0.022, 4, false), black),
      );
    }
  for (const end of [-1, 1]) {
    const cap = new T.Mesh(new T.PlaneGeometry(32, 15), facadeMat);
    cap.position.set(0, 7.5, end * 48 + 0.15 * -end);
    cap.rotation.y = end < 0 ? 0 : Math.PI;
    staticRoot.add(cap);
  }
  // Batch fixed geometry by material, preserving transforms and UVs.
  staticRoot.updateMatrixWorld(true);
  const batches = new Map<T.Material, T.BufferGeometry[]>();
  staticRoot.traverse((o) => {
    if (o instanceof T.Mesh) {
      const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
      const list = batches.get(o.material) || [];
      list.push(g);
      batches.set(o.material, list);
    }
  });
  scene.remove(staticRoot);
  for (const [m, gs] of batches) {
    const g = mergeGeometries(gs);
    const obj = new T.Mesh(g, m);
    obj.receiveShadow = true;
    obj.castShadow = true;
    scene.add(obj);
    gs.forEach((v) => v.dispose());
  }
  const drumCanvas = document.createElement("canvas");
  drumCanvas.width = 512;
  drumCanvas.height = 256;
  const paint = drumCanvas.getContext("2d")!;
  paint.fillStyle = "#94472b";
  paint.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 9000; i++) {
    const x = r() * 512,
      y = r() * 256;
    paint.fillStyle = r() > 0.5 ? "#332f273d" : "#d7ad7638";
    paint.fillRect(x, y, 1 + r() * 2, r() * 4);
  }
  for (const y of [8, 63, 183, 240]) {
    paint.fillStyle = "#4b3b31";
    paint.fillRect(0, y, 512, 4);
    paint.fillStyle = "#b9996f";
    paint.fillRect(0, y + 4, 512, 2);
  }
  for (const x of [72, 322]) {
    paint.fillStyle = "#c9b993";
    paint.fillRect(x, 88, 92, 68);
    paint.strokeStyle = "#262a24";
    paint.lineWidth = 2;
    paint.strokeRect(x + 4, 92, 84, 60);
    paint.fillStyle = "#752b21";
    paint.font = "bold 15px sans-serif";
    paint.fillText("DANGER", x + 12, 111);
    paint.fillStyle = "#252622";
    paint.font = "bold 11px sans-serif";
    paint.fillText("FLAMMABLE", x + 8, 130);
    paint.fillRect(x + 9, 139, 70, 4);
  }
  const drumTexture = new T.CanvasTexture(drumCanvas);
  drumTexture.colorSpace = T.SRGBColorSpace;
  const explosive = material(0xffffff, 0.48, 0.51);
  explosive.map = drumTexture;
  const lid = material(0x71624c, 0.63, 0.36);
  const barrels = [
    [-4, 13],
    [7, -12],
    [-9, -24],
  ].map(([x, z]) => {
    const b = new T.Mesh(new T.CylinderGeometry(0.61, 0.63, 1.62, 32), [
      explosive,
      lid,
      lid,
    ]);
    b.position.set(x, 0.82, z);
    scene.add(b);
    for (const h of [-0.79, -0.415, 0.43, 0.79]) {
      const hoop = new T.Mesh(new T.TorusGeometry(0.613, 0.026, 6, 32), lid);
      hoop.position.y = h;
      hoop.rotation.x = Math.PI / 2;
      b.add(hoop);
    }
    const cap = new T.Mesh(
      new T.CylinderGeometry(0.094, 0.094, 0.044, 8),
      metal,
    );
    cap.position.set(0.35, 0.823, 0.11);
    b.add(cap);
    return b;
  });
  const cache = new T.Group();
  cache.position.set(-12.5, 0.2, 16);
  staticRoot.add(cache);
  if (assets["energy-crate"])
    cache.add(fitModel(assets["energy-crate"], 1.32, "x", -0.16));
  else box(cache, 0, 0.29, 0, 1.32, 0.56, 0.67, metal);
  walls.push({ x: cache.position.x, z: cache.position.z, w: 1.26, d: 0.66 });
  const cacheIndicator = box(
    scene,
    -12.5,
    0.79,
    16.33,
    0.24,
    0.045,
    0.045,
    glow(0x20ffab, 1.7),
  );
  const exit = box(scene, 23, 1.45, 2, 0.18, 1, 1, glow(0x20ffab, 2));
  archGeometry.dispose();
  function cover(x: number, z: number) {
    if (x < -13.6 && x > -22.6 && z > 6.8 && z < 27.2) return 4.4;
    if (x > (canopyDown ? 14 : 11.1) && x < 24 && Math.abs(z - 2) < 5.3)
      return 4.2;
    return 0;
  }
  return {
    walls,
    panes,
    barrels,
    exit,
    door,
    cover,
    cache,
    cacheIndicator,
    marquee,
    pieces,
    relay,
    collapsedBounds,
    serviceGates,
    showCollapse,
  };
}
export function alien() {
  const g = new T.Group(),
    hide = material(0x606a4b, 0.08, 0.56),
    armor = material(0x4c5661, 0.78, 0.35),
    undersuit = material(0x25272a),
    fang = material(0xc8b48e),
    eyes = glow(0xff401e, 3.5);
  oval(g, 0, 1.49, 0, 0.53, 0.6, 0.35, undersuit);
  oval(g, 0, 1.68, 0.04, 0.57, 0.37, 0.38, armor);
  oval(g, 0, 2.18, 0.09, 0.38, 0.38, 0.35, hide);
  oval(g, 0, 2.03, 0.37, 0.27, 0.15, 0.23, hide);
  for (const s of [-1, 1]) {
    oval(g, s * 0.15, 2.24, 0.39, 0.09, 0.045, 0.05, eyes);
    oval(g, s * 0.23, 2.06, 0.5, 0.04, 0.12, 0.04, fang);
    oval(g, s * 0.34, 2.41, 0, 0.12, 0.16, 0.08, hide).rotation.z = s * -0.6;
    oval(g, s * 0.56, 1.75, 0, 0.27, 0.25, 0.28, armor);
    oval(g, s * 0.62, 1.42, 0.12, 0.21, 0.32, 0.2, hide);
    oval(g, s * 0.59, 1.23, 0.33, 0.15, 0.16, 0.28, undersuit);
    box(g, s * 0.59, 1.28, 0.6, 0.2, 0.23, 0.64, armor);
  }
  // Layered shoulder armour, respiratory snout, tusks, harness, and a mounted blaster.
  const hideDark = material(0x47443c, 0.03, 0.84),
    plate = material(0x555e61, 0.62, 0.48),
    webbing = material(0x37362e, 0.07, 0.87);
  oval(g, 0, 2.035, 0.518, 0.206, 0.113, 0.118, hideDark);
  for (const side of [-1, 1]) {
    oval(g, side * 0.098, 2.041, 0.619, 0.049, 0.043, 0.018, undersuit);
    const tusk = new T.Mesh(new T.ConeGeometry(0.052, 0.227, 9), fang);
    tusk.position.set(side * 0.226, 2.065, 0.464);
    tusk.rotation.z = -side * 0.22;
    g.add(tusk);
    oval(
      g,
      side * 0.176,
      2.278,
      0.338,
      0.182,
      0.06,
      0.105,
      hideDark,
    ).rotation.z = side * 0.19;
    const ear = new T.Mesh(new T.ConeGeometry(0.132, 0.31, 5), hide);
    ear.position.set(side * 0.31, 2.44, -0.015);
    ear.rotation.z = -side * 0.64;
    g.add(ear);
    for (let j = 0; j < 3; j++) {
      const pad = box(
        g,
        side * 0.527,
        1.81 - j * 0.094,
        0.005,
        0.32,
        0.068,
        0.39,
        plate,
      );
      pad.rotation.z = -side * 0.26;
    }
    for (let j = 0; j < 3; j++)
      oval(
        g,
        side * (0.42 + 0.065 * j),
        1.86,
        0.193,
        0.026,
        0.026,
        0.021,
        fang,
      );
    box(g, side * 0.33, 1.65, 0.334, 0.095, 0.57, 0.072, webbing).rotation.z =
      side * -0.22;
    for (let j = 0; j < 3; j++)
      box(
        g,
        side * (0.08 + j * 0.143),
        1.204,
        0.259,
        0.106,
        0.153,
        0.103,
        webbing,
      );
  }
  for (let n = 0; n < 3; n++)
    box(g, 0, 1.72 - n * 0.108, 0.365, 0.37 - n * 0.04, 0.07, 0.067, plate);
  const tube = new T.Mesh(
    new T.CylinderGeometry(0.078, 0.087, 0.54, 14),
    plate,
  );
  tube.rotation.x = Math.PI / 2;
  tube.position.set(-0.58, 1.28, 0.77);
  g.add(tube);
  for (let n = 0; n < 4; n++) {
    const ring = new T.Mesh(
      new T.TorusGeometry(0.083, 0.012, 6, 14),
      undersuit,
    );
    ring.position.set(-0.58, 1.28, 0.76 + n * 0.058);
    g.add(ring);
  }
  const legs = [-1, 1].map((s) => {
    const l = new T.Group();
    g.add(l);
    l.position.set(s * 0.28, 1.13, 0);
    oval(l, 0, -0.25, 0, 0.21, 0.35, 0.23, armor);
    oval(l, 0, -0.65, 0, 0.18, 0.28, 0.18, hide);
    oval(l, 0, -0.96, 0.1, 0.2, 0.18, 0.29, undersuit);
    return l;
  });
  return { g, legs };
}
export function weapon() {
  const g = new T.Group(),
    body = material(0x38414a, 0.53, 0.49),
    slide = material(0x596573, 0.72, 0.34),
    rubber = material(0x393932, 0.11, 0.72),
    trim = material(0xb69b60, 0.6, 0.34),
    dark = material(0x171d24, 0.4, 0.46),
    stitching = material(0x7d7770, 0, 0.94);
  const slideAssembly = new T.Group();
  slideAssembly.name = "Slide";
  g.add(slideAssembly);
  function bevel(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r: number,
    m: T.Material,
  ) {
    const mesh = new T.Mesh(new RoundedBoxGeometry(w, h, d, 2, r), m);
    mesh.position.set(x, y, z);
    g.add(mesh);
    return mesh;
  }
  bevel(0, -0.075, 0.045, 0.128, 0.26, 0.149, 0.025, rubber).rotation.x = -0.26;
  bevel(0, 0.044, -0.12, 0.148, 0.11, 0.49, 0.018, body);
  bevel(0, 0.105, -0.134, 0.14, 0.106, 0.515, 0.018, slide);
  bevel(0, 0.16, -0.15, 0.082, 0.008, 0.42, 0.003, body);
  bevel(0.071, 0.119, -0.16, 0.009, 0.034, 0.103, 0.004, dark);
  bevel(0.076, 0.107, -0.16, 0.004, 0.007, 0.061, 0.002, trim);
  for (const side of [-1, 1]) {
    bevel(side * 0.069, 0.079, -0.181, 0.009, 0.007, 0.32, 0.002, dark);
    for (let i = 0; i < 9; i++) {
      bevel(
        side * 0.071,
        0.112,
        0.09 - i * 0.014,
        0.005,
        0.056,
        0.005,
        0.001,
        dark,
      ).rotation.x = -0.25;
    }
  }
  bevel(0, 0.171, -0.36, 0.018, 0.028, 0.027, 0.003, body);
  bevel(0, 0.184, -0.36, 0.009, 0.007, 0.009, 0.002, trim);
  for (const side of [-1, 1]) {
    bevel(side * 0.041, 0.17, 0.086, 0.022, 0.03, 0.027, 0.003, body);
    oval(g, side * 0.041, 0.175, 0.1, 0.005, 0.005, 0.002, trim);
  }
  for (const part of [...g.children].slice(3)) slideAssembly.add(part);
  const barrel = new T.Mesh(
    new T.CylinderGeometry(0.042, 0.042, 0.08, 24),
    body,
  );
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.103, -0.414);
  g.add(barrel);
  bevel(0, 0.15, 0.13, 0.045, 0.048, 0.045, 0.008, dark);
  bevel(0, -0.087, -0.085, 0.057, 0.024, 0.13, 0.009, body);
  bevel(0, -0.042, -0.145, 0.05, 0.093, 0.027, 0.009, body);
  const gripHand = new T.Group();
  gripHand.name = "GripHand";
  g.add(gripHand);
  const firstGripPart = g.children.length;
  oval(g, 0.032, -0.118, 0.115, 0.096, 0.141, 0.094, rubber);
  for (let i = 0; i < 4; i++) {
    const f = oval(
      g,
      -0.024,
      -0.05 - i * 0.043,
      0.048,
      0.075,
      0.025,
      0.065,
      rubber,
    );
    f.rotation.z = -0.16;
  }
  oval(g, 0.063, -0.164, 0.28, 0.097, 0.097, 0.24, rubber);
  const cuff = bevel(0.051, -0.169, 0.22, 0.186, 0.155, 0.052, 0.025, body);
  cuff.rotation.z = 0.13;
  for (const part of g.children.slice(firstGripPart)) gripHand.add(part);
  const supportHand = new T.Group();
  supportHand.name = "SupportHand";
  g.add(supportHand);
  const gripStart = g.children.length;
  oval(g, -0.058, -0.155, 0.07, 0.043, 0.075, 0.082, rubber);
  oval(g, -0.105, -0.188, 0.15, 0.059, 0.069, 0.119, rubber).rotation.y = -0.32;
  oval(g, -0.128, -0.209, 0.24, 0.062, 0.07, 0.19, rubber).rotation.y = -0.26;
  for (let i = 0; i < 4; i++) {
    const finger = oval(
      g,
      -0.037 + i * 0.004,
      -0.128 - i * 0.029,
      0.028 + i * 0.009,
      0.046,
      0.014,
      0.038,
      rubber,
    );
    finger.rotation.z = 0.21;
    bevel(
      -0.055,
      -0.119 - i * 0.029,
      0.056 + i * 0.009,
      0.018,
      0.004,
      0.014,
      0.002,
      stitching,
    );
  }
  bevel(-0.116, -0.202, 0.21, 0.099, 0.108, 0.032, 0.018, body).rotation.z =
    -0.22;
  for (const part of g.children.slice(gripStart)) supportHand.add(part);
  for (let i = 0; i < 4; i++)
    bevel(
      0.064,
      -0.085 - i * 0.026,
      0.109,
      0.006,
      0.003,
      0.026,
      0.001,
      stitching,
    );
  const flash = new T.Mesh(new T.OctahedronGeometry(0.13), glow(0xffc15c, 5));
  flash.position.set(0, 0.1, -0.5);
  flash.scale.set(0.55, 0.55, 2.5);
  flash.visible = false;
  flash.name = "MuzzleFlash";
  g.add(flash);
  return { g, flash };
}
