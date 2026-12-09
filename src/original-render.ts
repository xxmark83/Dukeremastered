import { makeOriginalEffects } from "./original-effects";
import { settings, targets } from "./settings";
import { makeModels } from "./original-models";
import { buildMesh } from "./build-mesh";
const shader = `
struct Params {cam:vec4f, lens:vec4f, fx:vec4f}; @group(0) @binding(0) var<uniform> u:Params;
@group(0) @binding(1) var source:texture_2d<f32>; @group(0) @binding(2) var samp:sampler;
@group(0) @binding(8) var properties:texture_2d<f32>; @group(0) @binding(7) var skyline:texture_2d<f32>; @group(0) @binding(6) var sceneDepth:texture_depth_2d; @group(0) @binding(3) var atlas:texture_2d<f32>; @group(0) @binding(4) var coverage:texture_2d<f32>; @group(0) @binding(5) var<uniform> emitters:array<vec4f,16>;
struct Vertex { @location(1) @interpolate(flat) tile:f32, @builtin(position) pos:vec4f,@location(0) world:vec3f };
@vertex fn world(@location(0) vtx:vec4f)->Vertex{let p=vtx.xyz;let v=p-u.cam.xyz;let f=vec2f(cos(u.cam.w),sin(u.cam.w));let d=dot(v.xy,f);var o:Vertex;
o.pos=vec4f(dot(v.xy,vec2f(-f.y,f.x))*u.lens.x,-v.z*u.lens.y+d*u.lens.z,d-.014,d);o.tile=vtx.w;o.world=p;return o;}
fn grade(col:vec3f)->vec3f{return max(vec3f(0), (col-0.034)*1.09)*vec3f(1.035,1.,.98);}
fn sky(uv:vec2f)->vec3f{let side=(2.*uv.x-1.)/u.lens.x;let elev=atan2((1.-2.*uv.y-u.lens.z)/u.lens.y,sqrt(1.+side*side));let angle=u.cam.w+atan(side);
 return textureSampleLevel(skyline,samp,vec2f(fract(angle/6.2831853+.63),clamp(.57-elev/2.5,0.,1.)),0).rgb;}
@fragment fn lit(i:Vertex)->@location(0) vec4f{let uv=i.pos.xy/u.fx.zw;let c=textureSample(source,samp,uv).rgb;let norm=cross(dpdx(i.world),dpdy(i.world));let normal=normalize(norm+vec3f(1e-8));let dist=distance(i.world,u.cam.xyz);let view=normalize(u.cam.xyz-i.world+vec3f(.001));
let pixels=textureDimensions(coverage);let covered=textureLoad(coverage,clamp(vec2i(uv*vec2f(pixels)),vec2i(0),vec2i(pixels)-1),0).r;
let cls=i32(round(covered*255.));let t=i32(i.tile);var id=1;var cell=vec2f(0);var amount=0.;var rough=.7;
switch(t){case 827,346,880,884:{id=2;amount=.70;rough=.41;}case 757,742,814,1204,245,821,743:{cell=vec2f(1,0);id=3;amount=.72;}case 815,372,268:{cell=vec2f(1,1);id=4;amount=.75;rough=.28;}case 852:{id=6;rough=.09;}default:{}}
let plane=select(select(i.world.yz,i.world.xz,abs(normal.y)>abs(normal.x)),i.world.xy,abs(normal.z)>.65);
var tileUV=fract(plane*.78);
let tangentEye=select(select(view.yz,view.xz,abs(normal.y)>abs(normal.x)),view.xy,abs(normal.z)>.65);
if(cls==id && cls>1 && cls<5 && dist<4.){
let delta=tangentEye*.009/max(.27,abs(dot(normal,view)))/6.;var layer=0.;var prev=tileUV;var before=0.;
for(var j=0;j<6;j++){let height=1.-textureSampleLevel(properties,samp,cell*.5+clamp(tileUV,vec2f(.003),vec2f(.997))*.5,0).b;
if(layer>=height){let weight=clamp((layer-height)/max(.001,layer-height+before),0.,1.);tileUV=mix(tileUV,prev,weight);break;}
before=height-layer;prev=tileUV;tileUV-=delta;layer+=1./6.;}}
let suv=cell*.5+clamp(tileUV,vec2f(.003),vec2f(.997))*.5;
let props=textureSampleLevel(properties,samp,suv,0).rgb;rough=clamp(rough*(.6+props.r),.06,.94);
let albedo=textureSampleLevel(atlas,samp,suv,0).rgb*props.g;
let lum=dot(c,vec3f(.2126,.7152,.0722));
let relief=props.b;
let detailN=normalize(normal+vec3f(dpdx(relief),dpdy(relief),0)*1.6);
var surface=mix(c,albedo*(.48+lum*1.52),amount);
if(cls==5){return vec4f(sky(uv),1.);}
let pulse=abs(u.fx.x)*abs(dot(detailN,view))/(1.+dist*dist*.45);
var light=vec3f(.80,.86,.98)+vec3f(1.65,.84,.30)*pulse;var spec=vec3f(0);
for(var j=0u;j<16u;j++){let e=emitters[j];if(e.w<=0.){break;} let delta=e.xyz-i.world;let d2=dot(delta,delta)+.015;
let fall=e.w/(1.+d2*.9);let l=normalize(delta);light+=vec3f(1.7,.67,.23)*fall*(.23+abs(dot(detailN,l)));
spec+=vec3f(1.,.51,.21)*pow(abs(dot(detailN,normalize(l+view))),mix(56.,8.,rough))*fall;}
let rim=pow(1.-abs(dot(detailN,view)),4.)*(1.-rough)*amount;
let dim=vec2f(textureDimensions(sceneDepth));let coord=vec2i(uv*dim);
let centerDepth=textureLoad(sceneDepth,clamp(coord,vec2i(0),vec2i(dim)-1),0);
let centerZ=.014/max(.00001,1.-centerDepth);var occlusion=0.;
let offsets=array<vec2i,4>(vec2i(-3,1),vec2i(2,-3),vec2i(3,2),vec2i(-2,-3));
for(var k=0;k<4;k++){let neighbor=textureLoad(sceneDepth,clamp(coord+offsets[k],vec2i(0),vec2i(dim)-1),0);let dz=centerZ-.014/max(.00001,1.-neighbor);occlusion+=smoothstep(.012,.13,dz)*(1.-smoothstep(.14,.8,dz));}
surface*=1.-occlusion*.045;
var wet=vec3f(0);if((cls==4||cls==6)&&normal.z*normal.z>.6&&u.fx.x>=0.){
let wave=vec3f(sin(i.world.x*8.+u.fx.y*1.7),cos(i.world.y*11.-u.fx.y),0)*.09;let bounce=reflect(-view,normalize(detailN+select(vec3f(0),wave,cls==6)));let face=vec2f(cos(u.cam.w),sin(u.cam.w));
for(var k=1;k<=14;k++){let pos=i.world+bounce*(.052*f32(k*k));let ray=pos-u.cam.xyz;let w=dot(ray.xy,face);if(w<=.015){break;}
let st=vec2f(.5+dot(ray.xy,vec2f(-face.y,face.x))*u.lens.x/(2.*w),.5+ray.z*u.lens.y/(2.*w)-.5*u.lens.z);if(any(st<=vec2f(.002))||any(st>=vec2f(.998))){break;}
let dep=textureLoad(sceneDepth,clamp(vec2i(st*dim),vec2i(0),vec2i(dim)-1),0);
let gap=w-.014/max(.00001,1.-dep);if(gap>0.&&gap<.15+f32(k)*.04){wet=textureSampleLevel(source,samp,st,0).rgb*(.12+rim*.59);break;}}
}
if(cls==6){let distort=vec2f(sin(i.world.x*7.+u.fx.y*1.3),cos(i.world.y*9.-u.fx.y))*.002;surface=mix(c,textureSampleLevel(source,samp,clamp(uv+distort,vec2f(0),vec2f(1)),0).rgb,.68)*vec3f(.84,.99,1.04);id=6;wet+=sky(vec2f(uv.x,1.-uv.y))*.14;}
let shaded=grade(surface*light+wet+spec+rim*vec3f(.12,.17,.23));return vec4f(mix(grade(c),shaded,select(0.,1.,cls==id && cls>1)),1.);}
@vertex fn fullscreen(@builtin(vertex_index) n:u32)->@builtin(position) vec4f{let v=array<vec2f,3>(vec2f(-1,-1),vec2f(3,-1),vec2f(-1,3));return vec4f(v[n],.9999,1);}
@fragment fn base(@builtin(position) p:vec4f)->@location(0) vec4f{let uv=p.xy/u.fx.zw;let c=textureSample(source,samp,uv).rgb;let m=vec2i(textureDimensions(coverage));let cl=textureLoad(coverage,clamp(vec2i(uv*vec2f(m)),vec2i(0),m-1),0).r;return vec4f(select(grade(c),sky(uv),round(cl*255.)==5.),1.);}
`;
export async function originalRenderer(
  canvas: HTMLCanvasElement,
  src: HTMLCanvasElement,
) {
  const adapter = await navigator.gpu?.requestAdapter();
  if (!adapter) return;
  const device = await adapter.requestDevice(),
    ctx = canvas.getContext("webgpu")!,
    format = navigator.gpu.getPreferredCanvasFormat();
  ctx.configure({ device, format, alphaMode: "opaque" });
  const code = device.createShaderModule({ code: shader });
  const layout = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: 3, buffer: {} },
        { binding: 1, visibility: 2, texture: {} },
        { binding: 2, visibility: 2, sampler: {} },
        { binding: 3, visibility: 2, texture: {} },
        { binding: 4, visibility: 2, texture: {} },
        { binding: 5, visibility: 2, buffer: {} },
        { binding: 6, visibility: 2, texture: { sampleType: "depth" } },
        { binding: 7, visibility: 2, texture: {} },
        { binding: 8, visibility: 2, texture: {} },
      ],
    }),
    pl = device.createPipelineLayout({ bindGroupLayouts: [layout] });
  const make = (geometry: boolean) =>
    device.createRenderPipelineAsync({
      layout: pl,
      vertex: {
        module: code,
        entryPoint: geometry ? "world" : "fullscreen",
        buffers: geometry
          ? [
              {
                arrayStride: 16,
                attributes: [
                  { shaderLocation: 0, offset: 0, format: "float32x4" },
                ],
              },
            ]
          : [],
      },
      fragment: {
        module: code,
        entryPoint: geometry ? "lit" : "base",
        targets: [{ format }],
      },
      primitive: { topology: "triangle-list" },
      depthStencil: {
        format: "depth24plus",
        depthWriteEnabled: geometry,
        depthCompare: geometry ? "less" : "always",
      },
    });
  const [base, world] = await Promise.all([make(false), make(true)]),
    uni = device.createBuffer({
      size: 48,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    }),
    sampler = device.createSampler({
      minFilter: "linear",
      magFilter: "linear",
    });
  const prepipe = await device.createRenderPipelineAsync({
    layout: "auto",
    vertex: {
      module: code,
      entryPoint: "world",
      buffers: [
        {
          arrayStride: 16,
          attributes: [{ shaderLocation: 0, offset: 0, format: "float32x4" }],
        },
      ],
    },
    primitive: { topology: "triangle-list" },
    depthStencil: {
      format: "depth24plus",
      depthWriteEnabled: true,
      depthCompare: "less",
    },
  });
  const pregroup = device.createBindGroup({
    layout: prepipe.getBindGroupLayout(0),
    entries: [{ binding: 0, resource: { buffer: uni } }],
  });
  let predepth: GPUTexture | undefined;
  const models = await makeModels(device, format, pl);
  async function imageTexture(path: string) {
    const image = await createImageBitmap(await (await fetch(path)).blob());
    const tex = device.createTexture({
      size: [image.width, image.height],
      format: "rgba8unorm",
      usage:
        GPUTextureUsage.COPY_DST |
        GPUTextureUsage.TEXTURE_BINDING |
        GPUTextureUsage.RENDER_ATTACHMENT,
    });
    device.queue.copyExternalImageToTexture(
      { source: image },
      { texture: tex },
      [image.width, image.height],
    );
    image.close();
    return tex;
  }
  const [atlas, skyline, properties] = await Promise.all([
    imageTexture("/art/materials.webp"),
    imageTexture("/art/skyline.webp"),
    imageTexture("/art/surface-properties.webp"),
  ]);

  const lights = device.createBuffer({
      size: 256,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    }),
    lightData = new Float32Array(64);
  let mask: GPUTexture | undefined,
    mw = 0,
    mh = 0,
    dirty = true;
  const effects = await makeOriginalEffects(
    device,
    format,
    uni,
    lights,
    targets[settings.preset].sparks,
  );
  let previous = performance.now();
  let capacity = 0,
    last = new Int32Array(0),
    buf: GPUBuffer | undefined,
    count = 0,
    tex: GPUTexture | undefined,
    depth: GPUTexture | undefined,
    group: GPUBindGroup,
    sw = 0,
    sh = 0,
    shot = 0;
  const params = new Float32Array(12);
  return {
    actors: models.actors,
    pistol: models.pistol,
    emitters(values: Float32Array) {
      lightData.fill(0);
      lightData.set(values.subarray(0, 64));
      device.queue.writeBuffer(lights, 0, lightData);
    },
    coverage(bytes: Uint8Array, w: number, h: number) {
      if (w !== mw || h !== mh) {
        mw = w;
        mh = h;
        mask?.destroy();
        mask = device.createTexture({
          size: [w, h],
          format: "r8unorm",
          usage: GPUTextureUsage.COPY_DST | GPUTextureUsage.TEXTURE_BINDING,
        });
        dirty = true;
      }
      device.queue.writeTexture(
        { texture: mask! },
        bytes as Uint8Array<ArrayBuffer>,
        { bytesPerRow: w },
        [w, h],
      );
    },
    flash(v: number) {
      shot = v;
    },
    geometry(
      rows: Int32Array,
      x: number,
      y: number,
      z: number,
      ang: number,
      horizon: number,
      range: number,
      aspect: number,
    ) {
      if (rows.length !== last.length || rows.some((v, i) => v !== last[i])) {
        last = new Int32Array(rows);
        const a = buildMesh(rows);
        if (!buf || a.byteLength > capacity) {
          buf?.destroy();
          capacity = Math.max(
            16,
            2 ** Math.ceil(Math.log2(Math.max(4, a.byteLength))),
          );
          buf = device.createBuffer({
            size: capacity,
            usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
          });
        }
        if (a.byteLength) device.queue.writeBuffer(buf, 0, a);
        count = a.length / 4;
      }
      const rx = 65536 / Math.max(range, 1);
      params.set(
        [
          x / 1024,
          y / 1024,
          z / 16384,
          ((ang / 65536) * Math.PI) / 1024,
          rx,
          ((rx * src.width) / src.height) * (aspect / 65536),
          -(horizon / 65536 - 100) / 100,
          0,
        ],
        0,
      );
    },
    draw() {
      if (!src.width || !src.height || !mask) return;
      if (
        dirty ||
        sw !== src.width ||
        sh !== src.height ||
        canvas.width !== canvas.clientWidth ||
        canvas.height !== canvas.clientHeight
      ) {
        dirty = false;
        sw = src.width;
        sh = src.height;
        canvas.width = Math.max(1, canvas.clientWidth);
        canvas.height = Math.max(1, canvas.clientHeight);
        tex?.destroy();
        depth?.destroy();
        tex = device.createTexture({
          size: [sw, sh],
          format: "rgba8unorm",
          usage:
            GPUTextureUsage.COPY_DST |
            GPUTextureUsage.TEXTURE_BINDING |
            GPUTextureUsage.RENDER_ATTACHMENT,
        });
        depth = device.createTexture({
          size: [canvas.width, canvas.height],
          format: "depth24plus",
          usage: GPUTextureUsage.RENDER_ATTACHMENT,
        });
        predepth?.destroy();
        predepth = device.createTexture({
          size: [
            Math.max(1, canvas.width >> 1),
            Math.max(1, canvas.height >> 1),
          ],
          format: "depth24plus",
          usage:
            GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
        });
        group = device.createBindGroup({
          layout,
          entries: [
            { binding: 0, resource: { buffer: uni } },
            { binding: 1, resource: tex.createView() },
            { binding: 2, resource: sampler },
            { binding: 3, resource: atlas.createView() },
            { binding: 4, resource: mask.createView() },
            { binding: 5, resource: { buffer: lights } },
            { binding: 6, resource: predepth.createView() },
            { binding: 7, resource: skyline.createView() },
            { binding: 8, resource: properties.createView() },
          ],
        });
      }
      device.queue.copyExternalImageToTexture(
        { source: src },
        { texture: tex! },
        [sw, sh],
      );
      const now = performance.now();
      params[7] = Math.min(0.06, (now - previous) / 1000);
      previous = now;
      params.set(
        [
          settings.reflections ? shot : -(shot + 0.00001),
          now / 1000,
          canvas.width,
          canvas.height,
        ],
        8,
      );
      device.queue.writeBuffer(uni, 0, params);
      const enc = device.createCommandEncoder();
      effects.step(enc);
      const pre = enc.beginRenderPass({
        colorAttachments: [],
        depthStencilAttachment: {
          view: predepth!.createView(),
          depthLoadOp: "clear",
          depthClearValue: 1,
          depthStoreOp: "store",
        },
      });
      if (count && buf) {
        pre.setPipeline(prepipe);
        pre.setBindGroup(0, pregroup);
        pre.setVertexBuffer(0, buf);
        pre.draw(count);
      }
      pre.end();
      const pass = enc.beginRenderPass({
        colorAttachments: [
          {
            view: ctx.getCurrentTexture().createView(),
            loadOp: "clear",
            storeOp: "store",
            clearValue: [0, 0, 0, 1],
          },
        ],
        depthStencilAttachment: {
          view: depth!.createView(),
          depthLoadOp: "clear",
          depthClearValue: 1,
          depthStoreOp: "discard",
        },
      });
      pass.setBindGroup(0, group);
      pass.setPipeline(base);
      pass.draw(3);
      if (buf && count) {
        pass.setPipeline(world);
        pass.setVertexBuffer(0, buf);
        pass.draw(count);
      }
      effects.draw(pass);
      pass.setBindGroup(0, group);
      models.draw(pass);
      pass.end();
      device.queue.submit([enc.finish()]);
      canvas.dataset.triangles = String(count / 3);
    },
    dispose() {
      device.destroy();
    },
  };
}
