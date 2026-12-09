import { chromium, expect } from "@playwright/test";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
const url = process.env.BASE_URL || "http://127.0.0.1:3000";
const c = await chromium.launchPersistentContext("", {
  viewport: { width: 844, height: 390 },
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 1,
  reducedMotion: "reduce",

  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: [
    "--no-sandbox",
    "--enable-unsafe-webgpu",
    "--use-angle=swiftshader",
    "--enable-features=Vulkan",
    "--use-vulkan=swiftshader",
    "--enable-unsafe-swiftshader",
  ],
});
await mkdir("test-results", { recursive: true });
try {
  const p = await c.newPage(),
    d = await c.newCDPSession(p);
  const errors = [];
  p.on("requestfailed", (r) =>
    console.log("Request failed", r.url(), r.failure()?.errorText),
  );
  p.on("pageerror", (e) => errors.push(String(e)));
  p.on("console", (m) => {
    if (/Invalid ShaderModule|ValidationError/.test(m.text()))
      errors.push(m.text());
  });
  await p.goto(url);
  await p.evaluate(() => {
    localStorage.setItem(
      "duke.settings",
      JSON.stringify({
        preset: "Performance",
        reflections: false,
        bloom: false,
      }),
    );
  });
  await p.waitForFunction(() => navigator.serviceWorker.controller);
  const man = await d.send("Page.getAppManifest");
  assert(!man.errors?.length, JSON.stringify(man.errors));
  assert.equal(JSON.parse(man.data).display, "standalone");
  const install = await d.send("Page.getInstallabilityErrors");
  assert(!install.installabilityErrors.length, JSON.stringify(install));
  console.log("Chromium installability passed");
  const stored = await p.evaluate(async () => {
    const name = (await caches.keys()).find((x) =>
      x.startsWith("duke-remaster-"),
    );
    return (await (await caches.open(name)).keys()).map(
      (r) => new URL(r.url).pathname,
    );
  });
  assert(
    stored.includes("/index.html") &&
      stored.includes("/original.html") &&
      stored.includes("/engine/eduke32.wasm"),
  );
  assert(!stored.some((s) => /\.grp$/i.test(s)));
  await c.setOffline(true);
  await p.reload();
  await p.getByRole("button", { name: "Install app", exact: true }).tap();
  await expect(
    p.getByText("Ready for offline play on this device."),
  ).toBeVisible();
  await p.getByText("DONE", { exact: true }).tap();
  await p.getByText("CONTROLS", { exact: true }).tap();
  await p.getByText("TOUCH CONTROLS", { exact: true }).tap();
  await p.getByLabel("Left-handed layout").check();
  await p.getByText("EDIT BUTTON POSITIONS").tap();
  const fire = p.locator("[data-touch=fire]");
  async function center(locator) {
    const r = await locator.boundingBox();
    assert(r);
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  }
  const touch = async (type, points) =>
    d.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: points.map(({ x, y, id }) => ({
        x,
        y,
        id,
        radiusX: 4,
        radiusY: 4,
      })),
    });
  const old = await center(fire);
  await touch("touchStart", [{ ...old, id: 1 }]);
  await touch("touchMove", [{ x: old.x + 105, y: old.y - 75, id: 1 }]);
  await touch("touchEnd", []);
  const placed = await center(fire);
  assert(Math.abs(placed.y - (old.y - 75)) < 3);
  await p.getByText("Save", { exact: true }).tap();
  await p.getByText("DONE", { exact: true }).tap();
  await p.getByText("NEW GAME", { exact: true }).tap();
  await p.getByText("PLAY BOULEVARD ENCOUNTER").tap();
  await expect(p.locator(".hud")).toBeVisible({ timeout: 120000 });
  await expect(p.locator("#panel")).not.toBeVisible({ timeout: 60000 });
  assert(Math.abs((await center(fire)).x - placed.x) < 3);
  const joy = { x: 690, y: 292, id: 1 };
  const f = { ...(await center(fire)), id: 2 };
  await touch("touchStart", [joy]);
  await touch("touchStart", [joy, f]);
  await touch("touchMove", [
    { ...joy, y: 224 },
    { ...f, x: f.x + 37, y: f.y - 17 },
  ]);
  await expect(p.locator(".stick")).toHaveClass(/running/);
  await p.waitForFunction(
    () => Number(document.querySelector(".ammo b").textContent) <= 10,
    null,
    { timeout: 45000 },
  );
  await touch("touchEnd", []);
  await expect(p.locator(".stick")).not.toHaveClass(/running/);
  await p.locator("[data-touch=aim]").tap();
  await expect(p.locator("[data-touch=aim]")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await p.locator("[data-touch=crouch]").tap();
  await expect(p.locator("[data-touch=crouch]")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await p.locator("[data-touch=reload]").tap();
  await expect(p.locator(".ammo b")).toHaveText("12", { timeout: 45000 });
  await p.locator("[data-touch=swap]").tap();
  await expect(p.locator(".ammo small").first()).toHaveText("RPG");
  await p.screenshot({ path: "test-results/mobile-controls.png" });
  await p.locator(".pausebtn").tap();
  await p.getByText("SAVE GAME", { exact: true }).tap();
  const s = await p.evaluate(() =>
    JSON.parse(localStorage.getItem("duke.slot")),
  );
  assert(
    s.z < 21.8 && Math.abs(s.yaw + 0.39) > 0.05 && s.pitch > 0.02,
    JSON.stringify(s),
  );
  await p.getByText("MAIN MENU", { exact: true }).last().tap();
  console.log(
    "Offline Boulevard, simultaneous sprint/fire/look, reload, precision aim, stance and persisted HUD verified",
  );
  if (process.env.DUKE_GRP) {
    await p.getByText("NEW GAME", { exact: true }).tap();
    const chooser = p.waitForEvent("filechooser");
    await p.getByText("IMPORT DUKE3D.GRP").tap();
    await (await chooser).setFiles(process.env.DUKE_GRP);
    await p.getByText("LAUNCH ORIGINAL CAMPAIGN").tap();
    const frame = p.frameLocator("iframe");
    const canvas = frame.locator("#gpu");
    await expect(canvas).toHaveAttribute("data-level", "E1L1", {
      timeout: 90000,
    });
    await frame.locator("#canvas").evaluate(() => {
      window.framesSeen = [];
      const m = window.Module,
        orig = m.onWorldFrame,
        geo = m.onGeometry;
      m.onWorldFrame = (...v) => {
        window.framesSeen.push(v);
        orig(...v);
      };
      m.onGeometry = (rows, ...v) => {
        window.lastGeometry = v;
        geo(rows, ...v);
      };
    });
    await p.waitForFunction(
      () => document.querySelector("iframe").contentWindow.lastGeometry,
    );
    console.log("Offline original level and camera loaded");
    const original = await canvas.evaluate(() => ({
      frame: window.framesSeen.at(-1),
      geom: window.lastGeometry,
    }));
    const fire2 = {
      ...(await center(frame.locator("[data-touch=fire]"))),
      id: 2,
    };
    await touch("touchStart", [joy]);
    await touch("touchStart", [joy, fire2]);
    await touch("touchMove", [
      { ...joy, y: 222 },
      { ...fire2, x: fire2.x + 44, y: fire2.y - 29 },
    ]);
    await p.waitForFunction(
      (start) => {
        const w = document.querySelector("iframe").contentWindow;
        const g = w.lastGeometry;
        return (
          w.framesSeen.some((f) => f[7] > 0) &&
          Math.hypot(g[0] - start[0], g[1] - start[1]) > 5 &&
          Math.abs(g[3] - start[3]) > 65536 &&
          Math.abs(g[4] - start[4]) > 65536
        );
      },
      original.geom,
      { timeout: 45000 },
    );
    await touch("touchEnd", []);
    await frame.locator("[data-touch=aim]").tap();
    await p.waitForFunction(
      (start) =>
        document.querySelector("iframe").contentWindow.lastGeometry[5] <
        start * 0.8,
      original.geom[5],
      { timeout: 30000 },
    );
    await frame.locator("#back").tap();
    await expect(p.locator("#menu")).toBeVisible();
    console.log(
      "Offline imported WASM campaign movement, firing, yaw, pitch and zoom verified against live engine state",
    );
  }
  assert.deepEqual(errors, []);
} finally {
  await c.close();
}
