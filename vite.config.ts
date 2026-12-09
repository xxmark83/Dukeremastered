import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
const { version } = JSON.parse(
  readFileSync(new URL("./package.json", import.meta.url), "utf8"),
) as { version: string };

function buildRevision() {
  const vercelCommit = process.env.VERCEL_GIT_COMMIT_SHA;
  if (vercelCommit && /^[0-9a-f]{40}$/i.test(vercelCommit))
    return vercelCommit.slice(0, 7);
  try {
    return execFileSync("git", ["rev-parse", "--short=7", "HEAD"], {
      cwd: new URL(".", import.meta.url),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "local";
  }
}
const revision = buildRevision();

export default defineConfig({
  plugins: [
    {
      name: "duke-build-label",
      transformIndexHtml(html) {
        return html
          .replaceAll("__REMASTER_VERSION__", version)
          .replaceAll("__REMASTER_REVISION__", revision);
      },
    },
  ],
  server: { host: "0.0.0.0", port: 3000, strictPort: true, allowedHosts: true },
  preview: {
    host: "0.0.0.0",
    port: 3000,
    strictPort: true,
    allowedHosts: true,
  },
  build: {
    rollupOptions: { input: { main: "index.html", original: "original.html" } },
  },
});
