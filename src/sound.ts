import { settings } from "./settings";
let ctx: AudioContext | undefined,
  bus: GainNode | undefined,
  wind: AudioBufferSourceNode | undefined;
let weatherGain: GainNode | undefined;
let reverb: ConvolverNode | undefined,
  wet: GainNode | undefined,
  inside = false;
export function acoustics(indoor: boolean) {
  if (ctx && wet && inside !== indoor) {
    inside = indoor;
    wet.gain.setTargetAtTime(indoor ? 0.3 : 0.055, ctx.currentTime, 0.25);
    weatherGain?.gain.setTargetAtTime(ambienceLevel(), ctx.currentTime, 0.25);
  }
}
export function unlock() {
  if (!ctx) {
    ctx = new AudioContext();
    bus = ctx.createGain();
    bus.connect(ctx.destination);
    reverb = ctx.createConvolver();
    const ir = ctx.createBuffer(
      2,
      Math.floor(ctx.sampleRate * 1.35),
      ctx.sampleRate,
    );
    for (let c = 0; c < 2; c++) {
      const a = ir.getChannelData(c);
      for (let i = 0; i < a.length; i++)
        a[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / a.length, 4);
    }
    reverb.buffer = ir;
    wet = ctx.createGain();
    wet.gain.value = 0.055;
    reverb.connect(wet).connect(bus);
  }
  void ctx.resume();
  volume();
}
export function volume() {
  if (ctx && bus)
    bus.gain.setTargetAtTime(
      settings.audio ? settings.volume : 0,
      ctx.currentTime,
      0.025,
    );
}
function noise(seconds: number) {
  const a = ctx!,
    b = a.createBuffer(1, Math.ceil(a.sampleRate * seconds), a.sampleRate);
  const data = b.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const n = a.createBufferSource();
  n.buffer = b;
  return n;
}
function ambienceLevel() {
  const outdoors =
    settings.weather === "Storm"
      ? 0.108
      : settings.weather === "Rain"
        ? 0.073
        : 0.039;
  return outdoors * (inside ? 0.34 : 1);
}
export function ambience(on: boolean) {
  if (wind) {
    const previous = wind;
    const previousGain = weatherGain;
    previous.onended = () => {
      previous.disconnect();
      previousGain?.disconnect();
    };
    wind.stop();
    wind = undefined;
    weatherGain = undefined;
  }
  if (!on || !ctx || !bus) return;
  wind = noise(2);
  wind.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.value = settings.weather === "Dry" ? 280 : 1150;
  const g = (weatherGain = ctx.createGain());
  g.gain.value = ambienceLevel();
  wind.connect(f).connect(g).connect(bus);
  wind.start();
}
export function sfx(
  kind:
    | "shot"
    | "boom"
    | "step"
    | "ui"
    | "hit"
    | "glass"
    | "reload"
    | "charge"
    | "armor"
    | "case"
    | "wood"
    | "paper",
  pan = 0,
  dist = 0,
) {
  if (!ctx || !bus || !settings.audio) return;
  const t = ctx.currentTime;
  const p = ctx.createStereoPanner();
  p.pan.value = Math.max(-1, Math.min(1, pan));
  p.connect(bus);
  if (reverb) p.connect(reverb);
  const tonal =
    kind === "boom" || kind === "shot" || kind === "ui" || kind === "charge";
  const spec = {
      shot: [0.14, 1550, 0.8],
      boom: [0.88, 880, 1],
      step: [0.07, 310, 0.21],
      ui: [0.045, 750, 0.09],
      hit: [0.13, 400, 0.35],
      glass: [0.44, 4900, 0.39],
      reload: [0.1, 2400, 0.2],
      charge: [0.39, 820, 0.2],
      armor: [0.17, 3750, 0.35],
      case: [0.065, 4300, 0.115],
      wood: [0.11, 1200, 0.26],
      paper: [0.09, 2250, 0.075],
    }[kind],
    [d, f, v] = spec;
  const n = noise(d),
    filter = ctx.createBiquadFilter(),
    g = ctx.createGain();
  filter.type = kind === "glass" ? "highpass" : "lowpass";
  filter.frequency.setValueAtTime(f, t);
  filter.frequency.exponentialRampToValueAtTime(Math.max(80, f * 0.18), t + d);
  g.gain.setValueAtTime(v / (1 + 0.08 * dist), t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  n.connect(filter).connect(g).connect(p);
  n.start();
  n.onended = () => {
    n.disconnect();
    filter.disconnect();
    g.disconnect();
    if (!tonal) p.disconnect();
  };
  if (tonal) {
    const o = ctx.createOscillator(),
      e = ctx.createGain();
    o.frequency.setValueAtTime(
      kind === "charge"
        ? 250
        : kind === "ui"
          ? 400
          : kind === "boom"
            ? 101
            : 185,
      t,
    );
    o.frequency.exponentialRampToValueAtTime(
      kind === "charge" ? 1040 : kind === "ui" ? 570 : 31,
      t + d,
    );
    e.gain.setValueAtTime((v * 0.6) / (1 + 0.08 * dist), t);
    e.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(e).connect(p);
    o.start();
    o.stop(t + d);
    o.onended = () => {
      o.disconnect();
      e.disconnect();
      p.disconnect();
    };
  }
}
