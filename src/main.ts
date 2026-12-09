import "./style.css";
import { editTouch } from "./touch";
import {
  appEvents,
  installed,
  canPrompt,
  offlineStatus,
  apple,
  promptInstall,
} from "./pwa";
import { settings, persist, presets, weatherModes } from "./settings";
import { unlock, sfx, volume } from "./sound";
import { localData, inspectGrp } from "./archive";
import type { play, Saved, End } from "./game";
const icons: Record<string, string> = {
  install: '<path d="M12 2v13m-5-5 5 5 5-5M4 16v5h16v-5"/>',
  nuke: '<circle cx="12" cy="12" r="2.35" fill="currentColor"/><path id="blade" d="M2 12a10 10 0 0 1 5-8.66l3.25 5.63A3.5 3.5 0 0 0 8.5 12Z" fill="currentColor"/><use href="#blade" transform="rotate(120 12 12)"/><use href="#blade" transform="rotate(240 12 12)"/>',
  play: '<path d="m6 3 14 9-14 9z" fill="currentColor" stroke="none"/>',
  arrow: '<path d="M3 12h17m-7-7 7 7-7 7"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  folder: '<path d="M3 7V5h6l3 3h8v3M3 8h7l2 2h10l-3 10H2z"/>',
  sliders:
    '<path d="M3 6h6m4 0h8M3 12h11m4 0h3M3 18h3m4 0h11"/><circle cx="11" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="8" cy="18" r="2"/>',
  pad: '<path d="M7 6H17c3 0 4 3 5 10 1 5-3 5-6 0H8c-3 5-7 5-6 0C3 9 4 6 7 6Z"/><path d="M5 11h6m-3-3v6m8-3h.1m3 2h.1"/>',
  audio:
    '<path d="M3 9h4l5-4v14l-5-4H3zM15 8c3 2 3 6 0 8m3-11c5 4 5 10 0 14"/>',
  mute: '<path d="M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6"/>',
  expand: '<path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/>',
  pin: '<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.3"/>',
};
function drawIcon(name: string) {
  return (
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    icons[name] +
    "</svg>"
  );
}
document
  .querySelectorAll<HTMLElement>("[data-icon]")
  .forEach((i) => (i.innerHTML = drawIcon(i.dataset.icon!)));
const $ = <E extends HTMLElement = HTMLElement>(s: string) =>
    document.querySelector<E>(s)!,
  panel = $<HTMLDialogElement>("#panel"),
  body = $("#body"),
  shell = $("#shell"),
  host = $("#stage");
let game: Awaited<ReturnType<typeof play>> | undefined,
  mode = "",
  original: HTMLIFrameElement | undefined,
  maps: string[] = [],
  timer: ReturnType<typeof setTimeout>;
function toast(msg: string) {
  $("#notice").textContent = msg;
  clearTimeout(timer);
  timer = setTimeout(() => ($("#notice").textContent = ""), 2900);
}
function audioLabel() {
  const on = settings.audio;
  $("#audio i").innerHTML = drawIcon(on ? "audio" : "mute");
  $("#audio span").textContent = "AUDIO " + (on ? "ON" : "OFF");
  $("#audio").setAttribute("aria-pressed", String(on));
}
audioLabel();
$("#audio").onclick = () => {
  unlock();
  settings.audio = !settings.audio;
  persist();
  volume();
  audioLabel();
  sfx("ui");
};
$("#screen").onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    toast("Fullscreen is unavailable in this browser.");
  }
};
function modal(title: string, id: string) {
  mode = id;
  $("#dialog-title").textContent = title;
  body.replaceChildren();
  if (!panel.open) panel.showModal();
  $("#close").hidden = id === "busy" || id === "dead" || id === "win";
}
function close() {
  if (mode === "busy" || mode === "dead" || mode === "win") return;
  panel.close();
  if (mode === "pause") game?.resume();
  mode = "";
}
$("#close").onclick = close;
panel.addEventListener("cancel", (e) => {
  e.preventDefault();
  close();
});
panel.addEventListener("click", (e) => {
  if (e.target === panel) {
    const r = panel.getBoundingClientRect();
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
      close();
  }
});
function button(label: string, fn: () => void, primary = false) {
  const b = document.createElement("button");
  b.className = "action" + (primary ? " primary" : "");
  b.textContent = label;
  b.insertAdjacentHTML("beforeend", drawIcon("chevron"));
  b.onclick = () => {
    sfx("ui");
    fn();
  };
  body.append(b);
  return b;
}
function hint(text: string) {
  const p = document.createElement("p");
  p.className = "hint";
  p.textContent = text;
  body.append(p);
}
function row(label: string, control: HTMLElement) {
  const l = document.createElement("label");
  l.className = "row";
  l.textContent = label;
  l.append(control);
  body.append(l);
}
function home() {
  game?.dispose();
  game = undefined;
  original?.remove();
  original = undefined;
  host.classList.remove("active");
  host.replaceChildren();
  shell.hidden = false;
  if (panel.open) panel.close();
  mode = "";
  document.exitPointerLock?.();
}
let checkpoint: Saved | undefined;
try {
  const saved = JSON.parse(localStorage.getItem("duke.checkpoint") || "null");
  if (saved?.version === 1 && saved.finale === "defend" && saved.health > 0)
    checkpoint = saved;
} catch {}
function setCheckpoint(save: Saved | undefined) {
  checkpoint = save;
  try {
    if (save) localStorage.setItem("duke.checkpoint", JSON.stringify(save));
    else localStorage.removeItem("duke.checkpoint");
  } catch {}
}
function onGameMenu(reason: End) {
  modal(
    reason === "pause"
      ? "Paused"
      : reason === "win"
        ? "Sector cleared"
        : "Duke is down",
    reason,
  );
  if (reason === "pause") {
    button("RESUME", close, true);
    button("SAVE GAME", () => {
      try {
        localStorage.setItem("duke.slot", JSON.stringify(game?.save()));
        hint("Encounter saved on this device.");
      } catch {
        hint("Device storage is unavailable.");
      }
    });
  } else {
    if (reason === "win") setCheckpoint(undefined);
    if (reason === "dead" && checkpoint && game?.save().finale)
      button("RETRY FROM BOX OFFICE", () => void start(checkpoint), true);
    hint(
      reason === "win"
        ? "The boulevard is secure."
        : "The boulevard is still occupied.",
    );
    button("REPLAY ENCOUNTER", () => void start(), true);
  }
  button("MAIN MENU", home);
}
async function start(save?: Saved) {
  if (game) {
    game.dispose();
    game = undefined;
  }
  modal("Entering Hollywood", "busy");
  hint("Preparing the boulevard, materials and graphics pipelines…");
  try {
    const { play } = await import("./game");
    game = await play(host, onGameMenu, save, setCheckpoint);
    if (!save) setCheckpoint(undefined);
    shell.hidden = true;
    panel.close();
    mode = "";
  } catch (e) {
    home();
    modal("Graphics unavailable", "error");
    hint(e instanceof Error ? e.message : "The scene could not start.");
    button("MAIN MENU", home, true);
  }
}
async function campaign() {
  modal("New game", "campaign");
  hint(
    "Fight through a neon-lit Hollywood boulevard in the standalone remastered encounter.",
  );
  button("PLAY BOULEVARD ENCOUNTER", () => void start(), true);
  hint(
    "Play the original L.A. Meltdown campaign with your own Duke Nukem 3D game data. Your GRP stays on this device.",
  );
  if (!maps.length) {
    try {
      const d = await localData<Uint8Array>("grp");
      if (d) maps = inspectGrp(d);
    } catch {}
  }
  if (mode !== "campaign") return;
  if (maps.length) {
    const select = document.createElement("select");
    maps.forEach((m) => {
      const o = new Option(
        m.replace(".MAP", "") +
          (m === "E1L1.MAP" ? " · Hollywood Holocaust" : ""),
        m.slice(3).split(".")[0],
      );
      select.add(o);
    });
    row("Original level", select);
    button("LAUNCH ORIGINAL CAMPAIGN", () => {
      panel.close();
      mode = "original";
      shell.hidden = true;
      host.classList.add("active");
      original = document.createElement("iframe");
      original.allow = "fullscreen; autoplay";
      original.style.cssText = "width:100%;height:100%;border:0";
      original.src = "/original.html?level=" + select.value;
      host.append(original);
      original.focus();
    });
  }
  button(maps.length ? "REPLACE LOCAL GRP" : "IMPORT DUKE3D.GRP", () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".grp,.GRP";
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return;
      try {
        if (f.size > 150000000) throw Error("Archive exceeds 150 MB.");
        const bytes = new Uint8Array(await f.arrayBuffer());
        const list = inspectGrp(bytes);
        await localData("grp", bytes);
        maps = list;
        await campaign();
      } catch (e) {
        hint(e instanceof Error ? e.message : "Import failed.");
      }
    };
    input.click();
  });
}
window.addEventListener("message", (e) => {
  if (
    e.origin === location.origin &&
    e.source === original?.contentWindow &&
    e.data === "duke-engine-exit"
  )
    home();
});
function load() {
  modal("Load game", "load");
  let s: Saved | undefined;
  try {
    s = JSON.parse(localStorage.getItem("duke.slot") || "null");
  } catch {}
  if (s?.version === 1 && s.health > 0) {
    hint("Boulevard encounter · " + new Date(s.saved).toLocaleString());
    button("RESUME SAVED ENCOUNTER", () => void start(s), true);
  } else
    hint(
      "No saved encounter on this device. Pause during a boulevard encounter to save your progress.",
    );
  if (checkpoint)
    button("RESUME BOX OFFICE CHECKPOINT", () => void start(checkpoint));
  button("NEW GAME", () => void campaign());
}
function installation() {
  modal("Install app", "install");
  if (installed()) hint("Duke 3D is running as an installed app.");
  else if (canPrompt()) {
    button(
      "INSTALL DUKE 3D",
      async () => {
        try {
          await promptInstall();
        } catch {
          toast("Use the install option in your browser menu.");
        }
      },
      true,
    );
  } else if (apple)
    hint(
      "In Safari, tap Share, then Add to Home Screen. Enable Open as Web App if offered and tap Add.",
    );
  else
    hint(
      "Open your browser menu and choose Install app or Add to Home screen when available.",
    );
  hint(offlineStatus());
  button("DONE", close);
}
const installButton = $("#install");
function updateInstall() {
  installButton.hidden =
    installed() || !(canPrompt() || matchMedia("(any-pointer:coarse)").matches);
  if (mode === "install" && panel.open) installation();
}
installButton.onclick = installation;
appEvents.addEventListener("change", updateInstall);
updateInstall();

function touchOptions() {
  modal("Touch controls", "touch-settings");
  const side = document.createElement("input");
  side.type = "checkbox";
  side.checked = settings.leftHanded;
  side.onchange = () => {
    settings.leftHanded = side.checked;
    persist();
  };
  row("Left-handed layout", side);
  for (const [key, label, min, max, step] of [
    ["touchSize", "Button size", 44, 60, 1],
    ["touchOpacity", "Button opacity", 0.35, 1, 0.05],
    ["sensitivity", "Look sensitivity", 0.2, 2, 0.05],
  ] as const) {
    const c = document.createElement("input");
    c.type = "range";
    c.min = String(min);
    c.max = String(max);
    c.step = String(step);
    c.value = String(settings[key]);
    c.oninput = () => {
      settings[key] = Number(c.value);
      persist();
    };
    row(label, c);
  }
  button("EDIT BUTTON POSITIONS", () => {
    panel.close();
    mode = "layout";
    shell.hidden = true;
    host.classList.add("active", "edit-layout");
    editTouch(host, () => {
      host.classList.remove("active", "edit-layout");
      shell.hidden = false;
      touchOptions();
    });
  });
  hint(
    "Drag on the movement side to walk. Push farther forward to sprint. Swipe the other side to look, or drag the fire button to track a target while shooting. Tap the reticle to toggle precision aim.",
  );
  button("DONE", close, true);
}
function options() {
  modal("Settings", "settings");
  const select = document.createElement("select");
  presets.forEach((x) =>
    select.add(new Option(x, x, x === settings.preset, x === settings.preset)),
  );
  select.onchange = () => {
    settings.preset = select.value as typeof settings.preset;
    persist();
  };
  row("Encounter quality", select);
  const weather = document.createElement("select");
  for (const mode of weatherModes) weather.add(new Option(mode, mode));
  weather.value = settings.weather;
  weather.onchange = () => {
    settings.weather = weather.value as typeof settings.weather;
    persist();
  };
  row("Boulevard weather", weather);
  button("TOUCH CONTROLS", touchOptions);
  button("APP INSTALLATION", installation);
  for (const [k, l] of [
    ["reflections", "Planar street reflections"],
    ["fog", "Distance fog"],
    ["bloom", "HDR bloom"],
    ["ao", "Ambient occlusion"],
    ["gi", "Indirect lighting"],
    ["temporal", "Temporal antialiasing"],
    ["dof", "Depth of field"],
    ["blur", "Motion blur"],
    ["classic", "Classic encounter HUD"],
    ["diagnostics", "Frame diagnostics"],
  ] as const) {
    const c = document.createElement("input");
    c.type = "checkbox";
    c.checked = settings[k];
    c.onchange = () => {
      settings[k] = c.checked;
      persist();
    };
    row(l, c);
  }
  if (
    "DeviceOrientationEvent" in window &&
    matchMedia("(pointer:coarse)").matches
  ) {
    const c = document.createElement("input");
    c.type = "checkbox";
    c.checked = settings.gyro;
    c.onchange = async () => {
      try {
        const sensor = DeviceOrientationEvent as unknown as {
          requestPermission?: () => Promise<string>;
        };
        settings.gyro =
          c.checked &&
          (!sensor.requestPermission ||
            (await sensor.requestPermission()) === "granted");
        c.checked = settings.gyro;
        persist();
      } catch {
        c.checked = settings.gyro = false;
        persist();
        hint("Motion sensor access is unavailable.");
      }
    };
    row("Gyroscope aiming", c);
  }
  for (const [k, l, max] of [
    ["volume", "Audio volume", 1],
    ["sensitivity", "Look sensitivity", 2],
  ] as const) {
    const c = document.createElement("input");
    c.type = "range";
    c.min = k === "volume" ? "0" : ".2";
    c.max = String(max);
    c.step = ".05";
    c.value = String(settings[k]);
    c.oninput = () => {
      settings[k] = Number(c.value);
      persist();
      volume();
    };
    row(l, c);
  }
  button("DONE", close, true);
}
function controls() {
  modal("Controls", "controls");
  for (const [a, b] of [
    ["Move / sprint", "W A S D / Shift"],
    ["Look / fire", "Mouse / Left click"],
    ["Jump / reload", "Space / R"],
    ["Rocket / pistol", "2 / 1"],
    ["Use / pause", "E / Esc"],
    ["Gamepad", "Sticks · RT fire · A use"],
  ]) {
    const k = document.createElement("kbd");
    k.textContent = b;
    row(a, k);
  }
  hint(
    "Original campaign bindings and saves are in the EDuke32 Escape menu. F8 switches graphics. F10 returns to the main menu.",
  );
  button("TOUCH CONTROLS", touchOptions);
  button("BACK", close, true);
  const credits = document.createElement("p");
  credits.className = "hint";
  credits.innerHTML =
    '<a href="/licenses.html" target="_blank" rel="noopener">Source and credits ↗</a>';
  body.append(credits);
}
const acts: Record<string, () => void> = {
  play: () => void campaign(),
  load,
  settings: options,
  controls,
};
document.querySelectorAll<HTMLButtonElement>("[data-act]").forEach(
  (b) =>
    (b.onclick = () => {
      unlock();
      sfx("ui");
      acts[b.dataset.act!]();
    }),
);
window.addEventListener("keydown", (e) => {
  if (
    panel.open ||
    shell.hidden ||
    ["INPUT", "SELECT"].includes((e.target as HTMLElement).tagName)
  )
    return;
  const buttons = [
    ...document.querySelectorAll<HTMLButtonElement>("nav button"),
  ];
  if (e.code === "ArrowDown" || e.code === "ArrowUp") {
    e.preventDefault();
    const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
    buttons[
      (i + (e.code === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length
    ].focus();
  } else if (e.key === "Enter" && document.activeElement === document.body)
    buttons[0].click();
});
const cn = $<HTMLCanvasElement>("#embers"),
  ctx = cn.getContext("2d")!,
  reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
let previous = 0;
function animate(t: number) {
  requestAnimationFrame(animate);
  if (shell.hidden || document.hidden || reduced || t - previous < 40) return;
  previous = t;
  const w = shell.clientWidth,
    h = shell.clientHeight;
  if (cn.width !== w || cn.height !== h) {
    cn.width = w;
    cn.height = h;
  }
  ctx.clearRect(0, 0, w, h);
  for (let i = 0; i < 38; i++) {
    const f = (t * 0.0001 * (0.43 + (i % 5) * 0.1) + i * 0.163) % 1,
      x = w * (0.46 + 0.47 * ((i * 0.618) % 1)) + 32 * Math.sin(f * 3 + i),
      y = h * (0.84 - f * 0.7);
    ctx.fillStyle = "rgba(255,157,72," + Math.sin(f * Math.PI) * 0.68 + ")";
    ctx.fillRect(x, y, 1.3, 1.4 + (i % 3) * 0.65);
  }
}
requestAnimationFrame(animate);
void import("./menu-render")
  .then((m) => m.renderMenu(shell, $(".backdrop")))
  .catch(() => {});
