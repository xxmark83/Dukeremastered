import * as T from "three/webgpu";
import type { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const names = [
  "sentinel",
  "sidearm",
  "sedan",
  "energy-crate",
  "cinema-sign",
] as const;
export type BoulevardModels = Partial<Record<(typeof names)[number], T.Group>>;

export async function loadBoulevardModels(
  loader: GLTFLoader,
): Promise<BoulevardModels> {
  const models: BoulevardModels = {};
  await Promise.all(
    names.map(async (name) => {
      try {
        models[name] = (
          await loader.loadAsync("/models/boulevard/" + name + ".glb")
        ).scene;
      } catch (error) {
        console.warn("Using procedural model for " + name, error);
      }
    }),
  );
  return models;
}

/** Fit one authored model to a gameplay anchor. */
export function fitModel(
  model: T.Group,
  size: number,
  axis: "x" | "y" | "z",
  angle = 0,
  floor = true,
) {
  const wrapper = new T.Group();
  wrapper.add(model);
  model.rotation.y = angle;
  const bounds = new T.Box3().setFromObject(model);
  const center = bounds.getCenter(new T.Vector3());
  model.position.sub(center);
  if (floor) model.position.y += bounds.getSize(new T.Vector3()).y / 2;
  wrapper.scale.setScalar(size / bounds.getSize(new T.Vector3())[axis]);
  return wrapper;
}

export function fitSidearm(model: T.Group, assembly: T.Object3D) {
  const body = fitModel(model, 0.58, "z", -Math.PI / 2, false);
  body.position.set(0, 0.01, -0.15);
  body.updateMatrixWorld(true);
  // Move the slide triangles as one piece and leave the grip and frame in place.
  body.traverse((child) => {
    if (!(child instanceof T.Mesh)) return;
    const geometry = child.geometry;
    const points = geometry.attributes.position;
    const source = geometry.index;
    const stationary: number[] = [],
      moving: number[] = [];
    const p = new T.Vector3();
    const transform = child.matrixWorld.clone();
    for (let i = 0; i < (source?.count ?? points.count); i += 3) {
      const ids = [0, 1, 2].map((j) => source?.getX(i + j) ?? i + j);
      let height = 0;
      for (const id of ids)
        height +=
          p.fromBufferAttribute(points, id).applyMatrix4(transform).y / 3;
      (height > 0.096 ? moving : stationary).push(...ids);
    }
    const slide = geometry.clone();
    slide.applyMatrix4(transform);
    slide.setIndex(moving);
    assembly.add(new T.Mesh(slide, child.material));
    geometry.setIndex(stationary);
  });
  return body;
}

export function createTexturedSentinel(model: T.Group) {
  const g = new T.Group();
  const fitted = fitModel(model, 2.2, "y");
  fitted.updateMatrixWorld(true);
  let visual: T.Mesh | undefined;
  fitted.traverse((o) => {
    if (o instanceof T.Mesh) visual = o;
  });
  if (!visual) return;
  const geometry = visual.geometry.clone().applyMatrix4(visual.matrixWorld);
  const mesh = new T.SkinnedMesh(geometry, visual.material);
  mesh.castShadow = true;
  const upper = new T.Bone(),
    head = new T.Bone();
  upper.position.set(0, 1.08, 0);
  head.position.set(0, 0.78, 0);
  mesh.add(upper);
  upper.add(head);
  const arms = [-1, 1].map((side) => {
    const arm = new T.Bone();
    arm.position.set(side * 0.41, 0.59, 0);
    upper.add(arm);
    return arm;
  });
  const legs = [-1, 1].map((side) => {
    const leg = new T.Bone();
    leg.position.set(side * 0.25, 1.03, 0);
    mesh.add(leg);
    return leg;
  });
  const warning = new T.Mesh(
    new T.SphereGeometry(0.062, 10, 8),
    new T.MeshStandardMaterial({
      color: 0xff9a32,
      emissive: 0xff5b22,
      emissiveIntensity: 4,
    }),
  );
  warning.position.set(-0.085, -0.58, 0.075);
  warning.visible = false;
  arms[0].add(warning);
  const boneList = [upper, head, ...arms, ...legs];
  const positions = geometry.attributes.position;
  const joints = new Uint16Array(positions.count * 4);
  const weights = new Float32Array(joints.length);
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i),
      y = positions.getY(i);
    const index = i * 4;
    const width = Math.abs(x);
    let joint = 0,
      amount = 0;
    if (y >= 1.74) {
      joint = 1;
      amount = T.MathUtils.smoothstep(y, 1.74, 1.89);
    } else if (y >= 0.76 && width > 0.325) {
      joint = x < 0 ? 2 : 3;
      amount = T.MathUtils.smoothstep(width, 0.33, 0.46);
    } else if (y < 1.1) {
      joint = x < 0 ? 4 : 5;
      amount = 1 - T.MathUtils.smoothstep(y, 0.89, 1.1);
    }
    joints[index + 1] = joint;
    weights[index] = 1 - amount;
    weights[index + 1] = amount;
  }
  geometry.setAttribute("skinIndex", new T.BufferAttribute(joints, 4));
  geometry.setAttribute("skinWeight", new T.BufferAttribute(weights, 4));
  mesh.updateMatrixWorld(true);
  mesh.bind(new T.Skeleton(boneList));
  g.add(mesh);
  visual.geometry.dispose();
  return { g, upper, head, arms, legs, warning };
}
