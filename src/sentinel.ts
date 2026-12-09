import { Group, Mesh } from "three/webgpu";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { material, glow } from "./world";

export function createSentinel() {
  const g = new Group();
  const ceramic = material(0x727d7b, 0.45, 0.46);
  const chassis = material(0x222a31, 0.75, 0.48);
  const enamel = material(0xac6f32, 0.36, 0.51);
  const amber = glow(0xff9f28, 2.4);
  const white = glow(0xa6e9ff, 2);
  const charge = glow(0xff5418, 3.5);
  function panel(
    parent: Group,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    surface = ceramic,
    radius = 0.04,
  ) {
    const mesh = new Mesh(new RoundedBoxGeometry(w, h, d, 2, radius), surface);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  }
  const upper = new Group();
  upper.position.y = 1.13;
  g.add(upper);
  panel(g, 0, 1.14, 0, 0.49, 0.28, 0.36, chassis);
  panel(upper, 0, 0.38, 0, 0.68, 0.53, 0.42, chassis, 0.09);
  panel(upper, 0, 0.45, 0.21, 0.65, 0.38, 0.16, ceramic, 0.05);
  panel(upper, 0, 0.42, 0.3, 0.44, 0.03, 0.021, white, 0.009);
  for (const s of [-1, 1]) {
    panel(upper, s * 0.29, 0.49, 0.235, 0.12, 0.32, 0.13, enamel).rotation.z =
      -s * 0.18;
    panel(upper, s * 0.2, 0.2, -0.18, 0.19, 0.54, 0.24, chassis);
    for (let i = 0; i < 4; i++)
      panel(
        upper,
        s * 0.2,
        0.16 + i * 0.081,
        -0.31,
        0.13,
        0.025,
        0.02,
        ceramic,
        0.007,
      );
  }
  const head = new Group();
  head.position.set(0, 0.82, 0.055);
  upper.add(head);
  panel(head, 0, 0, 0, 0.39, 0.27, 0.39, enamel, 0.08);
  panel(head, 0, 0, 0.16, 0.34, 0.15, 0.13, chassis, 0.038);
  panel(head, -0.036, 0, 0.233, 0.15, 0.055, 0.024, white, 0.013);
  panel(head, 0.093, 0, 0.227, 0.05, 0.043, 0.028, amber, 0.01);
  const arms = [-1, 1].map((side) => {
    const arm = new Group();
    upper.add(arm);
    arm.position.set(side * 0.44, 0.53, 0);
    panel(arm, 0, -0.11, 0, 0.24, 0.28, 0.32, enamel, 0.06);
    panel(arm, 0, -0.33, 0, 0.15, 0.3, 0.17, chassis);
    panel(arm, 0, -0.5, 0.09, 0.21, 0.26, 0.33, ceramic);
    return arm;
  });
  const emitter = arms[0];
  panel(emitter, 0, -0.61, 0.14, 0.22, 0.26, 0.37, chassis);
  panel(emitter, 0, -0.69, 0.13, 0.13, 0.24, 0.21, ceramic);
  const warning = panel(
    emitter,
    0,
    -0.82,
    0.13,
    0.085,
    0.025,
    0.085,
    charge,
    0.009,
  );
  warning.visible = false;
  const legs = [-1, 1].map((side) => {
    const leg = new Group();
    leg.position.set(side * 0.2, 1.04, 0);
    g.add(leg);
    panel(leg, 0, -0.2, 0, 0.24, 0.39, 0.23, chassis);
    panel(leg, 0, -0.23, 0.105, 0.2, 0.26, 0.1, ceramic);
    panel(leg, 0, -0.5, 0, 0.24, 0.22, 0.26, enamel);
    panel(leg, 0, -0.75, -0.035, 0.21, 0.39, 0.21, chassis);
    panel(leg, 0, -0.76, 0.073, 0.18, 0.28, 0.08, ceramic);
    panel(leg, 0, -0.972, 0.09, 0.25, 0.13, 0.44, chassis);
    return leg;
  });
  return { g, head, legs, upper, arms, warning };
}
