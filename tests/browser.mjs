import { chromium, expect } from "@playwright/test";
import { mkdir } from "node:fs/promises";
const out = "test-results";
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  headless: true,
  args: [
    "--no-sandbox",
    "--enable-unsafe-webgpu",
    "--use-angle=swiftshader",
    "--enable-features=Vulkan",
    "--use-vulkan=swiftshader",
    "--enable-unsafe-swiftshader",
    "--disable-dev-shm-usage",
  ],
});
const page = await browser.newPage({
  viewport: { width: 1440, height: 900 },
  reducedMotion: "reduce",
});
const errors = [];
page.on("pageerror", (e) => {
  errors.push(e.message);
  console.error(e.message);
});
page.on("console", (m) => {
  if (m.type() === "error" || m.type() === "warning")
    console.log(m.type(), m.text().slice(0, 2000));
});
try {
  await page.goto(process.env.BASE_URL || "http://127.0.0.1:3000");
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: out + "/menu.png" });
  await page.getByText("SETTINGS", { exact: true }).click();
  await page.getByLabel("Frame diagnostics").check();
  await page.getByText("DONE", { exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: out + "/mobile.png" });
  await page.setViewportSize({ width: 960, height: 600 });
  await page.getByText("NEW GAME", { exact: true }).click();
  await page.getByText("PLAY BOULEVARD ENCOUNTER").click();
  await page.waitForSelector(".hud", { timeout: 90000 });
  await page.waitForFunction(
    () => !document.querySelector("#panel").open,
    null,
    { timeout: 120000 },
  );
  await page.waitForTimeout(1000);
  await page.screenshot({ path: out + "/encounter.png", timeout: 60000 });
  console.log("DIAGNOSTICS", await page.locator(".diagnostics").textContent());
  await page.locator("#stage canvas").click({ position: { x: 405, y: 329 } });
  await page.keyboard.press("Digit2");
  await page.mouse.down();
  await page.waitForTimeout(500);
  await page.mouse.up();
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(1100);
  await page.keyboard.up("KeyW");
  await page.keyboard.press("Escape");
  if (!(await page.locator("#panel").evaluate((d) => d.open)))
    await page.locator(".pausebtn").click();
  await page.getByText("SAVE GAME", { exact: true }).click();
  console.log(
    "SAVED",
    await page.evaluate(() => localStorage.getItem("duke.slot")),
  );
  await page.getByText("MAIN MENU", { exact: true }).last().click();
  await page.getByText("LOAD GAME", { exact: true }).click();
  await expect(page.getByText("RESUME SAVED ENCOUNTER")).toBeVisible();
  await page.getByText("RESUME SAVED ENCOUNTER").click();
  await page.waitForFunction(
    () =>
      document.querySelector(".hud") && !document.querySelector("dialog").open,
    null,
    { timeout: 120000 },
  );
  await expect(page.locator(".ammo small").first()).toHaveText("RPG");
  if (errors.length) throw Error(errors.join("\n"));
} finally {
  await browser.close();
}
