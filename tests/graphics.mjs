import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";
await mkdir("test-results", { recursive: true });
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: [
    "--no-sandbox",
    "--enable-unsafe-webgpu",
    "--enable-unsafe-swiftshader",
    "--use-angle=swiftshader",
    "--enable-features=Vulkan",
    "--use-vulkan=swiftshader",
  ],
});
const errors = [];
try {
  for (const key of process.env.GRAPHICS_CASES?.split(",") ?? [
    "baseline",
    "ao",
    "gi",
    "temporal",
    "dof",
    "blur",
    "all",
  ]) {
    const p = await b.newPage({
      viewport: { width: 640, height: 400 },
      reducedMotion: "reduce",
    });
    p.on("console", (m) => {
      if (m.type() === "error")
        console.log("render", key, m.text().slice(0, 350));
    });
    p.on("pageerror", (e) => errors.push(e.message));
    await p.addInitScript((k) => {
      const s = { preset: "Performance", reflections: false };
      for (const name of ["ao", "gi", "temporal", "dof", "blur"])
        s[name] = k === name || k === "all";
      localStorage.setItem("duke.settings", JSON.stringify(s));
    }, key);
    await p.goto(process.env.BASE_URL || "http://127.0.0.1:3000");
    await p.getByText("NEW GAME", { exact: true }).click();
    await p.getByText("PLAY BOULEVARD ENCOUNTER").click();
    await p.waitForFunction(
      () =>
        document.querySelector(".hud") &&
        !document.querySelector("dialog").open,
      null,
      { timeout: 100000 },
    );
    await p.waitForTimeout(1400);
    await p.screenshot({
      path: "test-results/effect-" + key + ".png",
      timeout: 60000,
    });
    console.log("captured", key);
    await p.close();
  }
  if (errors.length) throw Error(errors.join("\n"));
} finally {
  await b.close();
}
