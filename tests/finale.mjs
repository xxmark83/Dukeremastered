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
    x: 22.3,
    z: 2,
    yaw: Math.PI / 2,
    pitch: -0.17,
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
  await page.keyboard.press("KeyE");
  await expect(page.locator(".objective")).toContainText("2 LEFT");
  const checkpoint = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("duke.checkpoint")),
  );
  assert.equal(checkpoint.finale, "defend");
  assert.deepEqual(
    checkpoint.enemies.slice(5).map((e) => e[0]),
    [3, 3],
  );
  await page.reload();
  await page.getByText("LOAD GAME", { exact: true }).click();
  await page.getByText("RESUME BOX OFFICE CHECKPOINT").click();
  await expect(page.locator(".objective")).toContainText("2 LEFT", {
    timeout: 90000,
  });
  await expect(page.locator("#panel")).not.toBeVisible({ timeout: 90000 });
  await page.screenshot({ path: "test-results/box-office-finale.png" });
  await page.keyboard.press("Digit2");
  await page.mouse.click(405, 255);
  await expect(page.locator(".objective")).toContainText(
    "GREEN EXTRACTION RING",
    { timeout: 45000 },
  );
  const cleared = await save();
  assert.equal(cleared.finale, "exit");
  assert(cleared.enemies.slice(5).every((e) => e[0] <= 0));
  await seed({ ...cleared, x: 7.7, z: 12.1 });
  await page.keyboard.press("KeyE");
  await expect(
    page.getByRole("heading", { name: "Sector cleared" }),
  ).toBeVisible();
  assert.equal(
    await page.evaluate(() => localStorage.getItem("duke.checkpoint")),
    null,
  );
  assert.deepEqual(errors, []);
  console.log(
    "Box-office activation, checkpoint reload, both reinforcements, saved extraction state and mission completion passed.",
  );
} finally {
  await browser.close();
}
