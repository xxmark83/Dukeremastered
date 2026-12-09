import { mountTouch } from "./touch";
import { localData, inspectGrp } from "./archive";
import { originalRenderer } from "./original-render";
import { settings } from "./settings";
type FS = {
  writeFile: (s: string, b: Uint8Array | string) => void;
  readFile: (s: string) => Uint8Array;
  readdir: (s: string) => string[];
  stat: (s: string) => { mtime: Date };
};
type Module = {
  awaitingInput: boolean;
  usesTouchHUD: boolean;
  touchPrecision?: boolean;
  readTouch?: (out: Float32Array) => void;
  initialLevel: number;
  modernActors?: boolean;
  onActors?: (v: Float32Array) => void;
  onPistol?: (k: number, x: number, y: number) => void;
  canvas: HTMLCanvasElement;
  arguments: string[];
  FS: FS;
  preRun: (() => void)[];
  onWorldFrame: (...a: number[]) => void;
  onGeometry?: NonNullable<
    Awaited<ReturnType<typeof originalRenderer>>
  >["geometry"];
  onEmitters?: (v: Float32Array) => void;
  onCoverage?: (v: Uint8Array, w: number, h: number) => void;
  onAbort: (s: string) => void;
  onRuntimeInitialized: () => void;
  _Web_SetMute?: (n: number) => void;
};
declare global {
  interface Window {
    Module: Module;
  }
}
const src = document.querySelector<HTMLCanvasElement>("#canvas")!,
  gpu = document.querySelector<HTMLCanvasElement>("#gpu")!,
  msg = document.querySelector<HTMLElement>("#load")!,
  compare = document.querySelector<HTMLButtonElement>("#compare")!;
let enhanced = true,
  worldSeen = false;
let mouseEngaged = false;
window.addEventListener(
  "mousemove",
  (event) => {
    if (!mouseEngaged) event.stopImmediatePropagation();
  },
  true,
);
src.addEventListener("pointerdown", () => {
  mouseEngaged = true;
  if (window.Module) window.Module.awaitingInput = false;
});
const mtimes = new Map<string, number>();
let saves: Record<string, Uint8Array> = {};
async function persist() {
  const fs = window.Module?.FS;
  if (!fs) return;
  let dirty = false;
  for (const name of fs.readdir("/")) {
    if (!/\.(esv|sav|cfg)$/i.test(name)) continue;
    const time = fs.stat("/" + name).mtime.getTime();
    if (time === mtimes.get(name)) continue;
    mtimes.set(name, time);
    saves[name] = fs.readFile("/" + name).slice();
    dirty = true;
  }
  if (dirty) await localData("engine.saves", saves);
}
document.querySelector<HTMLButtonElement>("#back")!.onclick = async () => {
  await persist();
  parent.postMessage("duke-engine-exit", location.origin);
};
async function boot() {
  const data = await localData<Uint8Array>("grp");
  if (!data) throw Error("Import DUKE3D.GRP from the main menu.");
  const maps = inspectGrp(data),
    level = Number(new URLSearchParams(location.search).get("level") || 1);
  if (!maps.includes("E1L" + level + ".MAP"))
    throw Error("This level is unavailable in the imported archive.");
  const renderer = await originalRenderer(gpu, src).catch((e) => {
    console.warn("Enhanced renderer unavailable", e);
    return undefined;
  });
  compare.hidden = !renderer;
  saves = (await localData<Record<string, Uint8Array>>("engine.saves")) || {};
  compare.onclick = () => {
    enhanced = !enhanced;
    window.Module.modernActors = enhanced;
    window.Module.onGeometry = enhanced ? renderer?.geometry : undefined;
    window.Module.onCoverage = enhanced ? renderer?.coverage : undefined;
    window.Module.onEmitters = enhanced ? renderer?.emitters : undefined;
    gpu.hidden = !enhanced;
    compare.textContent = enhanced ? "Classic · F8" : "Enhanced · F8";
    src.focus();
  };
  window.Module = {
    awaitingInput: true,
    usesTouchHUD: matchMedia("(pointer:coarse)").matches,
    initialLevel: level,
    modernActors: !!renderer,
    onActors: renderer?.actors,
    onPistol:
      renderer &&
      ((kick, x, y) =>
        renderer.pistol(kick, x, y, !!window.Module.touchPrecision)),
    canvas: src,
    arguments: ["-nosetup", "-nologo", "-v1", "-l" + level, "-s2"],
    FS: undefined as unknown as FS,
    preRun: [
      () => {
        const fs = window.Module.FS;
        fs.writeFile("/DUKE3D.GRP", data);
        for (const [key, value] of Object.entries(saves))
          if (/^[\w. -]+\.(esv|sav|cfg)$/i.test(key))
            fs.writeFile("/" + key, value);
        if (!saves["eduke32.cfg"])
          fs.writeFile(
            "/eduke32.cfg",
            "[Screen Setup]\nScreenMode = 0\nScreenWidth = 800\nScreenHeight = 600\nScreenBPP = 8\n",
          );
      },
    ],
    onRuntimeInitialized: () => {
      msg.textContent = "Entering L.A. Meltdown…";
      src.focus();
      setInterval(() => void persist().catch(console.error), 2000);
      setTimeout(
        () => window.Module._Web_SetMute?.(settings.audio ? 0 : 1),
        1200,
      );
    },
    onAbort: (s) => {
      msg.textContent = "Engine stopped. " + s;
    },
    onWorldFrame: (_x, _y, _z, _a, _s, _h, _w, kick, episode, level) => {
      worldSeen = true;
      gpu.dataset.level = "E" + (episode + 1) + "L" + (level + 1);
      msg.textContent = "";
      renderer?.flash(kick > 0 && kick < 4 ? 0.82 : 0);
    },
    onGeometry: renderer?.geometry,
    onEmitters: renderer?.emitters,
    onCoverage: renderer?.coverage,
  };
  const s = document.createElement("script");
  s.src = "/engine/eduke32.js";
  s.onerror = () =>
    (msg.textContent =
      "Engine download failed. Return to the main menu to retry.");
  document.body.append(s);
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.code === "F8" || e.code === "F10") {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.code === "F8") compare.click();
        else document.querySelector<HTMLButtonElement>("#back")!.click();
      }
    },
    true,
  );
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.isTrusted && !["F8", "F10", "Escape"].includes(e.code))
        window.Module.awaitingInput = false;
    },
    true,
  );
  function draw() {
    if (renderer && worldSeen && enhanced) {
      try {
        renderer.draw();
        gpu.hidden = !gpu.dataset.triangles;
      } catch (e) {
        console.warn("Enhanced rendering stopped", e);
        enhanced = false;
        gpu.hidden = true;
        compare.hidden = true;
        window.Module.modernActors = false;
        window.Module.onGeometry = undefined;
        window.Module.onCoverage = undefined;
        window.Module.onEmitters = undefined;
      }
    }
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
  src.addEventListener("click", () => {
    src.focus();
    if (!window.Module.usesTouchHUD)
      src.requestPointerLock?.()?.catch(() => {});
  });
  window.addEventListener("pagehide", () => renderer?.dispose());
  if (window.Module.usesTouchHUD) {
    let x = 0,
      y = 0,
      dx = 0,
      dy = 0,
      held = 0,
      tapped = 0;
    const bits = { fire: 1, use: 2, jump: 4, crouch: 8, swap: 16 } as const;
    function clear() {
      x = y = dx = dy = held = tapped = 0;
      window.Module.touchPrecision = false;
    }
    const touch = mountTouch(
      document.body,
      {
        move(side, forward, sprint) {
          x = side;
          y = forward;
          held = sprint ? held | 32 : held & ~32;
          if (side || forward) window.Module.awaitingInput = false;
        },
        look(horizontal, vertical) {
          window.Module.awaitingInput = false;
          const scale =
            settings.sensitivity * (window.Module.touchPrecision ? 0.58 : 1);
          dx += horizontal * scale * 1.3;
          dy -= vertical * scale * 0.4;
        },
        action(action, active) {
          window.Module.awaitingInput = false;
          if (action === "aim") {
            window.Module.touchPrecision = active;
            return;
          }
          if (action === "reload") return;
          const bit = bits[action];
          if (active) {
            held |= bit;
            tapped |= bit;
          } else held &= ~bit;
        },
      },
      false,
    );
    window.Module.readTouch = (out) => {
      out[0] = x;
      out[1] = y;
      out[2] = dx;
      out[3] = dy;
      out[4] = held | tapped;
      dx = dy = tapped = 0;
    };
    window.addEventListener("blur", clear);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) clear();
    });
    window.addEventListener(
      "pagehide",
      () => {
        touch.dispose();
        clear();
      },
      { once: true },
    );
  }
}
void boot().catch((e) => {
  msg.textContent = e.message;
  compare.hidden = true;
});
