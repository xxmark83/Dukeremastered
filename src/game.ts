import { createStreetPhysics, type StreetSave } from "./street-physics";
import {
  rigBoulevardEnemy,
  fitSidearm,
  loadBoulevardModels,
} from "./boulevard-models";
import { createWeather } from "./weather";
import { mountTouch } from "./touch";
import * as T from "three/webgpu";
import { ssgi } from "three/addons/tsl/display/SSGINode.js";
import { ao } from "three/addons/tsl/display/GTAONode.js";
import { traa } from "three/addons/tsl/display/TRAANode.js";
import { dof } from "three/addons/tsl/display/DepthOfFieldNode.js";
import { motionBlur } from "three/addons/tsl/display/MotionBlur.js";
import {
  pass,
  vec3,
  mix,
  mrt,
  velocity,
  output as beauty,
  normalView,
  uniform,
  screenUV,
  float,
  convertToTexture,
  vec4,
} from "three/tsl";
import { bloom } from "three/addons/tsl/display/BloomNode.js";
import { KTX2Loader } from "three/addons/loaders/KTX2Loader.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone as cloneRig } from "three/addons/utils/SkeletonUtils.js";
import { createWorld, vec, glow, material, box } from "./world";
import { fireVolume } from "./volume";
import { Effects } from "./effects";
import { settings, targets } from "./settings";
import { ambience, sfx, acoustics } from "./sound";
export type Saved = {
  version: 1;
  shots?: number[][];
  missiles?: number[][];
  jump?: number;
  height?: number;
  reload?: number;
  cooldown?: number;
  rockets?: number;
  launcher?: boolean;
  door?: number;
  collapseTime?: number;
  relayHealth?: number;
  finale?: "defend" | "exit";
  secret?: boolean;
  street?: StreetSave;
  x: number;
  z: number;
  yaw: number;
  pitch: number;
  health: number;
  ammo: number;
  enemies: number[][];
  barrels: boolean[];
  panes: boolean[];
  time: number;
  saved: string;
};
export type End = "pause" | "dead" | "win";
export async function play(
  host: HTMLElement,
  onMenu: (reason: End) => void,
  saved?: Saved,
  onCheckpoint?: (save: Saved) => void,
) {
  const renderer = new T.WebGPURenderer({
    antialias: !settings.temporal,
    alpha: false,
    trackTimestamp: settings.diagnostics,
  });
  await renderer.init();
  const q = targets[settings.preset],
    canvas = renderer.domElement;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.35;
  let gpuMs: number | undefined,
    timing = false;
  let ratio = Math.min(devicePixelRatio, q.scale);
  renderer.setPixelRatio(ratio);
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = q.shadow > 0;
  renderer.shadowMap.type = T.PCFShadowMap;
  host.innerHTML = "";
  host.append(canvas);
  host.classList.add("active");
  host.classList.toggle("classic", settings.classic);
  const scene = new T.Scene();
  scene.background = new T.Color(0x263039);
  if (settings.fog) scene.fog = new T.FogExp2(0x27323a, 0.019);
  const camera = new T.PerspectiveCamera(
    73,
    innerWidth / innerHeight,
    0.04,
    180,
  );
  camera.rotation.order = "YXZ";
  scene.add(camera);
  const hemi = new T.HemisphereLight(0xcaddef, 0x89776a, 1.3);
  scene.add(hemi);
  const moon = new T.DirectionalLight(0xc2d8fa, 2.25);
  moon.position.set(-20, 42, 18);
  moon.castShadow = q.shadow > 0;
  moon.shadow.mapSize.set(q.shadow, q.shadow);
  Object.assign(moon.shadow.camera, {
    left: -36,
    right: 36,
    top: 50,
    bottom: -50,
    near: 0.1,
    far: 120,
  });
  moon.shadow.normalBias = 0.04;
  scene.add(moon);
  const loader = new T.TextureLoader(),
    models = new GLTFLoader(),
    compressed = new KTX2Loader()
      .setTranscoderPath("/basis/")
      .detectSupport(renderer);
  const [facade, env, pistol, panorama, boulevardModels] = await Promise.all([
    compressed
      .loadAsync("/art/facade.ktx2")
      .catch(() => loader.loadAsync("/art/facade.webp")),
    loader.loadAsync("/art/hollywood.webp"),
    models.loadAsync("/models/pistol.glb"),
    loader.loadAsync("/art/skyline.webp"),
    loadBoulevardModels(models),
  ]);
  panorama.colorSpace = T.SRGBColorSpace;
  panorama.mapping = T.EquirectangularReflectionMapping;
  scene.background = panorama;
  compressed.dispose();
  facade.colorSpace = env.colorSpace = T.SRGBColorSpace;
  facade.anisotropy = 4;
  env.mapping = T.EquirectangularReflectionMapping;
  scene.environment = env;
  scene.environmentIntensity = 0.68;
  const world = createWorld(
    scene,
    settings.reflections,
    facade,
    settings.weather,
    boulevardModels,
  );
  const street = createStreetPhysics(
    scene,
    settings.weather !== "Dry",
    saved?.street,
  );
  const weather = createWeather(
    scene,
    settings.weather,
    q.sparks * 3,
    world.cover,
  );
  world.door.castShadow = true;
  const gun = {
    g: pistol.scene.getObjectByName("ServicePistol") ?? pistol.scene,
    flash: pistol.scene.getObjectByName("MuzzleFlash")!,
    slide: pistol.scene.getObjectByName("Slide")!,
    support: pistol.scene.getObjectByName("SupportHand")!,
  };
  if (boulevardModels.sidearm && gun.g.getObjectByName("GripHand")) {
    for (const node of gun.g.children)
      node.visible = [
        "Slide",
        "GripHand",
        "SupportHand",
        "MuzzleFlash",
      ].includes(node.name);
    for (const node of gun.slide.children) node.visible = false;
    gun.g.add(fitSidearm(boulevardModels.sidearm, gun.slide));
  }
  camera.add(gun.g);
  gun.g.position.set(0.24, -0.24, -0.56);
  gun.g.rotation.y = 0.23;
  gun.g.rotation.z = -0.055;
  gun.g.scale.setScalar(0.85);
  const fill = new T.PointLight(0xffbf79, 0, 15);
  camera.add(fill);
  fill.position.set(0.27, -0.12, -0.9);
  const fx = new Effects(scene, renderer, q.sparks),
    fire = vec(3.9, 0.95, 7.8),
    carLight = new T.PointLight(0xff682e, 65, 21);
  carLight.position.copy(fire);
  scene.add(carLight);
  const volume = fireVolume(q.shadow ? 20 : 10);
  volume.position.copy(fire).add(vec(0, 1.1, 0));
  volume.scale.set(2.15, 3.1, 1.84);
  scene.add(volume);
  if (settings.fog) {
    const plume = fireVolume(q.shadow ? 14 : 7, true);
    plume.position.copy(fire).add(vec(0.2, 3.8, 0));
    plume.scale.set(2.4, 5.6, 2.1);
    scene.add(plume);
  }
  const dust = fireVolume(q.shadow ? 12 : 7, true, true);
  dust.visible = false;
  scene.add(dust);
  const scout = new T.Group();
  scene.add(scout);
  const droneShell = material(0x48515b, 0.64, 0.41);
  box(scout, 0, 0, 0, 1.05, 0.29, 0.61, droneShell);
  for (const side of [-1, 1]) {
    box(scout, side * 0.77, 0.04, 0, 0.57, 0.11, 0.14, droneShell);
    box(scout, side * 1.04, 0.04, 0, 0.54, 0.15, 0.49, droneShell);
    box(scout, side * 1.04, 0.01, 0.27, 0.15, 0.07, 0.07, glow(0x79cfff, 2));
  }
  const search = new T.SpotLight(0xb7e6ff, 0, 24, 0.38, 0.55, 2);
  scout.add(search);
  scene.add(search.target);
  scout.visible = false;
  const pursuer =
    boulevardModels.pursuer &&
    rigBoulevardEnemy(boulevardModels.pursuer, 2.18, false);
  const warden =
    boulevardModels.warden &&
    rigBoulevardEnemy(boulevardModels.warden, 2.36, true);
  if (!pursuer || !warden)
    throw new Error(
      "The new enemy models could not load. Reopen the game online.",
    );
  const enemies = [
    [-2, 11],
    [7, -6],
    [-8, -18],
    [6, -29],
    [19, 2],
    [18, -0.95],
    [19, 5.2],
  ].map(([x, z], i) => {
    const isScout = i === 0;
    const g = cloneRig(isScout || i === 2 || i === 5 ? pursuer : warden);
    g.position.set(x, 0, z);
    if (isScout) g.rotation.y = -Math.PI / 2;
    g.visible = i < 5;
    scene.add(g);
    return {
      g,
      isScout,
      legs: [g.getObjectByName("LegL")!, g.getObjectByName("LegR")!],
      arms: [g.getObjectByName("ArmL")!, g.getObjectByName("ArmR")!],
      head: g.getObjectByName("Head")!,
      upper: g.getObjectByName("Torso")!,
      warning: g.getObjectByName("Charge")!,
      hp: i < 5 ? 3 : 0,
      cool: 2 + i * 0.4,
      death: 0,
      impact: 0,
      hitSide: 0,
      windingUp: false,
      awareness: 0,
      lastSight: false,
      sightTime: 0,
    };
  });
  const pipe = new T.RenderPipeline(renderer),
    mainPass = pass(scene, camera);
  if (settings.temporal || settings.blur || settings.ao || settings.gi)
    mainPass.setMRT(mrt({ output: beauty, velocity, normal: normalView }));
  const output = mainPass.getTextureNode(),
    depth = mainPass.getTextureNode("depth"),
    shock = uniform(0),
    center = uniform(new T.Vector2(0.5, 0.5));
  const radial = screenUV.sub(center);
  const ring = radial
    .length()
    .sub(float(1).sub(shock).mul(0.7))
    .mul(23)
    .sin()
    .mul(shock)
    .mul(0.004);
  const antialiased = settings.temporal
    ? convertToTexture(
        traa(output, depth, mainPass.getTextureNode("velocity"), camera),
      )
    : output;
  let composed: T.Node<"vec4"> = antialiased.sample(
    screenUV.add(radial.mul(ring)),
  );
  if (settings.ao) {
    const occ = ao(depth, mainPass.getTextureNode("normal"), camera);
    occ.resolutionScale = 0.5;
    composed = composed.mul(occ.getTextureNode().r.mul(0.7).add(0.3));
  }
  if (settings.gi) {
    const gi = ssgi(output, depth, mainPass.getTextureNode("normal"), camera);
    gi.resolutionScale = 0.5;
    gi.sliceCount.value = 2;
    gi.stepCount.value = 6;
    composed = composed.add(vec4(gi.getGINode().rgb.mul(0.35), 0));
  }
  if (settings.blur)
    composed = motionBlur(
      convertToTexture(composed),
      mainPass.getTextureNode("velocity").mul(0.35),
      float(6),
    );
  if (settings.dof)
    composed = convertToTexture(
      dof(convertToTexture(composed), mainPass.getViewZNode(), 12, 9, 0.2),
    );
  pipe.outputNode =
    settings.bloom && q.shadow
      ? composed.add(bloom(output, 0.17, 0.34, 1.48))
      : composed;
  const launcher = new T.Group(),
    gunMetal = material(0x47515a, 0.68, 0.38),
    band = material(0x9b8653, 0.6, 0.44);
  const tube = new T.Mesh(
    new T.CylinderGeometry(0.114, 0.129, 0.73, 32),
    gunMetal,
  );
  tube.rotation.x = Math.PI / 2;
  launcher.add(tube);
  for (const z of [-0.36, -0.21, 0.19, 0.34]) {
    const r = new T.Mesh(new T.TorusGeometry(0.117, 0.012, 8, 32), band);
    r.position.z = z;
    launcher.add(r);
  }
  box(launcher, 0, 0.14, -0.24, 0.037, 0.08, 0.04, band);
  box(launcher, 0, 0.135, 0.12, 0.13, 0.06, 0.12, gunMetal);
  camera.add(launcher);
  launcher.position.set(0.27, -0.23, -0.68);
  launcher.rotation.y = 0.18;
  let rocketCount = saved?.rockets ?? 4,
    usingLauncher = saved?.launcher ?? false,
    doorSlide = saved?.door ?? 0,
    doorOpen = doorSlide > 0,
    collapseTime = saved?.collapseTime ?? 0,
    relayHealth = saved?.relayHealth ?? 3,
    finale = saved?.finale ?? null,
    secret = saved?.secret ?? false,
    shake = 0;
  const alarm = new T.PointLight(0xff4630, 0, 13, 2);
  alarm.position.set(20.8, 3.55, 2);
  scene.add(alarm);
  const marker = new T.Mesh(
    new T.TorusGeometry(1.16, 0.045, 7, 48).rotateX(-Math.PI / 2),
    glow(0x24ffb9, 2.4),
  );
  marker.position.set(7.7, 0.063, 12.7);
  marker.visible = finale === "exit";
  scene.add(marker);
  const blast = fireVolume(q.shadow ? 20 : 10);
  scene.add(blast);
  blast.visible = false;
  let blastAge = 2;
  const rocketGeo = new T.CapsuleGeometry(0.08, 0.38, 4, 8),
    rocketMat = glow(0xff7541, 1.5);
  const rockets: { mesh: T.Mesh; velocity: T.Vector3; life: number }[] = [];
  const cases = Array.from({ length: 16 }, () => {
    const mesh = new T.Mesh(
      new T.CylinderGeometry(0.015, 0.017, 0.065, 8),
      band,
    );
    scene.add(mesh);
    mesh.visible = false;
    return { mesh, v: vec(), life: 0 };
  });
  let nextCase = 0;
  const hud = document.createElement("div");
  hud.className = "hud";
  hud.innerHTML =
    '<div class="objective"></div><button class="pausebtn" aria-label="Pause encounter">Ⅱ</button><div class="diagnostics"></div><div class="aim">+</div><div class="vitals"><small>HEALTH</small> <b></b></div><div class="ammo"><small>PISTOL</small> <b></b> <small>/ ∞</small></div>';
  host.append(hud);
  const el = (s: string) => hud.querySelector<HTMLElement>(s)!;
  let health = saved?.health ?? 100,
    ammo = saved?.ammo ?? 12,
    yaw = saved?.yaw ?? -0.39,
    pitch = saved?.pitch ?? 0,
    elapsed = saved?.time ?? 0,
    objectiveMessageUntil = 0,
    jump = saved?.jump ?? 0,
    height = saved?.height ?? 0,
    shot = saved?.cooldown ?? 0,
    reload = saved?.reload ?? 0,
    step = 0,
    held = false,
    touchFire = false,
    touchSprint = false,
    precision = false,
    crouching = false,
    ads = 0,
    stance = 0,
    paused = false,
    dead = false,
    aimX = 0,
    aimY = 0,
    last = performance.now(),
    avg = 0.016,
    samples = 0,
    padUse = false,
    padPause = false;
  camera.position.set(saved?.x ?? -3.5, 1.68, saved?.z ?? 22);
  if (saved) {
    enemies.forEach((e, i) => {
      const a = saved.enemies[i];
      if (a) {
        e.hp = a[0];
        e.g.position.set(a[1], 0, a[2]);
        e.g.visible = e.hp > 0;
      }
    });
    world.barrels.forEach((b, i) => (b.visible = saved.barrels[i] ?? true));
    world.panes.forEach((b, i) => (b.visible = saved.panes[i] ?? true));
  }
  const keys = new Set<string>(),
    ray = new T.Raycaster(),
    projectiles: { mesh: T.Mesh; v: T.Vector3; life: number }[] = [],
    marks: T.Mesh[] = [];
  const tracer = new T.MeshBasicMaterial({ color: 0xff9b58 }),
    bolt = new T.SphereGeometry(0.09, 6, 6),
    markMat = new T.MeshBasicMaterial({
      color: 0x15120f,
      side: T.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
    markGeo = new T.CircleGeometry(0.075, 8);
  for (const [list, kind] of [
    [saved?.shots, "bolt"],
    [saved?.missiles, "rocket"],
  ] as const) {
    for (const a of list || []) {
      const mesh =
        kind === "bolt"
          ? new T.Mesh(bolt, tracer)
          : new T.Mesh(rocketGeo, rocketMat);
      mesh.position.set(a[0], a[1], a[2]);
      scene.add(mesh);
      const v = vec(a[3], a[4], a[5]);
      if (kind === "bolt") projectiles.push({ mesh, v, life: a[6] });
      else rockets.push({ mesh, velocity: v, life: a[6] });
    }
  }
  const kills = () => defenders.filter((e) => e.hp <= 0).length;
  function behindMarquee() {
    return (
      camera.position.x > 14.5 &&
      camera.position.z > -3 &&
      camera.position.z < 7
    );
  }
  const defenders = enemies.slice(0, 5);
  const reinforcements = enemies.slice(5);
  const nearbyMarker = () => camera.position.distanceTo(marker.position) < 2.45;
  function missionText() {
    if (elapsed < objectiveMessageUntil) return "SECRET CACHE  ·  +3 ROCKETS";
    if (finale === "exit") return "REACH THE GREEN EXTRACTION RING";
    if (finale === "defend")
      return (
        "STOP THE REINFORCEMENTS  ·  " +
        reinforcements.filter((e) => e.hp > 0).length +
        " LEFT"
      );
    const count = kills();
    if (count < 5) return "CLEAR THE BOULEVARD  ·  " + count + " / 5";
    return collapseTime && !behindMarquee()
      ? "FRONT BLOCKED  ·  ENTER THROUGH A SIDE ALLEY"
      : "ACTIVATE THE BOX OFFICE SWITCH  ·  E";
  }
  function hudUpdate() {
    world.cacheIndicator.visible = !secret;
    gun.g.visible = !usingLauncher;
    launcher.visible = usingLauncher;
    el(".ammo small").textContent = usingLauncher ? "RPG" : "PISTOL";
    el(".ammo small:last-child").textContent = usingLauncher ? "" : "/ ∞";
    el(".vitals b").textContent = String(Math.max(0, Math.ceil(health)));
    el(".ammo b").textContent =
      reload > 0
        ? "…"
        : String(usingLauncher ? rocketCount : ammo).padStart(2, "0");
    el(".objective").textContent = missionText();
  }
  function insideRubble(x: number, z: number, r = 0) {
    const bounds = world.collapsedBounds;
    return (
      Math.abs(x - bounds.x) < bounds.w / 2 + r &&
      Math.abs(z - bounds.z) < bounds.d / 2 + r
    );
  }
  function collideWorld(x: number, z: number, r = 0.35) {
    return (
      Math.abs(x) > 24 ||
      Math.abs(z) > 47 ||
      world.walls.some(
        (b) =>
          Math.abs(x - b.x) < b.w / 2 + r && Math.abs(z - b.z) < b.d / 2 + r,
      ) ||
      (collapseTime > 0 && insideRubble(x, z, r)) ||
      (collapseTime < 1 &&
        world.serviceGates.some(
          ({ gate }) =>
            Math.abs(x - gate.position.x) < 2.05 + r &&
            Math.abs(z - gate.position.z) < 0.25 + r,
        )) ||
      (!collapseTime &&
        Math.abs(x - 14) < 0.12 + r &&
        Math.abs(z - world.door.position.z) < 1.98 + r) ||
      world.panes.some(
        (b) =>
          b.visible &&
          Math.abs(x - b.position.x) < r + 0.05 &&
          Math.abs(z - b.position.z) < 1.2 + r,
      )
    );
  }
  function collide(x: number, z: number, r = 0.35) {
    return collideWorld(x, z, r) || street.blocked(x, z, r);
  }
  function move(p: T.Vector3, dx: number, dz: number) {
    if (!collide(p.x + dx, p.z)) p.x += dx;
    if (!collide(p.x, p.z + dz)) p.z += dz;
  }
  function end(reason: End) {
    if (paused) return;
    paused = true;
    dead = reason !== "pause";
    touch.reset();
    held = false;
    keys.clear();
    aimX = aimY = 0;
    document.exitPointerLock?.();
    ambience(false);
    onMenu(reason);
  }
  function loading() {
    if (!usingLauncher && !reload && ammo < 12) {
      reload = 1.05;
      sfx("reload");
      hudUpdate();
    }
  }
  function swap(value: boolean) {
    usingLauncher = value;
    reload = 0;
    sfx("reload");
    hudUpdate();
  }
  function interact() {
    if (
      !collapseTime &&
      Math.hypot(camera.position.x - 14, camera.position.z - 2) < 3.8
    ) {
      if (doorOpen && Math.abs(camera.position.x - 14) < 0.7) return;
      doorOpen = !doorOpen;
      sfx("reload");
      return;
    }
    if (
      !secret &&
      Math.hypot(
        camera.position.x - world.cache.position.x,
        camera.position.z - world.cache.position.z,
      ) < 2.2
    ) {
      secret = true;
      rocketCount += 3;
      health = Math.min(100, health + 30);
      sfx("ui");
      objectiveMessageUntil = elapsed + 1.9;
      hudUpdate();
      return;
    }
    if (finale === "exit" && nearbyMarker()) end("win");
    if (
      finale ||
      kills() !== 5 ||
      camera.position.distanceTo(world.exit.position) >= 3.3
    )
      return;
    finale = "defend";
    for (const [index, e] of reinforcements.entries()) {
      e.hp = 3;
      e.g.visible = true;
      e.cool = 1.6 + index * 0.8;
      if (collapseTime) e.g.position.set(17.8, 0, index === 0 ? -4.6 : 8.7);
    }
    health = Math.max(health, 60);
    ammo = 12;
    reload = 0;
    sfx("charge", -0.25);
    hudUpdate();
    onCheckpoint?.(snapshot());
  }
  function damage(e: (typeof enemies)[number], v: number, at?: T.Vector3) {
    if (e.hp <= 0) return;
    e.hp -= v;
    e.impact = 0.22;
    if (at)
      e.hitSide =
        Math.sign(
          (at.x - e.g.position.x) * Math.cos(e.g.rotation.y) -
            (at.z - e.g.position.z) * Math.sin(e.g.rotation.y),
        ) || 1;
    else e.hitSide = 1;
    if (e.hp <= 0) {
      e.death = 0.65;
      sfx("hit");
      fx.smoke(e.g.position.clone().add(vec(0, 1.4, 0)));
    }
  }
  function damageRelay(amount: number) {
    if (collapseTime) return;
    relayHealth = Math.max(0, relayHealth - amount);
    fx.burst(world.relay.position, false);
    if (relayHealth > 0) return;
    collapseTime = 0.001;
    const b = world.collapsedBounds;
    if (insideRubble(camera.position.x, camera.position.z, 0.35))
      camera.position.x =
        b.x + Math.sign(camera.position.x - b.x || -1) * (b.w / 2 + 0.38);
    for (const enemy of enemies) {
      if (insideRubble(enemy.g.position.x, enemy.g.position.z, 0.35))
        enemy.g.position.x =
          b.x + Math.sign(enemy.g.position.x - b.x || 1) * (b.w / 2 + 0.38);
    }
    const at = vec(11.9, 1, 2.1);
    street.blast(at, 12.2, camera.position);
    fx.burst(at, true);
    sfx("boom", 0.2, camera.position.distanceTo(at));
    shake = 0.055;
    world.door.visible = false;
    for (const pane of world.panes) pane.visible = false;
    hudUpdate();
  }
  function explode(at: T.Vector3, energy: number) {
    street.blast(at, energy, camera.position);
    const distance = camera.position.distanceTo(at);
    sfx(
      "boom",
      Math.sin(
        Math.atan2(at.x - camera.position.x, at.z - camera.position.z) - yaw,
      ),
      distance,
    );
    fx.burst(at, true);
    blast.position.copy(at).add(vec(0, 0.35, 0));
    blast.visible = true;
    blastAge = 0;
    shake = Math.min(0.09, 1 / (distance + 1));
    const screen = at.clone().project(camera);
    center.value.set(screen.x * 0.5 + 0.5, 0.5 - screen.y * 0.5);
    shock.value = 1;
    const scorch = new T.Mesh(markGeo, markMat);
    scorch.scale.setScalar(16);
    scorch.position.copy(at);
    scorch.position.y = 0.019;
    scorch.rotation.x = -Math.PI / 2;
    scene.add(scorch);
    marks.push(scorch);
    if (marks.length > 60) scene.remove(marks.shift()!);
    enemies
      .filter((e) => e.g.position.distanceTo(at) < energy)
      .forEach((e) => damage(e, 4));
    for (const pane of world.panes)
      if (pane.position.distanceTo(at) < energy) pane.visible = false;
    for (const barrel of world.barrels)
      if (barrel.visible && barrel.position.distanceTo(at) < energy) {
        barrel.visible = false;
        fx.burst(barrel.position, true);
      }
    if (distance < 3.6) {
      health -= Math.ceil((3.6 - distance) * 9);
      if (health <= 0) end("dead");
    }
    if (world.relay.position.distanceTo(at) < 4.8) damageRelay(3);
    hudUpdate();
  }
  function shoot() {
    if (paused || shot > 0 || reload > 0) return;
    if (usingLauncher) {
      if (!rocketCount) {
        swap(false);
        return;
      }
      rocketCount--;
      shot = 0.65;
      const mesh = new T.Mesh(rocketGeo, rocketMat);
      const dir = vec(0, 0, -1).applyQuaternion(camera.quaternion);
      mesh.position.copy(camera.position).addScaledVector(dir, 0.72);
      mesh.quaternion.setFromUnitVectors(vec(0, 1, 0), dir);
      scene.add(mesh);
      rockets.push({ mesh, velocity: dir.multiplyScalar(24), life: 3 });
      sfx("shot");
      hudUpdate();
      return;
    }
    if (!ammo) {
      loading();
      return;
    }
    ammo--;
    const casing = cases[nextCase++ % cases.length];
    casing.mesh.visible = true;
    casing.life = 1.6;
    casing.mesh.position
      .copy(camera.position)
      .add(vec(0.27, -0.17, -0.41).applyQuaternion(camera.quaternion));
    casing.v.set(1.7, 1.2, 0.25).applyQuaternion(camera.quaternion);
    shot = 0.24;
    sfx("shot");
    camera.updateMatrixWorld();
    ray.far = Infinity;
    ray.setFromCamera(new T.Vector2(), camera);
    const targets: T.Object3D[] = [
      world.door,
      world.relay,
      world.marquee,
      world.pieces,
      ...world.barrels,
      ...world.panes,
      ...street.targets(),
      ...enemies.filter((e) => e.hp > 0).map((e) => e.g),
      ...scene.children.filter((o) => o instanceof T.Mesh && o.receiveShadow),
    ];
    const hit = ray.intersectObjects(
      targets.filter((x) => x.visible),
      true,
    )[0];
    if (hit) {
      const e = enemies.find((e) => e.g.getObjectById(hit.object.id));
      if (hit.object === world.relay) {
        damageRelay(1);
      } else if (
        street.impact(hit.object, hit.point, ray.ray.direction, camera.position)
      ) {
        fx.burst(hit.point, false);
      } else if (e) {
        damage(e, 1, hit.point);
        sfx("armor", Math.sin(e.g.rotation.y - yaw), hit.distance);
        fx.burst(hit.point, false);
      } else if (world.barrels.some((b) => b.getObjectById(hit.object.id))) {
        const barrel = world.barrels.find((b) =>
          b.getObjectById(hit.object.id),
        )!;
        barrel.visible = false;
        explode(barrel.position, 8);
      } else if (world.panes.some((b) => b === hit.object)) {
        hit.object.visible = false;
        sfx("glass");
        fx.burst(hit.point, false);
      } else if (hit.face) {
        const m = new T.Mesh(markGeo, markMat);
        m.position.copy(hit.point);
        m.lookAt(
          hit.point
            .clone()
            .add(
              hit.face.normal
                .clone()
                .transformDirection(hit.object.matrixWorld),
            ),
        );
        m.translateZ(0.008);
        scene.add(m);
        marks.push(m);
        if (marks.length > 60) scene.remove(marks.shift()!);
        fx.burst(hit.point, false);
      }
    }
    hudUpdate();
  }
  function look(dx: number, dy: number) {
    yaw -= dx * 0.002 * settings.sensitivity;
    pitch = Math.max(
      -1.3,
      Math.min(1.3, pitch - dy * 0.002 * settings.sensitivity),
    );
  }
  const abort = new AbortController(),
    opt = { signal: abort.signal };
  function pointer() {
    if (matchMedia("(pointer:fine)").matches) {
      try {
        canvas.requestPointerLock()?.catch(() => {});
      } catch {}
    }
  }
  window.addEventListener(
    "keydown",
    (e) => {
      if (paused) return;
      if (
        [
          "Space",
          "ArrowUp",
          "ArrowDown",
          "ArrowLeft",
          "ArrowRight",
          "Tab",
        ].includes(e.code)
      )
        e.preventDefault();
      keys.add(e.code);
      if (e.code === "Escape") end("pause");
      if (e.code === "Digit1") swap(false);
      if (e.code === "Digit2") swap(true);
      if (e.code === "KeyR") loading();
      if (e.code === "KeyE") interact();
      if (e.code === "Space" && height <= 0.001) jump = 5.1;
    },
    opt,
  );
  window.addEventListener("keyup", (e) => keys.delete(e.code), opt);
  window.addEventListener("blur", () => end("pause"), opt);
  window.addEventListener(
    "mousemove",
    (e) => {
      if (
        !paused &&
        (document.pointerLockElement === canvas || e.buttons === 1)
      )
        look(e.movementX, e.movementY);
    },
    opt,
  );
  canvas.addEventListener(
    "mousedown",
    (e) => {
      if (e.button === 0 && !paused) {
        pointer();
        held = true;
        shoot();
      }
    },
    opt,
  );
  window.addEventListener("mouseup", () => (held = false), opt);
  document.addEventListener(
    "pointerlockchange",
    () => {
      if (!document.pointerLockElement && !paused) end("pause");
    },
    opt,
  );
  let oldAlpha: number | null = null,
    oldBeta: number | null = null;
  if (settings.gyro)
    window.addEventListener(
      "deviceorientation",
      (e) => {
        if (paused || e.alpha === null || e.beta === null) {
          oldAlpha = oldBeta = null;
          return;
        }
        if (oldAlpha !== null && oldBeta !== null) {
          const dx = ((e.alpha - oldAlpha + 540) % 360) - 180,
            dy = e.beta - oldBeta;
          look(-dx * 5, -dy * 5);
        }
        oldAlpha = e.alpha;
        oldBeta = e.beta;
      },
      opt,
    );
  const touch = mountTouch(
    hud,
    {
      move(x, y, run) {
        aimX = x;
        aimY = y;
        touchSprint = run;
      },
      look(x, y) {
        if (!paused)
          look(x * (precision ? 1.05 : 2), y * (precision ? 1.05 : 2));
      },
      action(action, active) {
        switch (action) {
          case "fire":
            touchFire = active;
            if (active) shoot();
            break;
          case "aim":
            precision = active;
            break;
          case "crouch":
            crouching = active;
            break;
          case "reload":
            if (active) loading();
            break;
          case "swap":
            if (active) swap(!usingLauncher);
            break;
          case "jump":
            if (active && height <= 0.001) jump = 5.1;
            break;
          case "use":
            if (active) interact();
            break;
        }
      },
    },
    true,
  );
  el(".pausebtn").onclick = () => end("pause");
  function resize() {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  }
  window.addEventListener("resize", resize, opt);
  function tick(dt: number) {
    elapsed += dt;
    doorSlide = T.MathUtils.damp(doorSlide, doorOpen ? 1 : 0, 4, dt);
    world.door.position.z = 2 + doorSlide * 4.25;
    if (collapseTime) {
      collapseTime = Math.min(14, collapseTime + dt);
      world.showCollapse(Math.min(1, collapseTime), elapsed);
      dust.visible = collapseTime < 5.6;
      if (dust.visible) {
        const age = collapseTime;
        dust.position.set(
          11.2 - age * 0.62,
          0.58 + age * 0.087,
          2.1 + age * 0.31,
        );
        dust.scale.set(3.2 + age * 1.45, 1.25 + age * 0.32, 7.2 + age * 0.53);
        dust.opacity.value =
          T.MathUtils.smoothstep(age, 0, 0.21) *
          (1 - T.MathUtils.smoothstep(age, 1.1, 5.6)) *
          0.68;
      }
    }
    const sweep = (elapsed % 25) / 25;
    scout.visible = sweep < 0.59;
    scout.position.set(
      -14 + sweep * 56,
      12 + Math.sin(sweep * 7) * 1.25,
      -13 + sweep * 19,
    );
    scout.rotation.y = 0.27;
    search.intensity = scout.visible ? 195 : 0;
    search.target.position.set(
      scout.position.x + 2 * Math.sin(sweep * 15),
      0,
      scout.position.z + 1.2,
    );

    shock.value = Math.max(0, shock.value - dt * 1.6);
    shake *= Math.exp(-dt * 9);
    blastAge += dt;
    blast.visible = blastAge < 0.8;
    if (blast.visible)
      blast.scale.setScalar(
        0.6 + 5 * Math.sin(Math.min(1, blastAge / 0.8) * Math.PI),
      );
    for (const c of cases) {
      if (c.life <= 0) continue;
      c.life -= dt;
      c.v.y -= dt * 9.8;
      c.mesh.position.addScaledVector(c.v, dt);
      if (c.mesh.position.y < 0.03) {
        c.mesh.position.y = 0.03;
        if (c.v.y < -1.5)
          sfx("case", 0.45, camera.position.distanceTo(c.mesh.position));
        c.v.y = Math.abs(c.v.y) * 0.3;
        c.v.x *= 0.48;
        c.v.z *= 0.48;
      }
      const spin = Math.min(1, c.v.length());
      c.mesh.rotation.x += dt * 8 * spin;
      c.mesh.rotation.z += dt * 4 * spin;
      c.mesh.visible = c.life > 0;
    }
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      r.life -= dt;
      const prev = r.mesh.position.clone();
      r.mesh.position.addScaledVector(r.velocity, dt);
      const pos = r.mesh.position;
      const distance = prev.distanceTo(pos);
      ray.set(prev, r.velocity.clone().normalize());
      ray.far = distance;
      const solid = ray.intersectObjects(
        [
          ...world.barrels.filter((b) => b.visible),
          ...street.targets(),
          ...[
            world.relay,
            world.marquee,
            world.pieces,
            ...world.serviceGates.map(({ gate }) => gate),
          ].filter((o) => o.visible),
          ...scene.children.filter(
            (o) => o instanceof T.Mesh && o.receiveShadow,
          ),
          ...enemies.filter((e) => e.hp > 0).map((e) => e.g),
        ],
        true,
      )[0];
      ray.far = Infinity;
      if (solid || r.life <= 0 || collide(pos.x, pos.z, 0.07)) {
        explode(solid?.point ?? pos, 9);
        scene.remove(r.mesh);
        rockets.splice(i, 1);
      } else if (Math.floor(elapsed * 18) !== Math.floor((elapsed - dt) * 18))
        fx.smoke(pos);
    }
    shot = Math.max(0, shot - dt);
    if (reload > 0) {
      reload = Math.max(0, reload - dt);
      if (!reload) {
        ammo = 12;
        hudUpdate();
      }
    }
    launcher.rotation.x = shot * 0.27;
    const pad = navigator.getGamepads?.()[0];
    const axis = (i: number) =>
      Math.abs(pad?.axes[i] ?? 0) > 0.16 ? pad!.axes[i] : 0;
    let forward =
        Number(keys.has("KeyW") || keys.has("ArrowUp")) -
        Number(keys.has("KeyS") || keys.has("ArrowDown")) +
        aimY -
        axis(1),
      side =
        Number(keys.has("KeyD")) - Number(keys.has("KeyA")) + aimX + axis(0);
    const len = Math.max(1, Math.hypot(forward, side));
    forward /= len;
    side /= len;
    yaw +=
      (Number(keys.has("ArrowLeft")) - Number(keys.has("ArrowRight"))) *
      dt *
      1.9;
    look(axis(2) * dt * 1250, axis(3) * dt * 1050);
    if (pad?.buttons[9]?.pressed && !padPause) end("pause");
    padPause = !!pad?.buttons[9]?.pressed;
    if (pad?.buttons[0]?.pressed && !padUse) interact();
    padUse = !!pad?.buttons[0]?.pressed;
    camera.rotation.set(
      pitch + Math.sin(elapsed * 67) * shake,
      yaw,
      Math.sin(elapsed * 53) * shake * 0.4,
      "YXZ",
    );
    const speed =
      (crouching
        ? 3.2
        : precision
          ? 4.7
          : touchSprint || keys.has("ShiftLeft")
            ? 10
            : 6.7) * dt;
    const nextAds = T.MathUtils.damp(ads, precision ? 1 : 0, 17, dt);
    if (Math.abs(nextAds - ads) > 0.0001) {
      ads = nextAds;
      camera.fov = 73 - 23 * ads;
      camera.updateProjectionMatrix();
    }
    stance = T.MathUtils.damp(stance, crouching ? 1 : 0, 16, dt);
    const previousX = camera.position.x,
      previousZ = camera.position.z;
    move(
      camera.position,
      (-Math.sin(yaw) * forward + Math.cos(yaw) * side) * speed,
      (-Math.cos(yaw) * forward - Math.sin(yaw) * side) * speed,
    );
    street.tick(
      dt,
      camera.position,
      camera.position.x - previousX,
      camera.position.z - previousZ,
      elapsed,
      collideWorld,
    );
    height = Math.max(0, height + jump * dt);
    jump = height > 0 ? jump - 12 * dt : 0;
    if (finale === "defend" && reinforcements.every((e) => e.hp <= 0)) {
      finale = "exit";
      marker.visible = true;
      sfx("ui");
      hudUpdate();
    }
    alarm.intensity =
      finale === "defend" ? 42 + Math.sin(elapsed * 3.1) * 12 : 0;
    if (marker.visible)
      marker.scale.setScalar(1 + Math.sin(elapsed * 3) * 0.06);
    const objective = el(".objective");
    const instruction = missionText();
    if (objective.textContent !== instruction)
      objective.textContent = instruction;
    const moving = Math.hypot(forward, side);
    step += moving * dt * 9;
    if (step > Math.PI) {
      sfx("step");
      step -= Math.PI;
    }
    camera.position.y =
      1.68 - stance * 0.68 + height + Math.sin(step * 2) * 0.025 * moving;
    if (held || touchFire || pad?.buttons[7]?.pressed) shoot();
    const firing = !usingLauncher && shot > 0.18;
    const recoil = !usingLauncher ? shot / 0.24 : 0;
    const reloading = reload > 0 ? Math.sin(Math.PI * (1 - reload / 1.05)) : 0;
    gun.flash.visible = firing;
    gun.slide.position.z =
      0.073 * Math.max(0, 1 - (0.24 - shot) / 0.064) * Number(firing);
    gun.support.position.set(
      -0.038 * reloading,
      -0.13 * reloading,
      0.035 * reloading,
    );
    gun.support.rotation.x = -0.52 * reloading;
    fill.intensity = gun.flash.visible ? 45 : 0;
    gun.g.rotation.x = recoil * (0.21 - 0.12 * ads) - 0.59 * reloading;
    gun.g.position.z = -0.56 + recoil * (0.064 - 0.031 * ads);
    gun.g.rotation.y = 0.23 * (1 - ads);
    gun.g.rotation.z = -0.055 * (1 - ads) + 0.24 * reloading;
    launcher.position.x = 0.27 - 0.2 * ads;
    gun.g.position.x = 0.24 * (1 - ads) + Math.cos(step) * 0.013 * moving;
    gun.g.position.y = -0.24 + 0.087 * ads + Math.sin(step) * 0.011 * moving;
    for (const [i, e] of enemies.entries()) {
      if (e.hp <= 0) {
        if (e.death > 0) {
          e.death -= dt;
          e.g.rotation.z =
            e.hitSide * Math.min(1.48, Math.abs(e.g.rotation.z) + dt * 2.8);
          e.warning.visible = false;
          e.g.position.y = Math.max(-0.51, e.g.position.y - dt);
        }
        continue;
      }
      e.head.rotation.y = Math.sin(elapsed * 2 + i) * 0.095;
      e.impact = Math.max(0, e.impact - dt);
      const reaction = Math.sin((Math.PI * e.impact) / 0.22);
      const torso = e.upper;
      torso.rotation.z = 0.23 * reaction * e.hitSide;
      const dx = camera.position.x - e.g.position.x,
        dz = camera.position.z - e.g.position.z,
        dist = Math.hypot(dx, dz);
      if (dist > 38) continue;
      e.sightTime -= dt;
      if (e.sightTime <= 0) {
        e.sightTime = 0.16 + i * 0.011;
        e.lastSight = dist < 27;
        for (
          let distance = 0.45;
          e.lastSight && distance < dist - 0.32;
          distance += 0.48
        )
          e.lastSight = !collide(
            e.g.position.x + (dx * distance) / dist,
            e.g.position.z + (dz * distance) / dist,
            0.03,
          );
      }
      const facing =
        Math.sin(e.g.rotation.y) * dx + Math.cos(e.g.rotation.y) * dz;
      if (
        e.lastSight &&
        (!e.isScout || facing > dist * 0.38 || dist < 4 || shot > 0)
      )
        e.awareness = 4;
      else e.awareness = Math.max(0, e.awareness - dt);
      const canAttack = e.lastSight && e.awareness > 0 && dist < 24;
      {
        const patrolBeat =
          Math.floor(elapsed * 1.7) !== Math.floor((elapsed - dt) * 1.7);
        if (e.isScout && patrolBeat && dist < 15 && e.awareness === 0) {
          const pan =
            (-dx * Math.cos(yaw) + dz * Math.sin(yaw)) / Math.max(1, dist);
          sfx("case", pan, dist);
        }
        const warning = canAttack && e.cool <= 0.54;
        if (warning && !e.windingUp)
          sfx("charge", Math.sin(e.g.rotation.y - yaw), dist);
        e.windingUp = warning;
        e.warning.visible = warning;
        const aim = warning ? Math.max(0, 1 - e.cool / 0.54) : 0;
        e.arms[0].rotation.x = T.MathUtils.damp(
          e.arms[0].rotation.x,
          -1.47 * aim,
          16,
          dt,
        );
        e.arms[1].rotation.x = T.MathUtils.damp(
          e.arms[1].rotation.x,
          -0.55 * aim,
          16,
          dt,
        );
        e.upper.rotation.x = -0.11 * aim + 0.23 * reaction;
      }
      let goalX = camera.position.x,
        goalZ = camera.position.z;
      let speed = 1.25,
        stop = 5;
      if (
        collapseTime &&
        i > 0 &&
        i < 5 &&
        !e.lastSight &&
        e.g.position.x < 14
      ) {
        goalX = 10.4;
        goalZ = i % 2 ? -4.6 : 8.6;
        speed = 2.05;
        stop = 0.45;
      } else if (e.isScout && e.awareness === 0) {
        goalX = -2.7 + Math.sin(elapsed * 0.44) * 2.1;
        goalZ = 8.9 + Math.cos(elapsed * 0.44) * 2.1;
        speed = 0.8;
        stop = 0.3;
      }
      const gx = goalX - e.g.position.x,
        gz = goalZ - e.g.position.z;
      const goalDist = Math.hypot(gx, gz);
      if (goalDist > stop) {
        const vx = (gx / goalDist) * dt * speed,
          vz = (gz / goalDist) * dt * speed;
        move(e.g.position, vx, vz);
      }
      if (canAttack || goalDist > stop)
        e.g.rotation.y = Math.atan2(canAttack ? dx : gx, canAttack ? dz : gz);
      e.legs.forEach(
        (l, j) =>
          (l.rotation.x = Math.sin(elapsed * 6 + i + j * Math.PI) * 0.41),
      );
      e.cool -= dt;
      if (e.cool < 0 && canAttack) {
        e.cool = 2.1 + i * 0.24;
        const p = e.warning.getWorldPosition(new T.Vector3()),
          b = new T.Mesh(bolt, tracer);
        b.position.copy(p);
        scene.add(b);
        projectiles.push({
          mesh: b,
          v: camera.position.clone().sub(p).normalize().multiplyScalar(9),
          life: 2.8,
        });
        sfx("hit", Math.sin(e.g.rotation.y - yaw), dist);
      }
    }
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const b = projectiles[i];
      b.life -= dt;
      b.mesh.position.addScaledVector(b.v, dt);
      if (b.mesh.position.distanceTo(camera.position) < 0.6) {
        health -= 7;
        b.life = 0;
        hudUpdate();
        if (health <= 0) end("dead");
      }
      if (b.life <= 0 || collide(b.mesh.position.x, b.mesh.position.z, 0.03)) {
        scene.remove(b.mesh);
        projectiles.splice(i, 1);
      }
    }
    const covered = world.cover(camera.position.x, camera.position.z) > 0;
    acoustics(covered);
    carLight.intensity = 72 + Math.sin(elapsed * 16) * 15;
    if (Math.floor(elapsed * 9) !== Math.floor((elapsed - dt) * 9))
      fx.smoke(fire);
    const prompt = el(".aim");
    let use = "";
    if (
      !collapseTime &&
      Math.hypot(camera.position.x - 14, camera.position.z - 2) < 3.8
    )
      use = doorOpen ? "Close door" : "Open door";
    else if (
      !finale &&
      kills() === 5 &&
      camera.position.distanceTo(world.exit.position) < 3.3
    )
      use = "Activate switch";
    else if (finale === "exit" && nearbyMarker()) use = "Extract";
    prompt.textContent = use ? "[E] " + use : "+";
    prompt.classList.toggle("use", !!use);
  }
  function snapshot(): Saved {
    return {
      version: 1,
      shots: projectiles.map((p) => [
        ...p.mesh.position.toArray(),
        ...p.v.toArray(),
        p.life,
      ]),
      missiles: rockets.map((p) => [
        ...p.mesh.position.toArray(),
        ...p.velocity.toArray(),
        p.life,
      ]),
      jump,
      height,
      reload,
      cooldown: shot,
      rockets: rocketCount,
      launcher: usingLauncher,
      door: doorSlide,
      collapseTime,
      relayHealth,
      finale: finale ?? undefined,
      secret,
      street: street.save(),
      x: camera.position.x,
      z: camera.position.z,
      yaw,
      pitch,
      health,
      ammo,
      time: elapsed,
      saved: new Date().toISOString(),
      enemies: enemies.map((e) => [e.hp, e.g.position.x, e.g.position.z]),
      barrels: world.barrels.map((b) => b.visible),
      panes: world.panes.map((b) => b.visible),
    };
  }
  if (collapseTime) {
    world.showCollapse(Math.min(1, collapseTime), elapsed);
    world.door.visible = false;
    for (const pane of world.panes) pane.visible = false;
  }
  hudUpdate();
  ambience(true);
  await renderer.compileAsync(scene, camera);
  let accumulator = 0;
  last = performance.now();
  renderer.setAnimationLoop(() => {
    const now = performance.now(),
      raw = (now - last) / 1000;
    last = now;
    if (paused) return;
    avg += 0.035 * (raw - avg);
    if (++samples % 120 === 0) {
      const next = Math.max(
        0.55,
        Math.min(
          q.scale,
          devicePixelRatio,
          ratio + (avg > 0.023 ? -0.12 : avg < 0.015 ? 0.055 : 0),
        ),
      );
      if (Math.abs(next - ratio) > 0.01) {
        ratio = next;
        renderer.setPixelRatio(ratio);
      }
    }
    accumulator += Math.min(0.2, raw);
    while (accumulator >= 1 / 60 && !paused) {
      tick(1 / 60);
      accumulator -= 1 / 60;
    }
    const frameDelta = Math.min(0.06, raw);
    fx.update(frameDelta);
    moon.intensity = 2.25 + weather.update(frameDelta, camera.position) * 0.85;
    if (settings.diagnostics)
      el(".diagnostics").textContent = (
        renderer.backend as unknown as { isWebGPUBackend?: boolean }
      ).isWebGPUBackend
        ? "WebGPU"
        : "WebGL 2";
    if (settings.diagnostics)
      el(".diagnostics").textContent +=
        " · " +
        Math.round(1 / avg) +
        " FPS · " +
        (avg * 1000).toFixed(1) +
        " ms · " +
        ratio.toFixed(2) +
        "×" +
        (gpuMs !== undefined ? " · GPU " + gpuMs.toFixed(1) + " ms" : "");
    pipe.render();
    if (
      settings.diagnostics &&
      samples % 30 === 0 &&
      !timing &&
      renderer.hasFeature("timestamp-query")
    ) {
      timing = true;
      void renderer
        .resolveTimestampsAsync(T.TimestampQuery.RENDER)
        .then((ms) => {
          gpuMs = ms;
        })
        .finally(() => (timing = false));
    }
  });
  pointer();
  return {
    resume() {
      if (dead) return;
      paused = false;
      last = performance.now();
      ambience(true);
      pointer();
    },
    save: snapshot,
    dispose() {
      paused = true;
      touch.dispose();
      abort.abort();
      renderer.setAnimationLoop(null);
      ambience(false);
      const geos = new Set<T.BufferGeometry>(),
        mats = new Set<T.Material>(),
        textures = new Set<T.Texture>();
      scene.traverse((o) => {
        if (o instanceof T.Mesh || o instanceof T.LineSegments) {
          geos.add(o.geometry);
          for (const mat of [o.material].flat()) {
            mats.add(mat);
            for (const v of Object.values(mat))
              if (v instanceof T.Texture) textures.add(v);
          }
        }
      });
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      env.dispose();
      panorama.dispose();
      pipe.dispose();
      renderer.dispose();
      host.innerHTML = "";
      host.classList.remove("active");
    },
  };
}
