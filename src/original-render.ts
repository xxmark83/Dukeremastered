import {buildMesh} from './build-mesh';
const shader=`
struct Params {cam:vec4f, lens:vec4f, fx:vec4f}; @group(0) @binding(0) var<uniform> u:Params;
@group(0) @binding(1) var source:texture_2d<f32>; @group(0) @binding(2) var samp:sampler;
struct Vertex { @builtin(position) pos:vec4f,@location(0) world:vec3f };
@vertex fn world(@location(0) p:vec3f)->Vertex{let v=p-u.cam.xyz;let f=vec2f(cos(u.cam.w),sin(u.cam.w));let d=dot(v.xy,f);var o:Vertex;
o.pos=vec4f(dot(v.xy,vec2f(-f.y,f.x))*u.lens.x,-v.z*u.lens.y+d*u.lens.z,d-.014,d);o.world=p;return o;}
fn grade(col:vec3f)->vec3f{return max(vec3f(0), (col-0.034)*1.09)*vec3f(1.035,1.,.98);}
@fragment fn lit(i:Vertex)->@location(0) vec4f{let uv=i.pos.xy/u.fx.zw;let c=textureSample(source,samp,uv).rgb;let n=normalize(cross(dpdx(i.world),dpdy(i.world))+vec3f(1e-8));let dist=distance(i.world,u.cam.xyz);let light=normalize(u.cam.xyz-i.world+vec3f(.001));
let pulse=u.fx.x*abs(dot(n,light))/(1.+dist*dist*.07);let cool=abs(n.z)*.035+min(.055,dist*.0018);
return vec4f(grade(c)*(1.+vec3f(1.4,.74,.27)*pulse)+vec3f(.015,.024,.044)*cool*8.,1.);}
@vertex fn fullscreen(@builtin(vertex_index) n:u32)->@builtin(position) vec4f{let v=array<vec2f,3>(vec2f(-1,-1),vec2f(3,-1),vec2f(-1,3));return vec4f(v[n],.9999,1);}
@fragment fn base(@builtin(position) p:vec4f)->@location(0) vec4f{let c=textureSample(source,samp,p.xy/u.fx.zw).rgb;return vec4f(grade(c),1);}
`;
export async function originalRenderer(canvas:HTMLCanvasElement,src:HTMLCanvasElement){
 const adapter=await navigator.gpu?.requestAdapter();if(!adapter)return;const device=await adapter.requestDevice(),ctx=canvas.getContext('webgpu')!,format=navigator.gpu.getPreferredCanvasFormat();ctx.configure({device,format,alphaMode:'opaque'});
 const code=device.createShaderModule({code:shader});const layout=device.createBindGroupLayout({entries:[{binding:0,visibility:3,buffer:{}},{binding:1,visibility:2,texture:{}},{binding:2,visibility:2,sampler:{}}]}),pl=device.createPipelineLayout({bindGroupLayouts:[layout]});
 const make=(geometry:boolean)=>device.createRenderPipelineAsync({layout:pl,vertex:{module:code,entryPoint:geometry?'world':'fullscreen',buffers:geometry?[{arrayStride:12,attributes:[{shaderLocation:0,offset:0,format:'float32x3'}]}]:[]},fragment:{module:code,entryPoint:geometry?'lit':'base',targets:[{format}]},primitive:{topology:'triangle-list'},depthStencil:{format:'depth24plus',depthWriteEnabled:geometry,depthCompare:geometry?'less':'always'}});
 const [base,world]=await Promise.all([make(false),make(true)]),uni=device.createBuffer({size:48,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST}),sampler=device.createSampler({minFilter:'linear',magFilter:'linear'});
 let last=new Int32Array(0),buf:GPUBuffer|undefined,count=0,tex:GPUTexture|undefined,depth:GPUTexture|undefined,group:GPUBindGroup,sw=0,sh=0,shot=0;const params=new Float32Array(12);
 return {flash(v:number){shot=v},geometry(rows:Int32Array,x:number,y:number,z:number,ang:number,horizon:number,range:number,aspect:number){
 if(rows.length!==last.length||rows.some((v,i)=>v!==last[i])){last=new Int32Array(rows);const a=buildMesh(rows);buf?.destroy();buf=device.createBuffer({size:Math.max(4,a.byteLength),usage:GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST});device.queue.writeBuffer(buf,0,a);count=a.length/3}
 const rx=65536/Math.max(range,1);params.set([x/1024,y/1024,z/16384,ang/65536*Math.PI/1024,rx,rx*src.width/src.height*(aspect/65536),-(horizon/65536-100)/100,0],0)
 },draw(){if(!src.width||!src.height)return;if(sw!==src.width||sh!==src.height||canvas.width!==canvas.clientWidth||canvas.height!==canvas.clientHeight){sw=src.width;sh=src.height;canvas.width=Math.max(1,canvas.clientWidth);canvas.height=Math.max(1,canvas.clientHeight);tex?.destroy();depth?.destroy();tex=device.createTexture({size:[sw,sh],format:'rgba8unorm',usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT});depth=device.createTexture({size:[canvas.width,canvas.height],format:'depth24plus',usage:GPUTextureUsage.RENDER_ATTACHMENT});group=device.createBindGroup({layout,entries:[{binding:0,resource:{buffer:uni}},{binding:1,resource:tex.createView()},{binding:2,resource:sampler}]})}
 device.queue.copyExternalImageToTexture({source:src},{texture:tex!},[sw,sh]);params.set([shot,0,canvas.width,canvas.height],8);device.queue.writeBuffer(uni,0,params);const enc=device.createCommandEncoder(),pass=enc.beginRenderPass({colorAttachments:[{view:ctx.getCurrentTexture().createView(),loadOp:'clear',storeOp:'store',clearValue:[0,0,0,1]}],depthStencilAttachment:{view:depth!.createView(),depthLoadOp:'clear',depthClearValue:1,depthStoreOp:'discard'}});pass.setBindGroup(0,group);pass.setPipeline(base);pass.draw(3);if(buf&&count){pass.setPipeline(world);pass.setVertexBuffer(0,buf);pass.draw(count)}pass.end();device.queue.submit([enc.finish()])},dispose(){device.destroy()}}
}
