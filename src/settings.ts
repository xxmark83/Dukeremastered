export const presets = [
  "Performance",
  "Mobile Ultra",
  "Desktop Ultra",
  "Extreme Cinematic",
] as const;
export type Preset = (typeof presets)[number];
export const targets = {
  Performance: { scale: 0.82, sparks: 96, shadow: 0 },
  "Mobile Ultra": { scale: 1.15, sparks: 192, shadow: 512 },
  "Desktop Ultra": { scale: 1.45, sparks: 384, shadow: 1024 },
  "Extreme Cinematic": { scale: 2, sparks: 768, shadow: 2048 },
};
export const weatherModes = ["Dry", "Rain", "Storm"] as const;
export type Weather = (typeof weatherModes)[number];
const mobile = matchMedia("(pointer:coarse)").matches;
const defaults = {
  preset: (mobile ? "Mobile Ultra" : "Desktop Ultra") as Preset,
  audio: true,
  volume: 0.55,
  sensitivity: 1,
  reflections: true,
  fog: true,
  weather: "Rain" as Weather,
  bloom: true,
  gi: false,
  ao: false,
  temporal: false,
  dof: false,
  blur: false,
  gyro: false,
  leftHanded: false,
  touchSize: 49,
  touchOpacity: 0.82,
  diagnostics: false,
  classic: false,
};
export const settings = { ...defaults };
try {
  Object.assign(
    settings,
    JSON.parse(localStorage.getItem("duke.settings") || "{}"),
  );
  if (!presets.includes(settings.preset)) settings.preset = defaults.preset;
  if (!weatherModes.includes(settings.weather))
    settings.weather = defaults.weather;
} catch {}
export function persist() {
  localStorage.setItem("duke.settings", JSON.stringify(settings));
}
