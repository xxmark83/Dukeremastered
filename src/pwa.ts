type InstallPrompt = Event & {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};
let promptEvent: InstallPrompt | undefined;
export const appEvents = new EventTarget();
let offline = "Preparing game files for offline play…";
function update(text?: string) {
  if (text) offline = text;
  appEvents.dispatchEvent(new Event("change"));
}
const mode = matchMedia("(display-mode:standalone)");
export const installed = () =>
  mode.matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;
export const canPrompt = () => Boolean(promptEvent);
export const offlineStatus = () => offline;
export const apple =
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  promptEvent = event as InstallPrompt;
  update();
});
window.addEventListener("appinstalled", () => {
  promptEvent = undefined;
  update();
});
mode.addEventListener("change", () => update());
export async function promptInstall() {
  const e = promptEvent;
  if (!e) return;
  promptEvent = undefined;
  try {
    await e.prompt();
    return (await e.userChoice).outcome;
  } finally {
    update();
  }
}
if (
  import.meta.env.PROD &&
  "serviceWorker" in navigator &&
  window.isSecureContext
) {
  navigator.serviceWorker
    .register("/sw.js", { updateViaCache: "none" })
    .then((reg) => {
      const report = () => {
        if (reg.active) update("Ready for offline play on this device.");
        else if (
          reg.installing?.state === "redundant" ||
          (!reg.installing && !reg.waiting)
        )
          update(
            "Offline download incomplete. Reopen the game online to retry.",
          );
      };
      report();
      const watch = () => {
        reg.installing?.addEventListener("statechange", report);
      };
      watch();
      reg.addEventListener("updatefound", watch);
      navigator.serviceWorker.ready.then(() =>
        update("Ready for offline play on this device."),
      );
    })
    .catch(() => update("Offline storage is unavailable in this browser."));
} else
  update(
    "Offline play requires the installed production build over HTTPS or localhost.",
  );
