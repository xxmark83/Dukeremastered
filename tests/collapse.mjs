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
    x: 8,
    z: 3.8,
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
  async function move(ms) {
    await page.keyboard.down("KeyW");
    await page.waitForTimeout(ms);
    await page.keyboard.up("KeyW");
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
  await page.screenshot({ path: "test-results/marquee-before.png" });
  await page.mouse.move(420, 250);
  await page.mouse.down();
  await expect(page.locator(".objective")).toContainText("FRONT BLOCKED", {
    timeout: 45000,
  });
  await page.mouse.up();
  await page.screenshot({ path: "test-results/marquee-collapse.png" });
  await move(6200);
  const fell = await save();
  assert(
    fell.collapseTime > 1 &&
      fell.relayHealth === 0 &&
      fell.x < 11.63 &&
      fell.x > 10.9,
    JSON.stringify(fell),
  );
  console.log("Relay destroyed, collapse saved, main route blocked");
  await seed({ ...fell, x: 18, z: 9, yaw: 0 });
  await expect(page.locator(".objective")).toContainText("FRONT BLOCKED");
  await move(10500);
  await expect(page.locator(".objective")).toContainText(
    "ACTIVATE THE BOX OFFICE SWITCH",
  );
  const south = await save();
  assert(south.z < 6.45, JSON.stringify(south));
  console.log(
    "Saved collapse restored and southern service entrance traversed",
  );
  await seed({ ...fell, x: 18, z: -5, yaw: Math.PI });
  await move(10500);
  const north = await save();
  assert(north.z > -2.45, JSON.stringify(north));
  console.log("Northern service entrance traversed");
  await seed({ ...slot, x: 18, z: 9, yaw: 0 });
  await move(10500);
  const closed = await save();
  assert(closed.z > 7.45 && !closed.collapseTime, JSON.stringify(closed));
  console.log("Legacy intact save retains closed service entrance");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
