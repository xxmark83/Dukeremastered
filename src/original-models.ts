import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { Vector3, Matrix3, Mesh, MeshStandardMaterial } from "three";
async function unpack(path: string) {
  const model = (await new GLTFLoader().loadAsync(path)).scene;
  model.updateMatrixWorld(true);
  const data: number[] = [];
  model.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const g = o.geometry,
      mat = o.material as MeshStandardMaterial,
      world = o.matrixWorld,
      nm = new Matrix3().getNormalMatrix(world),
      p = new Vector3(),
      n = new Vector3();
    let part = o.name === "MuzzleFlash" ? 8 : 0;
    for (let parent = o.parent; parent; parent = parent.parent) {
      if (parent.name === "Slide") part = 9;
      if (parent.name === "SupportHand") part = 10;
    }
    const indices = g.index;
    for (let i = 0; i < (indices?.count ?? g.attributes.position.count); i++) {
      const j = indices?.getX(i) ?? i;
      p.fromBufferAttribute(g.attributes.position, j).applyMatrix4(world);
      n.fromBufferAttribute(g.attributes.normal, j)
        .applyMatrix3(nm)
        .normalize();
      data.push(
        p.x,
        p.y,
        p.z,
        n.x,
        n.y,
        n.z,
        mat.color.r,
        mat.color.g,
        mat.color.b,
        mat.metalness,
        mat.roughness,
        part || (g.attributes.skinIndex?.getX(j) ?? 0),
      );
    }
  });
  return new Float32Array(data);
}
const source = `
struct Params {cam:vec4f,lens:vec4f,fx:vec4f};@group(0) @binding(0) var<uniform> u:Params;
@group(0) @binding(7) var sky:texture_2d<f32>; @group(0) @binding(2) var samplerLinear:sampler; @group(0) @binding(4) var mask:texture_2d<f32>;@group(0) @binding(5) var<uniform> emitters:array<vec4f,16>;
struct V { @builtin(position) p:vec4f,@location(0) n:vec3f,@location(1) c:vec3f,@location(2) m:vec3f,@location(3) pos:vec3f,@location(4) @interpolate(flat) gun:f32 };
struct In { @location(0) p:vec3f,@location(1) n:vec3f,@location(2) c:vec3f,@location(3) m:vec3f,@location(4) pose:vec4f,@location(5) animation:vec4f };
@vertex fn actor(a:In)->V {var o:V;var p=a.p;let phase=a.animation.y;let bone=a.m.z;
if(bone==1.||bone==2.){let th=sin(phase)*select(.34,-.34,bone==2.);let y=p.y-1.13;p.y=1.13+y*cos(th)-p.z*sin(th);p.z=y*sin(th)+p.z*cos(th);}
let cf=cos(a.pose.w);let sf=sin(a.pose.w);let world=a.pose.xyz+vec3f(p.z*cf-p.x*sf,p.z*sf+p.x*cf,-p.y)*a.animation.x;let v=world-u.cam.xyz;let f=vec2f(cos(u.cam.w),sin(u.cam.w));let d=dot(v.xy,f);
o.p=vec4f(dot(v.xy,vec2f(-f.y,f.x))*u.lens.x,-v.z*u.lens.y+d*u.lens.z,d-.014,d);
o.n=vec3f(a.n.z*cf-a.n.x*sf,a.n.z*sf+a.n.x*cf,-a.n.y);o.c=a.c;o.pos=world;o.m=a.m;o.gun=0.;return o;}
@vertex fn pistol(a:In)->V{var o:V;var p=a.p;let kick=a.pose.x;let recoil=select(0.,max(0.,1.-kick/5.),kick>0.&&kick<6.);
let reload=select(0.,sin(clamp((kick-5.)/20.,0.,1.)*3.14159),kick>5.);let aimBlend=a.pose.w;let rot=.21*(1.-aimBlend);
if(a.m.z==9.){p.z+=.075*recoil;}
if(a.m.z==10.){p.y-=.13*reload;p.x-=.04*reload;}
let x=p.x*cos(rot)+p.z*sin(rot);let z=p.z*cos(rot)-p.x*sin(rot);let y=p.y+(-z)*recoil*mix(.19,.08,aimBlend);
p=vec3f(x*.83+.205*(1.-aimBlend)+a.pose.y*.001*(1.-aimBlend),(y*.83-mix(.23,.145,aimBlend)-reload*.12)+(a.pose.z-70.)*.002,z*.83-.55+recoil*.04);
let d=-p.z;o.p=vec4f(p.x*1.52*u.fx.w/u.fx.z,p.y*1.52,.001*d-.00005,d);if(a.m.z==8.&&recoil==0.){o.p=vec4f(2,2,2,1);}
o.c=a.c;o.n=vec3f(a.n.x*cos(rot)+a.n.z*sin(rot),a.n.y,a.n.z*cos(rot)-a.n.x*sin(rot));o.m=a.m;o.pos=p;o.gun=1.;return o;}
@fragment fn shade(a:V)->@location(0) vec4f{let uv=a.p.xy/u.fx.zw;let dims=textureDimensions(mask);
if((a.gun<.5&&textureLoad(mask,clamp(vec2i(uv*vec2f(dims)),vec2i(0),vec2i(dims)-1),0).r<.001)||(a.gun>.5&&uv.y>.85&&textureLoad(mask,clamp(vec2i(uv*vec2f(dims)),vec2i(0),vec2i(dims)-1),0).r<.001)){discard;}
let n=normalize(a.n);let key=normalize(vec3f(-.5,.75,.49));let view=normalize(select(u.cam.xyz-a.pos,-a.pos,a.gun>.5));let diffuse=max(0.,dot(n,key));let spec=pow(max(0.,dot(n,normalize(key+view))),mix(68.,8.,a.m.y));var lit=a.c*(vec3f(.28,.33,.41)+diffuse*vec3f(1.05,.89,.73))+mix(vec3f(.07),a.c,a.m.x)*spec;
for(var j=0u;j<16u;j++){let e=emitters[j];if(e.w<=0.){break;}let delta=e.xyz-select(a.pos,u.cam.xyz,a.gun>.5);lit+=a.c*vec3f(1.5,.52,.18)*e.w/(dot(delta,delta)+.8);}
let reflection=reflect(-view,n);let env=textureSampleLevel(sky,samplerLinear,vec2f(fract(atan2(reflection.z,reflection.x)/6.2831853+.5),.5-asin(clamp(reflection.y,-1.,1.))/3.14159),0).rgb;lit+=env*env*mix(vec3f(.035),a.c,a.m.x)*(.8+a.m.x)+vec3f(.05,.07,.10)*pow(1.-abs(dot(n,view)),3.)*a.m.x;lit+=a.c*vec3f(1.1,.48,.18)*abs(u.fx.x);if(a.m.z==8.){lit=vec3f(3.,1.45,.21);}return vec4f(pow(lit/(lit+.62),vec3f(.4545)),1.);}
`;
export async function makeModels(
  device: GPUDevice,
  format: GPUTextureFormat,
  layout: GPUPipelineLayout,
) {
  const shader = device.createShaderModule({ code: source }),
    attrs: GPUVertexAttribute[] = [0, 1, 2, 3].map((i) => ({
      shaderLocation: i,
      offset: i * 12,
      format: "float32x3",
    }));
  const make = (name: string) =>
    device.createRenderPipelineAsync({
      layout,
      vertex: {
        module: shader,
        entryPoint: name,
        buffers: [
          { arrayStride: 48, attributes: attrs },
          {
            arrayStride: 32,
            stepMode: "instance",
            attributes: [
              { shaderLocation: 4, offset: 0, format: "float32x4" },
              { shaderLocation: 5, offset: 16, format: "float32x4" },
            ],
          },
        ],
      },
      fragment: { module: shader, entryPoint: "shade", targets: [{ format }] },
      primitive: { topology: "triangle-list" },
      depthStencil: {
        format: "depth24plus",
        depthWriteEnabled: true,
        depthCompare: "less",
      },
    });
  const [actor, pistol, trooper, gun] = await Promise.all([
    make("actor"),
    make("pistol"),
    unpack("/models/trooper.glb"),
    unpack("/models/pistol.glb"),
  ]);
  function upload(v: Float32Array<ArrayBuffer>) {
    const buf = device.createBuffer({
      size: v.byteLength,
      usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(buf, 0, v);
    return buf;
  }
  const actorBuffer = upload(trooper),
    gunBuffer = upload(gun),
    instances = upload(new Float32Array(128 * 8)),
    hand = upload(new Float32Array(8));
  let count = 0,
    show = false;
  return {
    actors(values: Float32Array) {
      count = values.length / 8;
      if (count)
        device.queue.writeBuffer(
          instances,
          0,
          values as Float32Array<ArrayBuffer>,
        );
    },
    pistol(kick: number, x: number, y: number, precision: boolean) {
      show = kick >= 0;
      if (show)
        device.queue.writeBuffer(
          hand,
          0,
          new Float32Array([kick, x, y, Number(precision), 0, 0, 0, 0]),
        );
    },
    draw(pass: GPURenderPassEncoder) {
      if (count) {
        pass.setPipeline(actor);
        pass.setVertexBuffer(0, actorBuffer);
        pass.setVertexBuffer(1, instances);
        pass.draw(trooper.length / 12, count);
      }
      if (show) {
        pass.setPipeline(pistol);
        pass.setVertexBuffer(0, gunBuffer);
        pass.setVertexBuffer(1, hand);
        pass.draw(gun.length / 12);
      }
    },
  };
}
