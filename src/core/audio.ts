import { $ } from "./utils.js";

// ---------- AUDIO ----------
export let ac,
  master,
  muted = false,
  step = 0,
  nextT = 0;
export const hz = (m) => 440 * 2 ** ((m - 69) / 12);
function tone(
  f: number,
  t: number,
  d: number,
  type: OscillatorType = "square",
  v = 0.06,
  to?: number,
) {
  if (!ac) return;
  const o = ac.createOscillator(),
    g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
  g.gain.setValueAtTime(v, t);
  g.gain.exponentialRampToValueAtTime(0.0008, t + d);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + d + 0.02);
}
function noise(t: number, d: number, v: number, f = 4000) {
  if (!ac) return;
  const n = (ac.sampleRate * d) | 0,
    b = ac.createBuffer(1, n, ac.sampleRate),
    a = b.getChannelData(0);
  for (let i = 0; i < n; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = ac.createBufferSource(),
    l = ac.createBiquadFilter(),
    g = ac.createGain();
  s.buffer = b;
  l.type = "bandpass";
  l.frequency.value = f;
  g.gain.value = v;
  s.connect(l).connect(g).connect(master);
  s.start(t);
}
const now = () => (ac ? ac.currentTime : 0);
export const SFX = {
  jump: () => tone(260, now(), 0.16, "square", 0.05, 620),
  bounce: () => tone(180, now(), 0.28, "triangle", 0.16, 760),
  sun: () => {
    tone(hz(83), now(), 0.07);
    tone(hz(88), now() + 0.07, 0.2);
  },
  hit: () => {
    noise(now(), 0.12, 0.2, 900);
    [67, 71, 74, 79, 83].forEach((m, i) =>
      tone(hz(m), now() + 0.05 + i * 0.07, 0.18),
    );
  },
  ok: () => [72, 76, 79].forEach((m, i) => tone(hz(m), now() + i * 0.06, 0.14)),
  no: () => tone(150, now(), 0.2, "square", 0.05, 95),
  fall: () => tone(500, now(), 0.4, "triangle", 0.14, 90),
  snap: () => {
    noise(now(), 0.05, 0.35, 5000);
    noise(now() + 0.09, 0.07, 0.3, 2600);
  },
  beep: () => tone(hz(69), now(), 0.3, "square", 0.08),
  boom: () => {
    noise(now(), 0.5, 0.22, 300 + Math.random() * 900);
    tone(700 + Math.random() * 500, now(), 0.4, "triangle", 0.03, 200);
  },
  blip: () => tone(520, now(), 0.025, "square", 0.018),
  mmh() {
    if (!ac) return;
    const t = now(),
      o = ac.createOscillator(),
      l = ac.createBiquadFilter(),
      g = ac.createGain(),
      v = ac.createOscillator(),
      vg = ac.createGain();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(205, t);
    o.frequency.linearRampToValueAtTime(262, t + 0.3);
    o.frequency.linearRampToValueAtTime(185, t + 1.15);
    v.frequency.value = 5.5;
    vg.gain.value = 5;
    v.connect(vg).connect(o.frequency);
    l.type = "lowpass";
    l.frequency.value = 480;
    l.Q.value = 5;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.24, t + 0.14);
    g.gain.setValueAtTime(0.24, t + 0.7);
    g.gain.linearRampToValueAtTime(0, t + 1.2);
    o.connect(l).connect(g).connect(master);
    o.start(t);
    v.start(t);
    o.stop(t + 1.25);
    v.stop(t + 1.25);
  },
};
// 8 battute originali, crome. 0 = pausa
export const MEL = [
  76, 0, 79, 76, 81, 0, 79, 76, 74, 0, 77, 74, 79, 0, 77, 74, 72, 0, 76, 79, 84,
  0, 83, 79, 81, 79, 77, 0, 76, 0, 74, 0, 76, 0, 79, 76, 81, 0, 83, 84, 86, 0,
  84, 81, 79, 0, 77, 0, 76, 79, 84, 0, 83, 79, 76, 0, 74, 77, 79, 83, 84, 0, 0,
  0,
];
export const BAS = [57, 50, 48, 53, 57, 50, 48, 55];
export function initAudio(getState: () => string) {
  if (ac) {
    ac.resume();
    return;
  }
  const browserWindow = window as typeof window & {
    webkitAudioContext?: typeof AudioContext;
  };
  const A = window.AudioContext || browserWindow.webkitAudioContext;
  if (!A) return;
  ac = new A();
  master = ac.createGain();
  master.gain.value = muted ? 0 : 0.8;
  master.connect(ac.destination);
  ac.resume();
  nextT = ac.currentTime + 0.1;
  setInterval(() => {
    if (document.hidden || ac.state !== "running") return;
    if (nextT < ac.currentTime - 0.3) nextT = ac.currentTime + 0.05;
    while (nextT < ac.currentTime + 0.25) {
      const s = step % 64,
        b = BAS[s >> 3],
        q = getState() === "dialog" ? 0.45 : 1,
        m = MEL[s];
      if (m) tone(hz(m), nextT, 0.17, "square", 0.026 * q);
      if (s % 2 === 0)
        tone(
          hz(b - 12 + (s % 8 === 4 ? 7 : 0)),
          nextT,
          0.2,
          "triangle",
          0.11 * q,
        );
      if (s % 2)
        tone(
          hz(b + [12, 15, 19, 24][(s >> 1) & 3]),
          nextT,
          0.07,
          "square",
          0.009 * q,
        );
      if (s % 4 === 2) noise(nextT, 0.05, 0.05 * q, 6500);
      nextT += 0.17;
      step++;
    }
  }, 60);
}
export function setupAudioControls(clearKeys: () => void) {
  $("mute").onclick = () => {
    muted = !muted;
    if (master) master.gain.value = muted ? 0 : 0.8;
    $("mute").textContent = muted ? "AUDIO OFF" : "AUDIO ON";
  };
  document.addEventListener("visibilitychange", () => {
    clearKeys();
    if (ac) document.hidden ? ac.suspend() : ac.resume();
  });
}
