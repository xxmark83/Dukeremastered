import { chromium, expect } from "@playwright/test";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
await mkdir("test-results", { recursive: true });
const browser = await chromium.launch({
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
const page = await browser.newPage({
  viewport: { width: 840, height: 500 },
  reducedMotion: "reduce",
});
try {
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => {
    if (
      /Invalid ShaderModule|ValidationError|Error while parsing WGSL/.test(
        m.text(),
      )
    )
      errors.push(m.text());
  });
  const url = process.env.BASE_URL || "http://127.0.0.1:3000/";
  await page.goto(url);
  const slot = {
    version: 1,
    x: 7,
    z: -9.29,
    yaw: -Math.PI / 2,
    pitch: 0,
    health: 100,
    ammo: 12,
    time: 0,
    saved: new Date().toISOString(),
    enemies: [
      [0, -2, 11],
      [0, 7, -6],
      [0, -8, -18],
      [0, 6, -29],
      [0, 19, 2],
    ],
    barrels: [true, true, true],
    panes: [true, true],
  };
  await page.evaluate((slot) => {
    localStorage.setItem(
      "duke.settings",
      JSON.stringify({
        preset: "Performance",
        weather: "Dry",
        reflections: false,
      }),
    );
    localStorage.setItem("duke.slot", JSON.stringify(slot));
  }, slot);
  await page.reload();
  async function load() {
    await page.getByText("LOAD GAME", { exact: true }).click();
    await page.getByText("RESUME SAVED ENCOUNTER").click();
    await expect(page.locator(".hud")).toBeVisible({ timeout: 90000 });
    await expect(page.locator("#panel")).not.toBeVisible({ timeout: 90000 });
  }
  async function save() {
    await page.keyboard.press("Escape");
    if (!(await page.locator("#panel").evaluate((d) => d.open)))
      await page.locator(".pausebtn").evaluate((b) => b.click());
    await page.getByText("SAVE GAME", { exact: true }).click();
    return page.evaluate(() => JSON.parse(localStorage.getItem("duke.slot")));
  }
  async function seed(s) {
    await page.getByText("MAIN MENU", { exact: true }).last().click();
    await page.evaluate(
      (s) => localStorage.setItem("duke.slot", JSON.stringify(s)),
      s,
    );
    await load();
  }
  await load();
  await page.mouse.click(420, 250);
  await expect(page.locator(".ammo b")).toHaveText("11");
  const cracked = await save();
  assert.equal(cracked.street.damage["shop-window"], 1);
  assert.equal(cracked.street.damage["street-railing"], 4);
  await seed({ ...cracked, cooldown: 0, pitch: 0 });
  await page.screenshot({ path: "test-results/street-window-cracks.png" });
  await page.mouse.click(420, 250);
  await expect(page.locator(".ammo b")).toHaveText("10");
  const broken = await save();
  assert.equal(broken.street.damage["shop-window"], 0);
  assert.equal(broken.street.bodies["shop-window-fragment-1"][10], 1);
  await seed({ ...broken, x: 8.3, z: -8.25, yaw: -Math.PI / 2, pitch: 0 });
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(5400);
  await page.keyboard.up("KeyW");
  const moving = await save();
  assert.notDeepEqual(
    moving.street.bodies["bin-0"].slice(0, 3),
    broken.street.bodies["bin-0"].slice(0, 3),
  );
  assert.equal(moving.street.damage["shop-window"], 0);
  assert.deepEqual(errors, []);
  console.log(
    "Glass cracking, breakage, visible fragments, saved damage and physical bin displacement passed.",
  );
} finally {
  await browser.close();
}
