import { chromium, expect } from "@playwright/test";
import { mkdir } from "node:fs/promises";
await mkdir("test-results", { recursive: true });
const b = await chromium.launch({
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
const errors = [];
const url = process.env.BASE_URL || "http://127.0.0.1:3000";
async function open(options, settings) {
  const page = await b.newPage({ ...options, reducedMotion: "reduce" });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (
      /Error while parsing WGSL|Invalid ShaderModule|ValidationError/.test(
        m.text(),
      )
    )
      errors.push(m.text().slice(0, 320));
  });
  await page.addInitScript(
    (s) => localStorage.setItem("duke.settings", JSON.stringify(s)),
    settings,
  );
  await page.goto(url);
  await page.getByText("NEW GAME", { exact: true }).click();
  await page.getByText("PLAY BOULEVARD ENCOUNTER").click();
  await page.waitForFunction(
    () =>
      document.querySelector(".hud") && !document.querySelector("dialog").open,
    null,
    { timeout: 120000 },
  );
  return page;
}
try {
  const p = await open(
    { viewport: { width: 640, height: 400 } },
    {
      preset: "Extreme Cinematic",
      temporal: true,
      gi: true,
      ao: true,
      blur: true,
      dof: true,
      diagnostics: true,
    },
  );
  await p.keyboard.press("Digit2");
  await expect(p.locator(".ammo small").first()).toHaveText("RPG");
  await p.mouse.down();
  await p.waitForFunction(
    () => document.querySelector(".ammo b")?.textContent === "03",
    null,
    { timeout: 30000 },
  );
  await p.mouse.up();
  await p.screenshot({ path: "test-results/cinematic.png", timeout: 60000 });
  console.log("Cinematic options and rocket fire verified");
  await p.close();
  const m = await open(
    {
      viewport: { width: 430, height: 852 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 1,
    },
    { preset: "Mobile Ultra", reflections: false },
  );
  await expect(m.locator(".touch")).toBeVisible();
  await m.locator("[data-touch=fire]").tap();
  await m.waitForFunction(
    () => document.querySelector(".ammo b")?.textContent === "11",
    null,
    { timeout: 20000 },
  );
  await m.locator(".pausebtn").tap();
  await expect(m.getByText("RESUME", { exact: true })).toBeVisible();
  console.log("Touch fire and pause verified");
  await m.close();
  if (errors.length) throw Error(errors.join("\n"));
} finally {
  await b.close();
}
