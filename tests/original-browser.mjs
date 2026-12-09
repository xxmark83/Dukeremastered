import { chromium, expect } from "@playwright/test";
import { mkdir } from "node:fs/promises";
const grp = process.env.DUKE_GRP;
if (!grp) throw Error("Set DUKE_GRP to a licensed local game archive.");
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
    "--disable-dev-shm-usage",
  ],
});
try {
  const p = await browser.newPage({
    viewport: { width: 960, height: 680 },
    reducedMotion: "reduce",
  });
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.error("ERROR", e);
  });
  p.on("console", (m) => {
    console.log(m.type(), m.text().slice(0, 350));
  });
  await p.goto(process.env.BASE_URL || "http://127.0.0.1:3000");
  await p.getByText("NEW GAME", { exact: true }).click();
  const f = p.waitForEvent("filechooser");
  await p.getByText("IMPORT DUKE3D.GRP").click();
  await (await f).setFiles(grp);
  await p.getByText("LAUNCH ORIGINAL CAMPAIGN").click();
  const frame = p.frameLocator("iframe");
  await expect(frame.locator("#load")).toHaveText("", { timeout: 90000 });
  await p.waitForFunction(
    () =>
      Number(
        document.querySelector("iframe").contentDocument.querySelector("#gpu")
          .dataset.triangles,
      ) > 0,
  );
  if (process.env.TRACE_CAMERA) {
    console.log(
      "CAMERA",
      await frame.locator("#canvas").evaluate(async (c) => {
        const m = window.Module,
          original = m.onGeometry;
        const frames = [];
        m.onGeometry = (rows, ...v) => {
          if (frames.length < 20) frames.push(v);
          original(rows, ...v);
        };
        await new Promise((r) => setTimeout(r, 1500));
        m.onGeometry = original;
        return frames;
      }),
    );
  }
  await p.waitForTimeout(2300);
  await p.screenshot({ path: "test-results/original.png" });
  console.log("READY", await frame.locator("#gpu").isVisible());
  await p.keyboard.press("F8");
  await expect(frame.locator("#gpu")).toBeHidden();
  await p.screenshot({ path: "test-results/classic.png" });
  await p.keyboard.press("F10");
  await expect(p.locator("#menu")).toBeVisible();
  if (process.env.ALL_MAPS === "1") {
    for (let level = 2; level <= 6; level++) {
      await p.getByText("NEW GAME", { exact: true }).click();
      await p.getByLabel("Original level").selectOption(String(level));
      await p.getByText("LAUNCH ORIGINAL CAMPAIGN").click();
      await p.waitForFunction(
        () =>
          Number(
            document
              .querySelector("iframe")
              ?.contentDocument?.querySelector("#gpu")?.dataset.triangles,
          ) > 0,
        null,
        { timeout: 60000 },
      );
      await expect(frame.locator("#gpu")).toHaveAttribute(
        "data-level",
        "E1L" + level,
      );
      console.log(
        "E1L" + level + " TRIANGLES",
        await frame.locator("#gpu").getAttribute("data-triangles"),
      );
      await p.keyboard.press("F10");
      await expect(p.locator("#menu")).toBeVisible();
    }
  }
  if (errors.length) throw Error(errors.join("\n"));
} finally {
  await browser.close();
}
