/** Animated cover artwork. Sample heat refraction in image space so the haze
 * follows the burning hood through responsive cropping and camera movement. */
export async function renderMenu(root: HTMLElement, layer: HTMLElement) {
  if (!navigator.gpu || matchMedia("(prefers-reduced-motion: reduce)").matches)
    return;
  const adapter = await navigator.gpu.requestAdapter({
    powerPreference: "low-power",
  });
  if (!adapter || adapter.info?.isFallbackAdapter) return;
  const device = await adapter.requestDevice();
  const canvas = document.createElement("canvas"),
    context = canvas.getContext("webgpu");
  if (!context) {
    device.destroy();
    return;
  }
  canvas.style.cssText = "width:100%;height:100%;display:block";
  const format = navigator.gpu.getPreferredCanvasFormat();
  context.configure({ device, format, alphaMode: "opaque" });
  const bitmap = await createImageBitmap(
    await (await fetch("/art/hollywood.webp")).blob(),
  );
  const iw = bitmap.width,
    ih = bitmap.height,
    texture = device.createTexture({
      size: [iw, ih],
      format: "rgba8unorm",
      usage:
        GPUTextureUsage.COPY_DST |
        GPUTextureUsage.TEXTURE_BINDING |
        GPUTextureUsage.RENDER_ATTACHMENT,
    });
  device.queue.copyExternalImageToTexture({ source: bitmap }, { texture }, [
    iw,
    ih,
  ]);
  bitmap.close();
  const module = device.createShaderModule({
    code: `
 @group(0) @binding(0) var photo:texture_2d<f32>; @group(0) @binding(1) var linearSample:sampler;
 @group(0) @binding(2) var<uniform> u:vec4f;
 @vertex fn vert(@builtin(vertex_index) n:u32)->@builtin(position) vec4f{let p=array<vec2f,3>(vec2f(-1,-1),vec2f(3,-1),vec2f(-1,3));return vec4f(p[n],0.,1.);}
 @fragment fn frag(@builtin(position) pix:vec4f)->@location(0) vec4f{
 let screen=pix.xy/u.xy;let ratio=u.x/u.y/1.777;let crop=vec2f(min(1.,ratio),min(1.,1./ratio));let center=vec2f(select(.5,.62,u.w<680.),.5);
 var uv=(screen-center)*crop+center;let t=u.z;let fire=exp(-dot((uv-vec2f(.65,.59))*vec2f(13.,10.),(uv-vec2f(.65,.59))*vec2f(13.,10.)));
 uv.x+=fire*.0019*sin(uv.y*145.+t*3.)*sin(uv.x*64.-t*1.7);
 let wet=smoothstep(.72,.96,uv.y);uv.y+=wet*.0006*sin(uv.x*190.+uv.y*230.+t*1.5);
 let base=textureSampleLevel(photo,linearSample,uv,0).rgb;
 let flicker=fire*(sin(t*5.2)*.045+sin(t*8.1)*.025);
 return vec4f(base*(1.+vec3f(1.,.55,.18)*flicker),1.);
 }`,
  });
  const pipe = await device.createRenderPipelineAsync({
      layout: "auto",
      vertex: { module, entryPoint: "vert" },
      fragment: { module, entryPoint: "frag", targets: [{ format }] },
    }),
    uni = device.createBuffer({
      size: 16,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
  const group = device.createBindGroup({
    layout: pipe.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: texture.createView() },
      {
        binding: 1,
        resource: device.createSampler({
          minFilter: "linear",
          magFilter: "linear",
        }),
      },
      { binding: 2, resource: { buffer: uni } },
    ],
  });
  let last = 0,
    alive = true;
  void device.lost.then(() => {
    alive = false;
    canvas.remove();
  });
  function frame(t: number) {
    if (!alive) return;
    requestAnimationFrame(frame);
    if (
      root.hidden ||
      document.querySelector("dialog[open]") ||
      document.hidden ||
      t - last < 1000 / 18
    )
      return;
    last = t;
    const w = Math.round(root.clientWidth),
      h = Math.round(root.clientHeight);
    if (w !== canvas.width || h !== canvas.height) {
      canvas.width = w;
      canvas.height = h;
    }
    device.queue.writeBuffer(uni, 0, new Float32Array([w, h, t / 1000, w]));
    const enc = device.createCommandEncoder(),
      pass = enc.beginRenderPass({
        colorAttachments: [
          {
            view: context!.getCurrentTexture().createView(),
            loadOp: "clear",
            storeOp: "store",
            clearValue: [0, 0, 0, 1],
          },
        ],
      });
    pass.setPipeline(pipe);
    pass.setBindGroup(0, group);
    pass.draw(3);
    pass.end();
    device.queue.submit([enc.finish()]);
    if (!canvas.isConnected) layer.append(canvas);
  }
  requestAnimationFrame(frame);
}
