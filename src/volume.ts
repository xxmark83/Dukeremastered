import {
  Mesh,
  BoxGeometry,
  MeshBasicNodeMaterial,
  BackSide,
} from "three/webgpu";
import {
  Fn,
  vec3,
  vec4,
  float,
  mix,
  time,
  mx_noise_float,
  smoothstep,
  uniform,
} from "three/tsl";
import { RaymarchingBox } from "three/addons/tsl/utils/Raymarching.js";
/** Integrate density from the box entry to its exit, front to back. */
export function fireVolume(steps: number, smoke = false, dust = false) {
  const opacity = uniform(1);
  const mat = new MeshBasicNodeMaterial({
    side: BackSide,
    transparent: true,
    depthWrite: false,
  });
  mat.colorNode = Fn(() => {
    const sum = vec4(0).toVar();
    RaymarchingBox(steps, ({ positionRay: p, stepSize: ds }) => {
      const flow = p.mul(vec3(5, 3.8, 5)).sub(vec3(0, time.mul(1.7), 0));
      const turbulence = mx_noise_float(flow)
        .mul(0.21)
        .add(mx_noise_float(flow.mul(2.7)).mul(0.075));
      const radius = float(0.36).sub(p.y.add(0.5).mul(0.23));
      const density = radius
        .sub(p.xz.length())
        .add(turbulence)
        .mul(4)
        .clamp(0, 1)
        .mul(float(1).sub(smoothstep(0.3, 0.5, p.y)))
        .mul(smoothstep(-0.5, -0.4, p.y));
      const hot = density.mul(1.3).sub(p.y.add(0.26)).clamp(0, 1);
      const c = dust
        ? mix(vec3(0.24, 0.158, 0.1), vec3(0.59, 0.43, 0.27), p.y.add(0.5))
        : smoke
          ? mix(
              vec3(0.091, 0.09, 0.096),
              vec3(0.29, 0.181, 0.113),
              float(0.5).sub(p.y),
            )
          : mix(
              vec3(0.09, 0.076, 0.067),
              mix(vec3(2, 0.13, 0.015), vec3(3.2, 1.52, 0.26), hot),
              hot.mul(2).clamp(0, 1),
            );
      const alpha = float(1).sub(
        density
          .mul(ds)
          .mul(smoke ? -2.6 : -8)
          .exp(),
      );
      const trans = float(1).sub(sum.a);
      sum.rgb.addAssign(c.mul(alpha).mul(trans));
      sum.a.addAssign(alpha.mul(trans));
    });
    return vec4(sum.rgb.div(sum.a.max(0.001)), sum.a.mul(opacity));
  })();
  const mesh = new Mesh(new BoxGeometry(1, 1, 1), mat);
  return Object.assign(mesh, { opacity });
}
