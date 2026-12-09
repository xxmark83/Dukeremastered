import "./touch.css";
import { settings } from "./settings";

const paths = {
  fire: '<circle cx="12" cy="12" r="7"/><path d="M12 1v6m0 10v6M1 12h6m10 0h6"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
  aim: '<path d="M9 3H5a2 2 0 0 0-2 2v4m12-6h4a2 2 0 0 1 2 2v4M3 15v4a2 2 0 0 0 2 2h4m6 0h4a2 2 0 0 0 2-2v-4"/><circle cx="12" cy="12" r="3"/>',
  jump: '<path d="m6 12 6-7 6 7m-6-7v13M4 20h16"/>',
  crouch:
    '<circle cx="15" cy="5" r="2"/><path d="m12 9-4 4 6 3-3 4H5m7-11 3 4h5"/>',
  reload: '<path d="M19 10a7.5 7.5 0 1 0-1 7m2-13v6h-6"/>',
  swap: '<path d="M3 7h16l-4-4m6 14H5l4 4"/>',
  use: '<path d="M8 13V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v6q0 6-5 6h-3q-2 0-4-3l-4-5q-1-3 2-2z"/>',
};
export type TouchAction = keyof typeof paths;
const labels: Record<TouchAction, string> = {
  fire: "Fire",
  aim: "Precision aim",
  jump: "Jump",
  crouch: "Crouch",
  reload: "Reload",
  swap: "Switch weapon",
  use: "Use",
};
type Point = [number, number];
type Layout = Partial<Record<TouchAction, Point>>;
const landscape = () => innerWidth >= innerHeight;
const layoutKey = () =>
  "duke.touch." +
  (landscape() ? "wide." : "tall.") +
  (settings.leftHanded ? "left" : "right");
function readLayout(): Layout {
  try {
    return JSON.parse(localStorage.getItem(layoutKey()) || "{}") || {};
  } catch {
    return {};
  }
}
function controlsView(parent: HTMLElement, reload: boolean) {
  const view = document.createElement("div");
  view.className = "touch" + (settings.leftHanded ? " mirrored" : "");
  view.style.setProperty("--hud-size", settings.touchSize + "px");
  view.style.setProperty("--hud-opacity", String(settings.touchOpacity));
  view.innerHTML =
    '<div class="touch-look"></div><div class="touch-move"><div class="stick"><span></span></div></div><div class="touch-actions"></div>';
  const group = view.querySelector<HTMLElement>(".touch-actions")!;
  const buttons = new Map<TouchAction, HTMLButtonElement>();
  for (const action of Object.keys(paths) as TouchAction[]) {
    if (action === "reload" && !reload) continue;
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.touch = action;
    b.setAttribute("aria-label", labels[action]);
    if (action === "aim" || action === "crouch")
      b.setAttribute("aria-pressed", "false");
    b.innerHTML =
      '<svg aria-hidden="true" viewBox="0 0 24 24">' + paths[action] + "</svg>";
    group.append(b);
    buttons.set(action, b);
  }
  parent.append(view);
  function position(layout: Layout) {
    const rect = view.getBoundingClientRect();
    for (const [action, b] of buttons) {
      const pt = layout[action];
      if (!Array.isArray(pt) || pt.length !== 2 || !pt.every(Number.isFinite)) {
        b.classList.remove("placed");
        continue;
      }
      b.classList.add("placed");
      const half = b.offsetWidth / 2;
      b.style.left =
        Math.max(half, Math.min(rect.width - half, pt[0] * rect.width)) + "px";
      b.style.top =
        Math.max(half, Math.min(rect.height - half, pt[1] * rect.height)) +
        "px";
    }
  }
  return { view, buttons, position };
}
type TouchSink = {
  move: (x: number, y: number, sprint: boolean) => void;
  look: (dx: number, dy: number) => void;
  action: (action: TouchAction, active: boolean) => void;
};
export function mountTouch(
  parent: HTMLElement,
  sink: TouchSink,
  reload: boolean,
) {
  const { view, buttons, position } = controlsView(parent, reload);
  const moveZone = view.querySelector<HTMLElement>(".touch-move")!;
  const lookZone = view.querySelector<HTMLElement>(".touch-look")!;
  const stick = view.querySelector<HTMLElement>(".stick")!;
  const knob = stick.firstElementChild as HTMLElement;
  const abort = new AbortController();
  const options = { signal: abort.signal };
  const owned = new Map<
    number,
    {
      role: TouchAction | "move" | "look";
      x: number;
      y: number;
      target: HTMLElement;
    }
  >();
  const toggles = new Set<TouchAction>();
  function moveStick(x: number, y: number, origin: Point) {
    const dx = x - origin[0],
      dy = origin[1] - y,
      radius = stick.offsetWidth * 0.32;
    const distance = Math.hypot(dx, dy),
      scale = Math.min(1, distance / Math.max(1, radius));
    const strength = Math.max(0, (scale - 0.1) / 0.9);
    const nx = dx / (distance || 1),
      ny = dy / (distance || 1);
    const sprint = dy > radius * 1.35 && ny > 0.72;
    sink.move(nx * strength, ny * strength, sprint);
    knob.style.transform =
      "translate(" + nx * scale * radius + "px," + -ny * scale * radius + "px)";
    stick.classList.toggle("running", sprint);
  }
  function finish(id: number) {
    const p = owned.get(id);
    if (!p) return;
    owned.delete(id);
    if (p.role === "move") {
      sink.move(0, 0, false);
      stick.removeAttribute("style");
      stick.classList.remove("running", "moving");
      knob.style.removeProperty("transform");
    } else if (p.role !== "look" && p.role !== "aim" && p.role !== "crouch") {
      p.target.classList.remove("pressed");
      sink.action(p.role, false);
    }
    if (p.target.hasPointerCapture(id)) p.target.releasePointerCapture(id);
  }
  function reset() {
    for (const id of [...owned.keys()]) finish(id);
    for (const action of toggles) {
      buttons.get(action)?.setAttribute("aria-pressed", "false");
      sink.action(action, false);
    }
    toggles.clear();
  }
  view.addEventListener(
    "pointerdown",
    (e) => {
      if (e.button !== 0) return;
      const target = (e.target as HTMLElement).closest<HTMLElement>(
        "button,.touch-look,.touch-move",
      );
      if (!target) return;
      const role =
        target === moveZone
          ? "move"
          : target === lookZone
            ? "look"
            : (target.dataset.touch as TouchAction);
      if ([...owned.values()].some((p) => p.role === role)) return;
      e.preventDefault();
      target.setPointerCapture(e.pointerId);
      owned.set(e.pointerId, { role, x: e.clientX, y: e.clientY, target });
      if (role === "move") {
        const rect = moveZone.getBoundingClientRect();
        stick.classList.add("moving");
        stick.style.left = e.clientX - rect.left + "px";
        stick.style.top = e.clientY - rect.top + "px";
        moveStick(e.clientX, e.clientY, [e.clientX, e.clientY]);
      } else if (role === "aim" || role === "crouch") {
        if (toggles.has(role)) toggles.delete(role);
        else toggles.add(role);
        target.setAttribute("aria-pressed", String(toggles.has(role)));
        sink.action(role, toggles.has(role));
      } else if (role !== "look") {
        target.classList.add("pressed");
        sink.action(role, true);
      }
    },
    options,
  );
  view.addEventListener(
    "pointermove",
    (e) => {
      const p = owned.get(e.pointerId);
      if (!p) return;
      if (p.role === "move") moveStick(e.clientX, e.clientY, [p.x, p.y]);
      if (p.role === "look" || p.role === "fire") {
        sink.look(e.clientX - p.x, e.clientY - p.y);
        p.x = e.clientX;
        p.y = e.clientY;
      }
    },
    options,
  );
  for (const name of [
    "pointerup",
    "pointercancel",
    "lostpointercapture",
  ] as const)
    view.addEventListener(name, (e) => finish(e.pointerId), options);
  view.addEventListener("contextmenu", (e) => e.preventDefault(), options);
  window.addEventListener("blur", reset, options);
  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.hidden) reset();
    },
    options,
  );
  const resize = () => {
    reset();
    position(readLayout());
  };
  window.addEventListener("resize", resize, options);
  position(readLayout());
  return {
    reset,
    dispose() {
      reset();
      abort.abort();
      view.remove();
    },
  };
}
export function editTouch(parent: HTMLElement, done: () => void) {
  const { view, buttons, position } = controlsView(parent, true);
  view.classList.add("editing");
  const bar = document.createElement("div");
  bar.className = "touch-editor-bar";
  bar.innerHTML =
    '<strong>Move action buttons</strong><button type="button">Reset</button><button type="button">Cancel</button><button type="button">Save</button>';
  parent.append(bar);
  const abort = new AbortController();
  const layouts = new Map<string, Layout>();
  function current() {
    const key = layoutKey();
    if (!layouts.has(key)) layouts.set(key, readLayout());
    return layouts.get(key)!;
  }
  function refresh() {
    position(current());
  }
  function close() {
    abort.abort();
    view.remove();
    bar.remove();
    done();
  }
  const [reset, cancel, save] = bar.querySelectorAll("button");
  reset.onclick = () => {
    layouts.set(layoutKey(), {});
    refresh();
  };
  cancel.onclick = close;
  save.onclick = () => {
    for (const [key, value] of layouts)
      localStorage.setItem(key, JSON.stringify(value));
    close();
  };
  view.onpointerdown = (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>(
      "[data-touch]",
    );
    if (!b) return;
    e.preventDefault();
    b.setPointerCapture(e.pointerId);
    const rect = b.getBoundingClientRect(),
      offsetX = rect.left + rect.width / 2 - e.clientX,
      offsetY = rect.top + rect.height / 2 - e.clientY;
    const action = b.dataset.touch as TouchAction;
    const original = current()[action];
    b.onlostpointercapture = () => {
      const area = b.getBoundingClientRect();
      const cx = area.left + area.width / 2,
        cy = area.top + area.height / 2;
      for (const other of buttons.values()) {
        if (other === b) continue;
        const r = other.getBoundingClientRect();
        if (
          Math.hypot(cx - r.left - r.width / 2, cy - r.top - r.height / 2) <
          (area.width + r.width) * 0.46
        ) {
          if (original) current()[action] = original;
          else delete current()[action];
          refresh();
          break;
        }
      }
      b.onpointermove = null;
    };
    b.onpointermove = (event) => {
      if (!b.hasPointerCapture(event.pointerId)) return;
      const r = view.getBoundingClientRect();
      const clamp = (n: number, extent: number) =>
        Math.max(b.offsetWidth / 2, Math.min(extent - b.offsetWidth / 2, n)) /
        extent;
      current()[b.dataset.touch as TouchAction] = [
        clamp(event.clientX + offsetX - r.left, r.width),
        clamp(event.clientY + offsetY - r.top, r.height),
      ];
      refresh();
    };
  };
  window.addEventListener("resize", refresh, { signal: abort.signal });
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Escape") close();
    },
    { signal: abort.signal },
  );
  refresh();
}
