/** Persistent GPU slots follow emitters reported by the running Build simulation. */
export async function makeOriginalEffects(
  device: GPUDevice,
  format: GPUTextureFormat,
  uniforms: GPUBuffer,
  lights: GPUBuffer,
  budget: number,
) {
  const pool = device.createBuffer({
      size: budget * 32,
      usage: GPUBufferUsage.STORAGE,
    }),
    indirect = device.createBuffer({
      size: 16,
      usage: GPUBufferUsage.INDIRECT | GPUBufferUsage.COPY_DST,
    });
  device.queue.writeBuffer(indirect, 0, new Uint32Array([3, budget, 0, 0]));
  const shader = device.createShaderModule({
    code: `
 struct Camera {cam:vec4f,lens:vec4f,fx:vec4f};struct Particle{p:vec4f,v:vec4f};
 @group(0) @binding(0) var<uniform> u:Camera;@group(0) @binding(1) var<uniform> emit:array<vec4f,16>;
 @group(0) @binding(2) var<storage,read_write> particles:array<Particle>;
 fn rand(x:f32)->f32{return fract(sin(x*12.23)*4371.154);}
 @compute @workgroup_size(64) fn update(@builtin(global_invocation_id) id:vec3u){if(id.x>=arrayLength(&particles)){return;}
 var p=particles[id.x];let e=emit[id.x%16u];let dt=u.lens.w;
 if(p.p.w<=0.){if(e.w>0.){let seed=f32(id.x)+floor(u.fx.y*25.)*.91;p.p=vec4f(e.xyz,rand(seed+4.)*.52+.06);
 p.v=vec4f((rand(seed)-.5)*e.w,(rand(seed+17.)-.5)*e.w,-rand(seed+31.)*e.w-.15,e.w);}}
 else{p.p=vec4f(p.p.xyz+p.v.xyz*dt,p.p.w-dt);p.v.z+=dt*.93;}particles[id.x]=p;}
 @group(0) @binding(3) var<storage,read> visible:array<Particle>;
 fn project(p:vec3f)->vec4f{let v=p-u.cam.xyz;let f=vec2f(cos(u.cam.w),sin(u.cam.w));let d=dot(v.xy,f);return vec4f(dot(v.xy,vec2f(-f.y,f.x))*u.lens.x,-v.z*u.lens.y+d*u.lens.z,d-.014,d);}
 struct V{@builtin(position) pos:vec4f,@location(0) uv:vec2f,@location(1) life:f32};
 @vertex fn spark(@builtin(vertex_index) n:u32,@builtin(instance_index) i:u32)->V{let p=visible[i];let a=project(p.p.xyz);let tip=project(p.p.xyz-p.v.xyz*.035);
 let points=array<vec2f,3>(vec2f(-1,0),vec2f(1,0),vec2f(0,1));let s=points[n];
 var o:V;o.uv=s;o.life=p.p.w;o.pos=mix(a,tip,s.y);o.pos.x+=s.x*.0018;if(p.p.w<=0.){o.pos=vec4f(2,2,2,1);}return o;}
 @fragment fn ember(i:V)->@location(0) vec4f{return vec4f(1.,.51+i.life*.31,.15,clamp(i.life*5.,0.,1.));}
 @vertex fn volume(@builtin(vertex_index)n:u32,@builtin(instance_index)i:u32)->V{let e=emit[i];let corners=array<vec2f,6>(vec2f(-1,-1),vec2f(1,-1),vec2f(1,1),vec2f(-1,-1),vec2f(1,1),vec2f(-1,1));let s=corners[n];var o:V;o.pos=project(e.xyz);o.pos.x+=s.x*.20*e.w*u.lens.x;o.pos.y+=s.y*.22*e.w*u.lens.y;o.uv=s;o.life=e.w;if(e.w<=0.){o.pos=vec4f(2,2,2,1);}return o;}
 fn density(p:vec3f)->f32{let v=p*4.;return sin(v.x+sin(v.z*1.7))*sin(v.y+.8*u.fx.y)*.13+sin(2.4*v.z-u.fx.y*2.+v.x)*.07;}
 @fragment fn flame(i:V)->@location(0) vec4f{let r=dot(i.uv,i.uv);if(r>=1.){discard;}let depth=sqrt(1.-r);var sum=vec4f(0);for(var n=0;n<12;n++){let p=vec3f(i.uv,mix(-depth,depth,(f32(n)+.5)/12.));let d=clamp(.87-length(p)+density(p),0.,1.);let a=1.-exp(-d*depth*.53);let c=mix(vec3f(.16,.10,.08),vec3f(1.,.62,.12),clamp(d*1.9,0.,1.));sum+=vec4f(c*a,a)*(1.-sum.a);}return vec4f(sum.rgb/max(sum.a,.0001),sum.a*.85);}
 `,
  });
  const compute = await device.createComputePipelineAsync({
    layout: "auto",
    compute: { module: shader, entryPoint: "update" },
  });
  const entries = [
    { binding: 0, resource: { buffer: uniforms } },
    { binding: 1, resource: { buffer: lights } },
  ];
  const group = device.createBindGroup({
    layout: compute.getBindGroupLayout(0),
    entries: [...entries, { binding: 2, resource: { buffer: pool } }],
  });
  const make = (v: string, f: string, add: boolean) =>
    device.createRenderPipelineAsync({
      layout: "auto",
      vertex: { module: shader, entryPoint: v },
      fragment: {
        module: shader,
        entryPoint: f,
        targets: [
          {
            format,
            blend: {
              color: {
                srcFactor: "src-alpha",
                dstFactor: add ? "one" : "one-minus-src-alpha",
              },
              alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha" },
            },
          },
        ],
      },
      depthStencil: {
        format: "depth24plus",
        depthCompare: "less-equal",
        depthWriteEnabled: false,
      },
    });
  const [sparks, volume] = await Promise.all([
    make("spark", "ember", true),
    make("volume", "flame", false),
  ]);
  const sg = device.createBindGroup({
      layout: sparks.getBindGroupLayout(0),
      entries: [entries[0], { binding: 3, resource: { buffer: pool } }],
    }),
    vg = device.createBindGroup({
      layout: volume.getBindGroupLayout(0),
      entries,
    });
  return {
    step(encoder: GPUCommandEncoder) {
      const p = encoder.beginComputePass();
      p.setPipeline(compute);
      p.setBindGroup(0, group);
      p.dispatchWorkgroups(Math.ceil(budget / 64));
      p.end();
    },
    draw(pass: GPURenderPassEncoder) {
      pass.setPipeline(volume);
      pass.setBindGroup(0, vg);
      pass.draw(6, 16);
      pass.setPipeline(sparks);
      pass.setBindGroup(0, sg);
      pass.drawIndirect(indirect, 0);
    },
  };
}
