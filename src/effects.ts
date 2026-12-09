import * as T from "three/webgpu";
import {
  Fn,
  If,
  instancedArray,
  instanceIndex,
  uniform,
  vec3,
  vec4,
  positionLocal,
  float,
  hash,
} from "three/tsl";
import { glow, vec } from "./world";
export class Effects {
  private active: {
    mesh: T.Mesh;
    velocity: T.Vector3;
    age: number;
    life: number;
    type: number;
  }[] = [];
  private cursor = 0;
  private seed = uniform(1);
  private origin = uniform(vec());
  private step = uniform(0.016);
  private reset;
  private advance;
  private sparks: T.InstancedMesh;
  private flash = new T.PointLight(0xffa13b, 0, 29);
  private power = 0;
  constructor(
    private scene: T.Scene,
    private renderer: T.WebGPURenderer,
    count: number,
  ) {
    const pos = instancedArray(count, "vec4"),
      vel = instancedArray(count, "vec3");
    const id = instanceIndex;
    this.reset = Fn(() => {
      const n = float(id).add(this.seed);
      const v = vec3(
        hash(n).sub(0.5),
        hash(n.add(245)).mul(0.85),
        hash(n.add(53)).sub(0.5),
      ).mul(15);
      vel.element(id).assign(v);
      pos
        .element(id)
        .assign(vec4(this.origin, hash(n.add(822)).mul(1.35).add(0.2)));
    })().compute(count);
    this.advance = Fn(() => {
      const p = pos.element(id),
        v = vel.element(id);
      If(p.w.greaterThan(0), () => {
        v.y.subAssign(this.step.mul(8.7));
        p.xyz.addAssign(v.mul(this.step));
        p.w.subAssign(this.step);
        If(p.y.lessThan(0.07), () => {
          v.y.assign(v.y.abs().mul(0.36));
          p.y.assign(0.07);
        });
      });
    })().compute(count);
    const m = new T.MeshBasicNodeMaterial({ color: 0xffa52f });
    m.positionNode = positionLocal
      .mul(pos.element(id).w.clamp(0, 1))
      .add(pos.element(id).xyz);
    this.sparks = new T.InstancedMesh(
      new T.OctahedronGeometry(0.043, 0),
      m,
      count,
    );
    this.sparks.frustumCulled = false;
    scene.add(this.sparks, this.flash);
    const geos = [
      new T.IcosahedronGeometry(1, 1),
      new T.IcosahedronGeometry(1, 1),
      new T.TetrahedronGeometry(1),
      new T.TorusGeometry(1, 0.025, 5, 45),
    ];
    const mats = [
      glow(0xff8a26, 2),
      new T.MeshStandardMaterial({
        color: 0x555459,
        roughness: 0.99,
        transparent: true,
        opacity: 0.43,
        depthWrite: false,
      }),
      glow(0xffbe64, 0.8),
      glow(0xffa14c, 2),
    ];
    for (let i = 0; i < 96; i++) {
      const type = i % 4,
        mesh = new T.Mesh(geos[type], mats[type]);
      mesh.visible = false;
      scene.add(mesh);
      this.active.push({ mesh, velocity: vec(), age: 0, life: 1, type });
    }
  }
  private emit(
    pos: T.Vector3,
    type: number,
    scale: number,
    life: number,
    speed: number,
  ) {
    for (let k = 0; k < this.active.length; k++) {
      const a = this.active[this.cursor++ % this.active.length];
      if (a.type !== type) continue;
      a.mesh.position.copy(pos);
      a.mesh.visible = true;
      a.mesh.scale.setScalar(scale);
      a.mesh.rotation.set(Math.random(), Math.random() * 5, 0);
      a.velocity.set(
        (Math.random() - 0.5) * speed,
        Math.random() * speed + 0.3,
        (Math.random() - 0.5) * speed,
      );
      a.age = 0;
      a.life = life;
      return a;
    }
  }
  burst(pos: T.Vector3, large: boolean) {
    this.origin.value.copy(pos);
    this.seed.value += 194;
    this.renderer.compute(this.reset);
    this.power = large ? 450 : 24;
    this.flash.position.copy(pos);
    if (large) {
      for (let i = 0; i < 16; i++) {
        this.emit(
          pos,
          0,
          0.4 + Math.random() * 0.55,
          0.18 + Math.random() * 0.32,
          7,
        );
        this.emit(pos, 1, 0.45, 0.9 + Math.random(), 3);
        this.emit(pos, 2, 0.08, 1.2, 12);
      }
      const a = this.emit(pos, 3, 0.2, 0.4, 0);
      if (a) a.mesh.rotation.x = Math.PI / 2;
    }
  }
  smoke(pos: T.Vector3) {
    this.emit(pos, 1, 0.12, 1.6, 1);
  }
  update(dt: number) {
    this.step.value = dt;
    this.renderer.compute(this.advance);
    this.power *= Math.exp(-dt * 12);
    this.flash.intensity = this.power;
    for (const a of this.active) {
      if (!a.mesh.visible) continue;
      a.age += dt;
      if (a.age >= a.life) {
        a.mesh.visible = false;
        continue;
      }
      a.mesh.position.addScaledVector(a.velocity, dt);
      if (a.type === 2) {
        a.velocity.y -= dt * 9;
        if (a.mesh.position.y < 0.03) {
          a.mesh.position.y = 0.03;
          a.velocity.y = Math.abs(a.velocity.y) * 0.4;
        }
      } else {
        a.mesh.scale.multiplyScalar(
          Math.exp(dt * (a.type === 3 ? 8 : a.type === 0 ? -0.3 : 0.8)),
        );
        a.velocity.x += Math.sin(a.age * 6 + a.mesh.id) * dt * 0.6;
      }
      a.mesh.rotation.z += dt * (a.type === 2 ? 6 : 0.3);
    }
  }
}
