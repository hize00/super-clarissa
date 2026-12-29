import { GAME_ELEMENTS, FINALE, FOTO } from "./ui/content.js";
import { SPR, IC } from "./rendering/pixel-art.js";
import {
  $,
  el,
  clamp,
  linearInterpolate,
  seededRandom,
  prefersReducedMotion,
  hexToRgb,
  mixHexColors,
  drawRectangle,
  copyIcon,
  canvasElement,
  canvasContext,
} from "./core/utils.js";
import { SFX, initAudio, setupAudioControls } from "./core/audio.js";
import {
  clearMovementKeys,
  isTouchDevice,
  movementKeys,
  setupInput,
} from "./ui/input.js";
import { getTypingAction, typeText } from "./ui/dialogs.js";
import { drawBackground, drawDisc as disc } from "./rendering/background.js";
import {
  ZONE_WIDTH,
  WORLD_END,
  TOWER_POSITION,
  GROUND_SEGMENTS,
  BLOCK_POSITIONS,
  GATE_POSITIONS,
  PLATFORM_POSITIONS,
  SPRINGS,
} from "./level/level-config.js";
import {
  createSolids,
  rectanglesOverlap,
  spawnParticleBurst,
  updateParticles,
  type Solid,
} from "./core/physics.js";
import { spawnFirework } from "./rendering/fireworks.js";

setupAudioControls(clearMovementKeys);

// ---------- LIVELLO (y=0 è il terreno, negativo verso l'alto) ----------
let blocks,
  gates,
  suns,
  ingr,
  boat,
  P,
  fol,
  parts,
  state = "title",
  found,
  sunN,
  greyR,
  camX,
  tick = 0,
  pop = null,
  zone0 = 0,
  snapC = null,
  fw = 0,
  safeX,
  toastT = 0,
  flame = false,
  table = false,
  gateMsg = 0;
function reset(from = 0) {
  blocks = BLOCK_POSITIONS.map((x, i) => ({
    x,
    y: i === 1 ? -124 : -80,
    w: 20,
    h: 20,
    hit: i < from,
    b: 0,
  }));
  gates = GATE_POSITIONS.map((x, i) => ({
    x,
    o: i < from ? 1 : 0,
    open: i < from,
  }));
  suns = [];
  const S = (x, y, n = 1) => {
    for (let i = 0; i < n; i++) suns.push({ x: x + i * 16, y });
  };
  S(101, -46, 2);
  S(240, -12, 2);
  S(395, -60, 2);
  S(646, -50);
  S(676, -62);
  S(760, -12, 3);
  S(990, -48, 2);
  S(1030, -12, 2);
  S(1575, -52);
  S(1646, -46, 2);
  S(1876, -96, 3);
  S(2156, -46, 2);
  S(2215, -12, 2);
  S(2800, -44, 4);
  S(3100, -12, 3);
  ingr = [
    { k: "octo", x: 2450, y: -14, n: "il polpo" },
    { k: "clam", x: 2504, y: -50, n: "le vongole" },
    { k: "pasta", x: 2560, y: -14, n: "gli spaghetti" },
  ].map((o) => ({ ...o, got: from > 8 }));
  boat = { x: 2742, w: 46, on: false, v: 0 };
  P = {
    x: from ? from * ZONE_WIDTH + 12 : 40,
    y: -28,
    w: 10,
    h: 28,
    vx: 0,
    vy: 0,
    f: 1,
    g: true,
    coy: 0,
    buf: 0,
    an: 0,
  };
  safeX = P.x;
  fol = [];
  ["f1", "f2", "f3"].forEach((k, i) =>
    fol.push({
      k,
      x: 3 * ZONE_WIDTH + 218 + i * 19,
      y: 0,
      vy: 0,
      f: -1,
      on: from > 3,
      gone: false,
      an: 0,
      sp: 34 + i * 15,
    }),
  );
  fol.push({
    k: "him",
    x: 4 * ZONE_WIDTH + 238,
    y: 0,
    vy: 0,
    f: -1,
    on: from > 4,
    an: 0,
    sp: 19,
  });
  if (from > 8) fol.slice(0, 3).forEach((f) => (f.gone = true));
  fol.forEach((f) => {
    if (f.on && !f.gone) f.x = P.x - f.sp;
  });
  parts = [];
  found = from;
  sunN = 0;
  greyR = from > 5 ? 9999 : 0;
  camX = 0;
  pop = null;
  flame = from > 2;
  table = from > 8;
  fw = 0;
  hud();
}
const hud = () => {
  $("cd").textContent = found < 10 ? "-" + (10 - found) : "23:59";
  $("mz").hidden = found > 9;
};
function toast(s) {
  $("toast").textContent = s;
  $("toast").hidden = false;
  toastT = 150;
}

// ---------- INPUT ----------
const press = () => {
  movementKeys.jump = 1;
  if (P) P.buf = 8;
};
setupInput({
  getState: () => state,
  startGame: start,
  getTypingAction,
  pressJump: press,
});
// scorciatoia: si può anche toccare direttamente il blocco, se è vicino
canvasElement.addEventListener("pointerdown", (e) => {
  if (state !== "play") return;
  const r = canvasElement.getBoundingClientRect(),
    x = ((e.clientX - r.left) / r.width) * W + camX,
    y = ((e.clientY - r.top) / r.height) * H - GY;
  blocks.forEach((b, i) => {
    if (
      !b.hit &&
      i === found &&
      x > b.x - 10 &&
      x < b.x + 30 &&
      y > b.y - 10 &&
      y < b.y + 30
    )
      Math.abs(P.x - b.x) < 90 ? strike(i) : toast("Avvicinati un po'!");
  });
});

// ---------- FISICA ----------
function solids(): Solid[] {
  return createSolids(GROUND_SEGMENTS, blocks, gates);
}
const hitR = rectanglesOverlap;

function strike(i) {
  const b = blocks[i];
  if (b.hit) {
    b.b = 6;
    SFX.no();
    return;
  }
  if (i === 8 && ingr.some((o) => !o.got)) {
    b.b = 6;
    SFX.no();
    toast(
      "Mancano: " +
        ingr
          .filter((o) => !o.got)
          .map((o) => o.n)
          .join(", "),
    );
    return;
  }
  b.hit = true;
  b.b = 10;
  SFX.hit();
  state = "pop";
  clearMovementKeys();
  pop = { i, t: 0 };
  for (let k = 0; k < 18; k++)
    burst(b.x + 10, b.y + 8, ["#f0bd4c", "#fff6ea", "#c9586c"][k % 3]);
}

const burst = (x, y, color, speed = 90, lifetime = 40) =>
  spawnParticleBurst(parts, x, y, color, speed, lifetime);

function update() {
  tick++;
  const D = 1 / 60;
  blocks.forEach((b) => b.b > 0 && b.b--);
  gates.forEach((g) => {
    if (g.open && g.o < 1) g.o = Math.min(1, g.o + 0.03);
  });
  parts = updateParticles(parts, D);
  if (toastT && !--toastT) $("toast").hidden = true;
  if (gateMsg) gateMsg--;
  if (greyR && greyR < 9000) greyR += 4;
  if (state === "title") return;
  const play = state === "play";
  let ax = play ? movementKeys.right - movementKeys.left : 0;
  if (state === "final") {
    const tx = TOWER_POSITION + 30;
    ax = Math.abs(P.x - tx) > 3 ? Math.sign(tx - P.x) * 0.7 : 0;
    if (!ax) {
      P.vx = 0;
      P.f = 1;
    }
  }
  P.vx += (ax * 96 - P.vx) * (P.g ? 0.22 : 0.13);
  if (Math.abs(P.vx) < 2) P.vx = 0;
  if (ax) P.f = ax > 0 ? 1 : -1;
  if (P.buf > 0) P.buf--;
  if (P.coy > 0) P.coy--;
  if (play && P.buf > 0 && P.coy > 0) {
    P.vy = -338;
    P.buf = P.coy = 0;
    P.g = false;
    P.jc = true;
    SFX.jump();
  }
  if (!movementKeys.jump && P.jc && P.vy < -130 && play) {
    P.vy = -130;
    P.jc = false;
  }
  P.vy = Math.min(P.vy + 900 * D, 380);
  const S = solids();
  P.x = clamp(P.x + P.vx * D, 6, WORLD_END - 20);
  for (const s of S)
    if (hitR(P, s)) {
      if (P.vx > 0) P.x = s.x - P.w;
      else if (P.vx < 0) P.x = s.x + s.w;
      P.vx = 0;
      if (s.gate != null && !gateMsg && play && s.gate === found) {
        toast("Prima colpisci il blocco col sole!");
        gateMsg = 200;
      }
    }
  const pb = P.y + P.h;
  P.y += P.vy * D;
  P.g = false;
  let land = null;
  for (const s of S)
    if (hitR(P, s)) {
      if (P.vy > 0) {
        P.y = s.y - P.h;
        P.vy = 0;
        P.g = true;
        if (s.i == null) land = s;
      } else if (P.vy < 0) {
        P.y = s.y + s.h;
        P.vy = 20;
        if (s.i != null && play) strike(s.i);
      }
    }
  const one = (x, y, w) =>
    P.vy >= 0 && P.x + P.w > x && P.x < x + w && pb <= y + 3 && P.y + P.h >= y;
  for (const [x, y, w] of PLATFORM_POSITIONS)
    if (one(x, y, w)) {
      P.y = y - P.h;
      P.vy = 0;
      P.g = true;
    }
  for (const s of SPRINGS)
    if (play && pb < s.y + 3 && one(s.x, s.y, s.w)) {
      P.y = s.y - P.h;
      P.vy = -438;
      P.jc = false;
      s.b = 8;
      SFX.bounce();
    }
  SPRINGS.forEach((s) => s.b > 0 && s.b--);
  boat.on = false;
  if (one(boat.x, -5, boat.w)) {
    P.y = -5 - P.h;
    P.vy = 0;
    P.g = true;
    boat.on = true;
  }
  {
    const bx = boat.x,
      near = P.x > bx - 6 && P.x < bx + boat.w && P.y < 0;
    if (boat.on) boat.x = Math.min(2882, bx + 0.85);
    else if (!near && P.x < 2742) boat.x = Math.max(2742, bx - 2.2);
    if (boat.on) P.x += boat.x - bx;
  }
  if (P.g) {
    P.coy = 7;
    P.jc = false;
    if (land && GROUND_SEGMENTS.some(([a, b]) => P.x > a + 8 && P.x < b - 22))
      safeX = P.x;
  }
  if (P.y > 70) {
    SFX.fall();
    for (let k = 0; k < 12; k++) burst(P.x, 10, "#9fe0dd", 110);
    P.x = safeX;
    P.y = -70;
    P.vx = P.vy = 0;
  }
  P.an += Math.abs(P.vx) * D;
  // compagni di viaggio
  fol.forEach((f, i) => {
    if (!f.on || f.gone) return;
    let tx = P.x - (f.k === "him" && state === "final" ? -21 : P.f * f.sp);
    const sea = tx > 2726 && tx < 2934;
    if (sea) {
      if (P.x > 2734 && P.x < 2930)
        tx = clamp(tx, boat.x + 2, boat.x + boat.w - 14);
      else tx = P.x < 2800 ? 2722 : 2936;
    }
    if (P.x - f.x > 260 || f.x - P.x > 260) f.x = tx;
    const d = tx - f.x;
    f.vx = Math.abs(d) < 2 ? 0 : clamp(d * 5, -125, 125);
    f.x += f.vx * D;
    if (f.vx) f.f = f.vx > 0 ? 1 : -1;
    else f.f = P.x >= f.x ? 1 : -1;
    f.an += Math.abs(f.vx) * D;
    const fl = f.x > 2738 && f.x < 2926 ? -5 : 0,
      pit = [
        [660, 700],
        [1560, 1600],
      ].some(([a, b]) => f.x > a - 8 && f.x < b - 4);
    f.vy += 900 * D;
    f.y += f.vy * D;
    if (f.y >= fl) {
      f.y = fl;
      f.vy = 0;
      if (pit && f.vx) f.vy = -210;
      else if (!P.g && P.vy < -200 && tick % (5 + i * 3) === 0) f.vy = -190;
    }
  });
  for (const s of suns)
    if (
      !s.got &&
      Math.abs(s.x + 4 - P.x - 5) < 13 &&
      s.y + 8 > P.y - 3 &&
      s.y < P.y + P.h + 3
    ) {
      s.got = true;
      sunN++;
      SFX.sun();
      for (let k = 0; k < 5; k++) burst(s.x + 4, s.y + 4, "#f0bd4c", 50, 20);
    }
  for (const s of ingr)
    if (
      !s.got &&
      Math.abs(s.x + 6 - P.x - 5) < 17 &&
      s.y + 16 > P.y - 6 &&
      s.y < P.y + P.h + 8
    ) {
      s.got = true;
      SFX.ok();
      toast(
        ingr.every((o) => o.got)
          ? "Ingredienti presi. Ora la pentola!"
          : "Preso: " + s.n,
      );
    }
  if (flame && tick % 3 === 0 && !prefersReducedMotion)
    parts.push({
      x: P.x + Math.random() * 10,
      y: P.y + 8 + Math.random() * 20,
      vx: -P.vx * 0.2,
      vy: -22,
      l: 16,
      k: ["#f0bd4c", "#ec7a45", "#c44e4e"][((tick % 9) / 3) | 0],
      g: -40,
    });
  if (pop && ++pop.t > 52) {
    const i = pop.i;
    pop = null;
    reveal(i);
  }
  if (play && found === 10 && P.x > TOWER_POSITION - 22) finale();
  if (state === "final" && fw && tick % 26 === 0)
    spawnFirework(parts, {
      cameraX: camX,
      groundY: GY,
      viewportWidth: W,
    });
}

// ---------- DIALOGHI ----------
function reveal(i) {
  const o = GAME_ELEMENTS[i],
    d = $("dlg");
  state = "dialog";
  $("toast").hidden = true;
  found = i + 1;
  hud();
  d.replaceChildren();
  const h = el("h2", "", o.title);
  h.prepend(el("small", "", i + 1 + " di 10"));
  const p = el("p");
  p.id = "txt";
  const x = el("div");
  x.id = "ext";
  d.append(copyIcon(o.icon), h, p, x);
  d.hidden = false;
  d.scrollTop = 0;
  if (o.playsMmhSound) SFX.mmh();
  if (i === 2) flame = true;
  if (i === 5) greyR = 1;
  if (i === 8) {
    table = true;
    fol.slice(0, 3).forEach((f, k) => {
      f.gone = true;
      f.x = 8 * ZONE_WIDTH + 222 + k * 17;
      f.y = 0;
      f.f = 1;
    });
  }
  const btn = (s, f, k = "btn") => {
    const b = el("button", k, s);
    b.onclick = f;
    x.append(b);
    return b;
  };
  const close = () => {
    d.hidden = true;
    clearMovementKeys();
    state = "play";
    gates[i].open = true;
    SFX.ok();
    if (i === 3) fol.slice(0, 3).forEach((f) => (f.on = true));
    if (i === 4) fol[3].on = true;
    if (i === 9) toast("Corri alla torre, è quasi mezzanotte!");
  };
  const go = () => {
    const b = btn("AVANTI", close, "btn go");
    b.focus({ preventScroll: true });
    b.scrollIntoView({ block: "nearest" });
  };
  const answer = () => {
    SFX.ok();
    for (let k = 0; k < 14; k++) burst(P.x + 5, P.y, "#c9586c", 70, 60);
    x.replaceChildren();
    typeText(p, o.response, go);
  };
  typeText(p, o.description, () => {
    if (o.quiz) {
      o.quiz.forEach((q) => btn(q, answer));
      (x.firstChild as HTMLButtonElement).focus({ preventScroll: true });
    } else if (o.stats) {
      o.stats.forEach((s, k) => {
        const r = el("div", "bar");
        r.style.setProperty("--d", k * 0.18 + "s");
        r.append(el("span", "", s), el("i"), el("b", "", "MAX"));
        x.append(r);
      });
      go();
    } else if (o.playsMmhSound) {
      btn("Riascolta «mmmh»", () => SFX.mmh());
      go();
    } else if (o.holdInstruction) {
      const b = btn("", null);
      b.id = "hold";
      b.append(el("i"), el("span", "", o.holdInstruction));
      let v = 0,
        on = false,
        t = setInterval(() => {
          if (!b.isConnected) return clearInterval(t);
          v = clamp(v + (on ? 1.6 : -0.5), 0, 100);
          (b.firstChild as HTMLElement).style.width = v + "%";
          if (on && tick % 8 === 0) burst(P.x + 5, P.y, "#c9586c", 50, 50);
          if (v >= 100) {
            clearInterval(t);
            SFX.mmh();
            answer();
          }
        }, 20);
      b.onpointerdown = (e) => {
        e.preventDefault();
        on = true;
        try {
          b.setPointerCapture(e.pointerId);
        } catch {}
      };
      b.onpointerup = b.onpointercancel = () => (on = false);
      b.onkeydown = (e) => {
        if (e.key === " " || e.key === "Enter") {
          e.preventDefault();
          on = true;
        }
      };
      b.onkeyup = b.onblur = () => (on = false);
      b.focus({ preventScroll: true });
    } else if (o.takeSnapshot) {
      btn(
        "SCATTA",
        () => {
          SFX.snap();
          draw();
          snapC = el("canvas");
          snapC.width = snapC.height = 96;
          snapC
            .getContext("2d")
            .drawImage(
              canvasElement,
              clamp(P.x - camX - 43, 0, W - 96),
              GY - 80,
              96,
              96,
              0,
              0,
              96,
              96,
            );
          if (!prefersReducedMotion)
            $("flash").animate([{ opacity: 0.85 }, { opacity: 0 }], 500);
          const f = el("div", "pola");
          f.append(snapC);
          x.replaceChildren(f);
          go();
        },
        "btn go",
      ).focus({ preventScroll: true });
    } else go();
  });
}
$("dlg").addEventListener("click", (e) => {
  const target = e.target instanceof Element ? e.target : null;
  const typingAction = getTypingAction();
  if (typingAction && !target?.closest("button")) typingAction();
});

// ---------- FINALE ----------
function finale() {
  state = "final";
  clearMovementKeys();
  $("hud").hidden = true;
  $("toast").hidden = true;
  P.vy = 0;
  let n = 3;
  const b = $("big");
  const t = () => {
    if (n) {
      b.hidden = false;
      b.textContent = String(n--);
      SFX.beep();
      setTimeout(t, 950);
    } else {
      b.hidden = true;
      fw = 1;
      spawnFirework(parts, {
        cameraX: camX,
        groundY: GY,
        viewportWidth: W,
      });
      spawnFirework(parts, {
        cameraX: camX,
        groundY: GY,
        viewportWidth: W,
      });
      const w = $("wish");
      w.children[0].textContent = FINALE.titolo;
      w.children[2].textContent = "";
      $("toPhoto").hidden = true;
      w.hidden = false;
      setTimeout(
        () =>
          typeText(w.children[1] as HTMLElement, FINALE.testo, () =>
            setTimeout(() => {
              w.children[2].textContent = FINALE.nota;
              $("toPhoto").hidden = false;
            }, 700),
          ),
        600,
      );
    }
  };
  setTimeout(t, 1100);
}

$("toPhoto").onclick = () => {
  fw = 0;
  $("wish").hidden = true;
  const e = $("end");
  e.hidden = false;
  e.scrollTop = 0;
  $("cap").textContent = FINALE.didascalia;
  const l = $("list");
  l.replaceChildren(
    ...GAME_ELEMENTS.map((o) => {
      const i = el("li"),
        s = el(
          "span",
          "",
          o.quiz
            ? "You are a little obsessed with me."
            : o.stats
              ? "La tua hotness: " + o.stats.join(", ").toLowerCase() + "."
              : o.description,
        );
      i.append(copyIcon(o.icon), s);
      return i;
    }),
  );
  const h = $("ph") as HTMLCanvasElement,
    x = h.getContext("2d")!;
  if (!FOTO) {
    if (snapC) {
      h.width = h.height = 96;
      x.drawImage(snapC, 0, 0);
    }
    return;
  }
  const im = new Image();
  im.onload = () => {
    h.width = im.width;
    h.height = im.height;
    const q = prefersReducedMotion ? [640] : [8, 12, 18, 28, 44, 72, 130, 640],
      s = el("canvas");
    let i = 0;
    const f = () => {
      const w = q[i];
      s.width = w;
      s.height = Math.round((w * im.height) / im.width);
      s.getContext("2d").drawImage(im, 0, 0, s.width, s.height);
      x.imageSmoothingEnabled = w >= 640;
      x.drawImage(s, 0, 0, h.width, h.height);
      if (w >= 640) {
        x.drawImage(im, 0, 0);
        h.style.imageRendering = "auto";
      }
      SFX.blip();
      if (++i < q.length) setTimeout(f, 420);
    };
    f();
  };
  im.src = FOTO;
};
$("again").onclick = () => {
  $("end").hidden = true;
  reset();
  start();
};

function start() {
  initAudio(() => state);
  $("title").hidden = true;
  $("hud").hidden = false;
  state = "play";
  if (document.activeElement instanceof HTMLElement)
    document.activeElement.blur();
  SFX.ok();
  if (!found)
    toast(
      isTouchDevice
        ? "Salta sotto il blocco col sole"
        : "Frecce per muoverti, spazio per saltare",
    );
}
$("title").onclick = () => {
  if (state === "title") start();
};

// ---------- DISEGNO ----------
let W = 200,
  H = 300,
  GY = 250,
  GB = 250;
function size() {
  const r = $("stage").getBoundingClientRect();
  if (!r.width || !r.height) return;
  W = 200;
  H = (W * r.height) / r.width;
  if (H < 190) {
    H = 190;
    W = Math.min(460, (H * r.width) / r.height);
  }
  W = Math.round(W);
  H = Math.round(H);
  canvasElement.width = W;
  canvasElement.height = H;
  GY = GB = Math.round(H - Math.max(38, H * 0.2));
  canvasContext.imageSmoothingEnabled = false;
}
new ResizeObserver(size).observe($("stage"));
type SkyStop = [number, string, string, string];
const SKY: SkyStop[] = [
  [0, "#4fa9b5", "#a5dccb", "#ffeab5"],
  [900, "#e08a72", "#f5b577", "#ffe3a3"],
  [1500, "#6a3f78", "#c65f80", "#f9a27c"],
  [2300, "#1b1840", "#46306e", "#a14f7e"],
  [3000, "#0e0c26", "#221c4c", "#4d3a75"],
];
function skyAt(x) {
  let i = 0;
  while (i < SKY.length - 2 && x > SKY[i + 1][0]) i++;
  const a = SKY[i],
    b = SKY[i + 1],
    t = clamp((x - a[0]) / (b[0] - a[0]), 0, 1);
  return [1, 2, 3].map((k) => mixHexColors(a[k], b[k], t));
}
function bg() {
  const [a, b, d] = skyAt(camX),
    n = clamp((camX - 1300) / 1000, 0, 1),
    bands = 14;
  for (let i = 0; i < bands; i++) {
    const t = i / (bands - 1),
      k = t < 0.5 ? mixHexColors(a, b, t * 2) : mixHexColors(b, d, t * 2 - 1),
      y = Math.round((GY * i) / bands),
      h = Math.ceil(GY / bands) + 1;
    drawRectangle(0, y, W, h, k);
    if (i) {
      canvasContext.fillStyle = k;
      for (let x = i % 2; x < W; x += 4) canvasContext.fillRect(x, y - 1, 2, 1);
    }
  }
  if (n > 0) {
    canvasContext.globalAlpha = n;
    for (let i = 0; i < 60; i++) {
      if ((tick >> 4) % 9 === i % 9) continue;
      drawRectangle(
        seededRandom(i) * W,
        seededRandom(i + 99) * GY * 0.7,
        1,
        1,
        "#fff6ea",
      );
    }
    canvasContext.globalAlpha = 1;
  }
  const sx = Math.round(W * 0.74),
    sy = Math.round(
      linearInterpolate(GY * 0.28, GY * 0.9, clamp(camX / 1500, 0, 1)),
    );
  if (camX < 1700) disc(sx, sy, 14, "#fff1b8");
  if (n > 0.2)
    disc(
      Math.round(W * 0.76),
      Math.round(GY * linearInterpolate(0.7, 0.24, n)),
      11,
      "#fff1d6",
    );
  const far = mixHexColors(b, "#2b3a5c", 0.35),
    mid = mixHexColors(d, "#1d2f45", 0.6);
  for (let x = 0; x < W; x += 2) {
    const u = x + camX * 0.12,
      h = 34 + Math.sin(u * 0.021) * 17 + Math.sin(u * 0.053) * 8;
    drawRectangle(x, GY - h - 22, 2, h + 22, far);
  }
  const s = (camX * 0.3) | 0;
  for (let i = ((s / 26) | 0) - 1; i < (s + W) / 26 + 1; i++) {
    const h = (20 + seededRandom(i + 7) * 38) | 0,
      x = i * 26 - s,
      w = (20 + seededRandom(i) * 8) | 0;
    drawRectangle(x, GY - h, w, h, mid);
    if (seededRandom(i + 3) > 0.5)
      for (let k = 0; k < w / 2; k += 2)
        drawRectangle(x + k, GY - h - k / 2 - 1, w - k * 2, 2, mid);
    else drawRectangle(x + 4, GY - h - 5, 3, 5, mid);
    for (let wy = 6; wy < h - 5; wy += 8)
      for (let wx = 4; wx < w - 4; wx += 6)
        if (seededRandom(i * 31 + wy * 7 + wx) < 0.25 + n * 0.4)
          drawRectangle(
            x + wx,
            GY - h + wy,
            2,
            3,
            n > 0.3 ? "#f0bd4c" : mixHexColors(mid, "#ffeab5", 0.45),
          );
  }
  if (n < 0.5)
    for (let i = 0; i < 5; i++) {
      const x =
          ((((i * 83 - camX * 0.2 - tick * 0.05) % (W + 80)) + W + 80) %
            (W + 80)) -
          50,
        y = GY * (0.16 + seededRandom(i + 20) * 0.3);
      [
        [8, 0, 16],
        [3, 3, 30],
        [0, 6, 40],
      ].forEach(([p, q, w]) =>
        drawRectangle(x + p, y + q, w, 3, mixHexColors(a, "#ffffff", 0.55)),
      );
    }
}
const vis = (x, w) => x < camX + W + 10 && x + w > camX - 10;
function sign(x, y, s, k = "#fff6ea", b = "#1a1220") {
  canvasContext.font = "8px Press";
  const w = s.length * 8;
  drawRectangle(x - w / 2 - 5, y - 5, w + 10, 17, b);
  canvasContext.fillStyle = k;
  canvasContext.textBaseline = "top";
  canvasContext.fillText(s, Math.round(x - w / 2), y);
}
function lace(x, y, w, k = "#120d1a") {
  for (let i = 0; i < w; i += 6) {
    drawRectangle(x + i, y, 6, 2, k);
    drawRectangle(x + i + 1, y + 2, 4, 1, k);
    drawRectangle(x + i + 2, y + 3, 2, 1, k);
  }
}
function bulbs(x, w, y) {
  for (let i = 0; i <= w; i += 2) {
    const q = Math.sin((i / w) * Math.PI) * 12;
    drawRectangle(x + i, y + q, 2, 1, "#1a1220");
    if (i % 16 === 8)
      drawRectangle(
        x + i,
        y + q + 1,
        3,
        3,
        ((tick >> 4) + i) & 16 ? "#ffe7a0" : "#f0bd4c",
      );
  }
}
function tree(x, h = 34) {
  drawRectangle(x - 2, -h * 0.5, 4, h * 0.5, "#5b3a33");
  disc(x, (-h * 0.62) | 0, (h * 0.34) | 0, "#2c6b62");
  disc(x - 3, (-h * 0.7) | 0, (h * 0.2) | 0, "#46907b");
}
const PROP = [
  (z) => {
    tree(z + 20, 44);
    tree(z + 155, 34);
    tree(z + 262, 50);
    for (let i = 0; i < 18; i++) {
      const x = z + 8 + i * 16 + seededRandom(i) * 8;
      drawRectangle(x, -6, 1, 6, "#46907b");
      drawRectangle(x - 1, -8, 3, 3, ["#c9586c", "#fff6ea", "#f0bd4c"][i % 3]);
    }
  },
  (z) => {
    drawRectangle(z + 118, -104, 138, 104, "#7a4a63");
    for (let i = 0; i < 11; i++)
      drawRectangle(z + 122 + i * 12, -104, 4, 104, "#8b5871");
    drawRectangle(z + 114, -108, 146, 5, "#1a1220");
    drawRectangle(z + 130, -88, 34, 38, "#1a1220");
    drawRectangle(z + 133, -85, 28, 32, "#ffd98f");
    drawRectangle(z + 146, -85, 2, 32, "#1a1220");
    drawRectangle(z + 133, -70, 28, 2, "#1a1220");
    drawRectangle(z + 128, -90, 8, 44, "#c9586c");
    drawRectangle(z + 158, -90, 8, 44, "#c9586c");
    drawRectangle(z + 118, -7, 138, 7, "#4e3129");
    drawRectangle(z + 236, -20, 14, 20, "#4e3129");
    drawRectangle(z + 236, -20, 14, 2, "#6d4535");
    drawRectangle(z + 242, -32, 2, 12, "#1a1220");
    drawRectangle(z + 237, -40, 12, 9, "#f0bd4c");
    const b = SPRINGS[0],
      q = b.b ? 3 : 0;
    drawRectangle(b.x - 3, -36, 5, 36, "#4e3129");
    drawRectangle(b.x + b.w - 2, -22, 5, 22, "#4e3129");
    drawRectangle(b.x, -9 + q / 2, b.w, 6, "#6d4535");
    drawRectangle(b.x + 2, -15 + q, b.w - 4, 7, "#fff6ea");
    drawRectangle(b.x + 4, -19 + q, 16, 6, "#fff6ea");
    drawRectangle(b.x + 4, -14 + q, 16, 1, "#d5c7bb");
    drawRectangle(b.x + 24, -16 + q, b.w - 26, 9, "#357783");
    drawRectangle(b.x + 24, -16 + q, 5, 9, "#7fd6cf");
  },
  (z) => {
    drawRectangle(z + 128, -122, 146, 122, "#5a1f33");
    for (let i = 0; i < 12; i++)
      drawRectangle(z + 128 + i * 12, -122, 5, 122, "#74283f");
    drawRectangle(z + 122, -126, 158, 6, "#f0bd4c");
    lace(z + 124, -120, 150);
    for (const x of [z + 140, z + 252]) {
      drawRectangle(x - 2, -26, 6, 26, "#1a1220");
      drawRectangle(x - 7, -31, 16, 6, "#4a4450");
      const q = (tick >> 3) & 1;
      drawRectangle(x - 5, -40, 12, 9, "#c44e4e");
      drawRectangle(x - 3 + q, -46, 8, 13, "#ec7a45");
      drawRectangle(x - 1, -41 + q, 5, 9, "#f0bd4c");
    }
  },
  (z) => {
    drawRectangle(z + 206, -2, 66, 2, "#4e3129");
    bulbs(z + 110, 166, -112);
    drawRectangle(z + 108, -114, 3, 114, "#4e3129");
    drawRectangle(z + 276, -114, 3, 114, "#4e3129");
    drawRectangle(z + 214, -60, 50, 20, "#1a1220");
    canvasContext.font = "8px Press";
    canvasContext.fillStyle = "#f0bd4c";
    canvasContext.textBaseline = "top";
    canvasContext.fillText("AMICI", z + 219, -54);
    drawRectangle(z + 214, -40, 2, 16, "#1a1220");
    drawRectangle(z + 262, -40, 2, 16, "#1a1220");
  },
  (z) => {
    drawRectangle(z + 125, -119, 94, 119, "#8a7f80");
    for (let j = 0; j < 17; j++)
      for (let i = 0; i < 6; i++) {
        const o = (j % 2) * 8;
        drawRectangle(
          z + 125 + i * 16 - o + 8,
          -j * 7 - 7,
          15,
          6,
          ["#a34a3c", "#b5563f", "#8d3f3a"][(i * 7 + j * 3) % 3],
        );
      }
    drawRectangle(z + 218, -119, 62, 119, "#cfc3b5");
    for (let j = 0; j < 24; j++)
      drawRectangle(z + 218, -j * 5 - 2, 62, 1, "#9d9287");
    [
      [230, -88, 20, 2],
      [250, -86, 2, 14],
      [228, -74, 24, 2],
      [228, -86, 2, 14],
      [212 + 44, -70, 14, 2],
    ].forEach((r) => drawRectangle(z + r[0], r[1], r[2], r[3], "#2a2028"));
  },
  (z) => {
    [
      [118, -46],
      [232, -50],
      [258, -38],
    ].forEach(([x, y], i) => {
      drawRectangle(z + x + 3, y, 2, -y, "#4e3129");
      drawRectangle(z + x + 19, y, 2, -y, "#4e3129");
      drawRectangle(z + x - 2, y - 14, 28, 30, "#fff6ea");
      const k = [
        ["#c9586c", "#f0bd4c", "#357783"],
        ["#46907b", "#ec7a45", "#3c4a7a"],
        ["#f0bd4c", "#c44e4e", "#7fd6cf"],
      ][i];
      drawRectangle(z + x + 1, y - 11, 13, 14, k[0]);
      drawRectangle(z + x + 11, y - 4, 12, 16, k[1]);
      disc(z + x + 9, y + 6, 5, k[2]);
    });
    for (let i = 0; i < 14; i++)
      drawRectangle(
        z + 110 + i * 13,
        -3 - (i % 3),
        7,
        3 + (i % 3),
        ["#c9586c", "#f0bd4c", "#7fd6cf", "#ec7a45"][i % 4],
      );
  },
  (z) => {
    const b = SPRINGS[1],
      q = b.b ? 3 : 0;
    drawRectangle(b.x - 7, -26, b.w + 14, 26, "#7d3f63");
    drawRectangle(b.x - 7, -34, b.w + 14, 14, "#a64d79");
    drawRectangle(b.x, -16 + q, b.w, 9, "#c56a95");
    drawRectangle(b.x + b.w / 2 - 1, -16 + q, 2, 9, "#7d3f63");
    drawRectangle(b.x - 9, -22, 9, 22, "#a64d79");
    drawRectangle(b.x + b.w, -22, 9, 22, "#a64d79");
    bulbs(z + 130, 140, -108);
    for (let i = 0; i < 5; i++) {
      const y = -((tick * 0.25 + i * 22) % 96) - 10;
      canvasContext.globalAlpha = clamp((96 + y) / 40, 0, 1);
      drawRectangle(z + 220 + i * 11, y, 2, 2, "#c9586c");
      drawRectangle(z + 223 + i * 11, y, 2, 2, "#c9586c");
      drawRectangle(z + 221 + i * 11, y + 2, 3, 2, "#c9586c");
      canvasContext.globalAlpha = 1;
    }
  },
  (z) => {
    drawRectangle(z + 122, -126, 154, 126, "#2a2348");
    drawRectangle(z + 130, -112, 138, 22, "#fff6ea");
    drawRectangle(z + 128, -114, 142, 2, "#f0bd4c");
    drawRectangle(z + 128, -90, 142, 2, "#f0bd4c");
    for (let i = 0; i < 18; i++)
      drawRectangle(
        z + 130 + i * 8,
        -118,
        3,
        3,
        (i + (tick >> 4)) % 3 ? "#f0bd4c" : "#fff6ea",
      );
    canvasContext.font = "8px Press";
    canvasContext.fillStyle = "#8f3340";
    canvasContext.textBaseline = "top";
    canvasContext.fillText("CINEMA CLACLOU", z + 143, -105);
    drawRectangle(z + 206, -42, 26, 42, "#1a1220");
    drawRectangle(z + 208, -40, 10, 40, "#8f3340");
    drawRectangle(z + 220, -40, 10, 40, "#8f3340");
    [
      [136, "#357783", "#f0bd4c"],
      [242, "#c9586c", "#fff6ea"],
    ].forEach(([x, a, b]: [number, string, string]) => {
      drawRectangle(z + x - 2, -70, 26, 36, "#f0bd4c");
      drawRectangle(z + x, -68, 22, 32, a);
      disc(z + x + 11, -54, 6, b);
    });
  },
  (z) => {
    bulbs(z + 20, 160, -112);
    bulbs(z + 180, 110, -112);
    drawRectangle(z + 186, -90, 92, 3, "#4e3129");
    [
      [190, "#c9586c"],
      [202, "#357783"],
      [238, "#f0bd4c"],
      [252, "#46907b"],
      [264, "#c9586c"],
    ].forEach(([x, k]) => drawRectangle(z + x, -99, 7, 9, k));
  },
  (z) => {
    for (let i = 0; i < 8; i++) {
      const h = 60 - Math.abs(i - 3) * 11;
      for (let k = 0; k < h; k += 2)
        drawRectangle(
          z + 330 + i * 30 - k * 0.55,
          -h + k,
          k * 1.1,
          2,
          k < 14 ? "#dfe6f2" : "#3a3563",
        );
    }
    const t = TOWER_POSITION;
    drawRectangle(t - 30, -150, 72, 150, "#4b3a63");
    for (let j = 0; j < 18; j++)
      drawRectangle(t - 30 + (j % 2) * 8, -j * 8 - 4, 14, 1, "#5f4b7a");
    drawRectangle(t - 35, -156, 82, 8, "#f0bd4c");
    for (let k = 0; k < 30; k++)
      drawRectangle(t + 6 - k * 1.3, -186 + k, k * 2.6, 1, "#1f4f58");
    disc(t + 6, -118, 22, "#1a1220");
    disc(t + 6, -118, 19, "#fff6ea");
    for (let k = 0; k < 12; k++)
      drawRectangle(
        t + 5 + Math.sin(k * 0.5236) * 16,
        -119 - Math.cos(k * 0.5236) * 16,
        2,
        2,
        "#8f3340",
      );
    const m = state === "final" && fw ? 0 : -Math.max(1, 10 - found) * 0.105;
    for (let k = 0; k < 14; k++)
      drawRectangle(
        t + 5 + Math.sin(m) * k,
        -119 - Math.cos(m) * k,
        2,
        2,
        "#1a1220",
      );
    for (let k = 0; k < 9; k++)
      drawRectangle(
        t + 5 + Math.sin(m / 12) * k,
        -119 - Math.cos(m / 12) * k,
        2,
        2,
        "#c9586c",
      );
    drawRectangle(t - 8, -42, 28, 42, "#1a1220");
    drawRectangle(t - 5, -39, 22, 39, "#f0bd4c");
    drawRectangle(t + 5, -39, 2, 39, "#1a1220");
  },
];
function spr(s, x, y, f, sc = 1) {
  const w = s.width * sc,
    h = s.height * sc;
  canvasContext.save();
  canvasContext.translate(Math.round(x), Math.round(y));
  if (f < 0) canvasContext.scale(-1, 1);
  canvasContext.drawImage(s, -w / 2, -h, w, h);
  canvasContext.restore();
}
const frame = (o, s, mv, air) =>
  air ? s.jump : mv ? [s.a, s.idle, s.b, s.idle][((o.an / 7) | 0) % 4] : s.idle;
function draw() {
  // in verticale la scena sale, così il dialogo non copre mai Clarissa
  let gt = GB;
  if (W <= H) {
    const p = !$("dlg").hidden
      ? $("dlg")
      : !$("wish").hidden
        ? $("wish")
        : null;
    if (p) {
      const r = $("stage").getBoundingClientRect();
      gt = Math.max(
        96,
        Math.min(
          GB,
          ((p.getBoundingClientRect().top - r.top) * H) / r.height - 6,
        ),
      );
    }
  }
  GY =
    Math.abs(gt - GY) < 1
      ? Math.round(gt)
      : Math.round(GY + (gt - GY) * 0.15 + Math.sign(gt - GY) * 0.5);
  camX =
    state === "title"
      ? 0
      : clamp(Math.round(P.x + 5 - W * 0.42), 0, Math.max(0, WORLD_END - W));
  if (state === "final")
    camX = clamp(
      Math.round(TOWER_POSITION + 18 - W * (W > H ? 0.74 : 0.5)),
      0,
      WORLD_END,
    );
  drawBackground({
    cameraX: camX,
    groundY: GY,
    viewportWidth: W,
    tick,
  });
  canvasContext.save();
  canvasContext.translate(-camX, GY);
  PROP.forEach((f, i) => {
    if (vis(i * ZONE_WIDTH - 20, i === 9 ? 700 : ZONE_WIDTH + 40))
      f(i * ZONE_WIDTH);
  });
  // mare
  if (vis(2740, 190)) {
    drawRectangle(2740, 4, 190, 200, "#23627a");
    for (let i = 0; i < 24; i++)
      drawRectangle(2740 + i * 8, 4 + ((i + (tick >> 4)) % 2), 8, 2, "#7fd6cf");
    for (let i = 0; i < 14; i++)
      drawRectangle(
        2745 + seededRandom(i) * 175,
        14 + seededRandom(i + 5) * 50,
        10,
        1,
        "#3b86a0",
      );
  }
  // terreno: velluto a fiori con bordo di pizzo, come il top nella foto
  for (const [a, b] of GROUND_SEGMENTS) {
    const x0 = Math.max(a, camX - 20),
      x1 = Math.min(b, camX + W + 20);
    if (x1 <= x0) continue;
    drawRectangle(x0, 0, x1 - x0, 220, "#1f4f58");
    for (let i = Math.floor(x0 / 22); i < x1 / 22; i++)
      for (let j = 0; j < 6; j++) {
        const x = i * 22 + (j % 2) * 11,
          y = 17 + j * 16;
        if (x < a + 3 || x > b - 12) continue;
        drawRectangle(x + 2, y, 3, 7, "#173c49");
        drawRectangle(x, y + 2, 7, 3, "#173c49");
        drawRectangle(x + 3, y + 3, 1, 1, "#357783");
        drawRectangle(x + 6, y + 6, 3, 2, "#28606a");
      }
    drawRectangle(x0, 0, x1 - x0, 3, "#7fd6a8");
    drawRectangle(x0, 3, x1 - x0, 2, "#46907b");
    const l0 = Math.ceil(x0 / 6) * 6;
    lace(l0, 5, Math.max(0, Math.floor((x1 - l0) / 6) * 6));
    if (a >= x0) drawRectangle(a, 0, 2, 220, "#120d1a");
    if (b <= x1) drawRectangle(b - 2, 0, 2, 220, "#120d1a");
  }
  for (const [x, y, w] of PLATFORM_POSITIONS)
    if (vis(x, w)) {
      drawRectangle(x, y, w, 7, "#1a1220");
      drawRectangle(x + 1, y + 1, w - 2, 4, "#c98b5e");
      drawRectangle(x + 1, y + 1, w - 2, 1, "#f0c08c");
      lace(x + 1, y + 7, w - 2);
    }
  if (!found && state !== "title" && vis(20, 120))
    sign(52, -58, isTouchDevice ? "VAI >" : "<- ->");
  suns.forEach((s, i) => {
    if (!s.got && vis(s.x, 9))
      canvasContext.drawImage(
        IC.sun,
        s.x,
        Math.round(s.y + Math.sin(tick * 0.07 + i) * 2),
      );
  });
  ingr.forEach((s, i) => {
    if (!s.got && vis(s.x, 13))
      canvasContext.drawImage(
        IC[s.k],
        s.x,
        Math.round(s.y + Math.sin(tick * 0.07 + i) * 2),
      );
  });
  blocks.forEach((b, i) => {
    if (!vis(b.x, 20)) return;
    const y = b.y - Math.round(Math.sin((b.b / 10) * 3.14) * 5);
    if (b.hit) {
      drawRectangle(b.x, y, 20, 20, "#1a1220");
      drawRectangle(b.x + 2, y + 2, 16, 16, "#4e3a55");
      drawRectangle(b.x + 7, y + 7, 6, 4, "#6d5474");
      return;
    }
    const g = (tick >> 4) & 1;
    drawRectangle(b.x, y, 20, 20, "#1a1220");
    drawRectangle(b.x + 1, y + 1, 18, 18, g ? "#f0bd4c" : "#ffdc85");
    drawRectangle(b.x + 3, y + 3, 14, 14, "#8f3340");
    canvasContext.drawImage(IC.sun, b.x + 5, y + 5);
    if (i === found) {
      const a = Math.sin(tick * 0.1) * 2;
      drawRectangle(b.x + 6, b.y - 15 + a, 8, 3, "#fff6ea");
      drawRectangle(b.x + 8, b.y - 12 + a, 4, 2, "#fff6ea");
    }
  });
  if (pop) {
    const s = IC[GAME_ELEMENTS[pop.i].icon],
      b = blocks[pop.i],
      y = b.y - Math.min(26, pop.t * 1.3);
    canvasContext.drawImage(s, b.x + 3, Math.round(y - s.height + 6));
  }
  fol.forEach((f) => {
    const x = f.x + 5;
    if (f.gone || !vis(x - 10, 30)) return;
    const s = SPR[f.k];
    spr(frame(f, s, f.on && f.vx, f.y < -6), x, f.y, f.f);
  });
  if (table && vis(8 * ZONE_WIDTH + 200, 100)) {
    const z = 8 * ZONE_WIDTH + 214;
    fol
      .slice(0, 3)
      .forEach((f, i) =>
        spr(
          SPR[f.k].idle,
          z + 10 + i * 23,
          -5 + (Math.sin(tick * 0.09 + i * 2) > 0.6 ? -1 : 0),
          i === 2 ? -1 : 1,
        ),
      );
    drawRectangle(z - 5, -15, 72, 4, "#fff6ea");
    lace(z - 5, -11, 72, "#fff6ea");
    drawRectangle(z, -11, 3, 11, "#4e3129");
    drawRectangle(z + 59, -11, 3, 11, "#4e3129");
    canvasContext.drawImage(IC.octo, z + 2, -24);
    canvasContext.drawImage(IC.pot, z + 24, -26);
    canvasContext.drawImage(IC.clam, z + 46, -23);
  }
  if (vis(boat.x, 46)) {
    const x = boat.x,
      q = Math.round(Math.sin(tick * 0.05));
    drawRectangle(x, -5, 46, 3, "#f0c08c");
    drawRectangle(x + 2, -2, 42, 4 + q, "#8f3340");
    drawRectangle(x + 5, 2 + q, 36, 3, "#5a1f33");
    drawRectangle(x + 22, -42, 2, 37, "#4e3129");
    for (let k = 0; k < 24; k += 2)
      drawRectangle(x + 25, -40 + k, k * 0.7, 2, "#fff6ea");
  }
  if (state !== "title") {
    const s = SPR.her;
    spr(frame(P, s, Math.abs(P.vx) > 8, !P.g), P.x + 5, P.y + P.h, P.f);
  }
  gates.forEach((g, i) => {
    if (g.o >= 1 || !vis(g.x, 14)) return;
    const h = Math.round(112 * (1 - g.o));
    drawRectangle(g.x - 6, -116, 20, 4, "#f0bd4c");
    for (let y = 0; y < h; y += 6)
      for (let x = 0; x < 12; x += 4) {
        drawRectangle(g.x - 2 + x, -112 + y, 3, 5, "#120d1a");
        if ((x / 4 + y / 6) % 2 === 0)
          drawRectangle(g.x - 1 + x, -111 + y, 1, 2, "#7a6a86");
      }
    drawRectangle(g.x - 3, -112 + h, 14, 2, "#120d1a");
  });
  parts.forEach((p) => {
    canvasContext.globalAlpha = clamp(p.l / 18, 0, 1);
    drawRectangle(p.x, p.y, 2, 2, p.k);
  });
  canvasContext.globalAlpha = 1;
  // zona grigia: i colori arrivano col pennello
  if (greyR < 9000 && vis(1490, 300)) {
    canvasContext.globalCompositeOperation = "saturation";
    canvasContext.fillStyle = "#808080";
    canvasContext.beginPath();
    canvasContext.rect(1485, -GY, 500, H);
    if (greyR)
      (canvasContext.moveTo(BLOCK_POSITIONS[5] + 10 + greyR, -60),
        canvasContext.arc(BLOCK_POSITIONS[5] + 10, -60, greyR, 0, 7, true));
    canvasContext.fill("evenodd");
    canvasContext.globalCompositeOperation = "source-over";
  }
  canvasContext.restore();
  if (state === "title") {
    const s = Math.max(2, Math.min(4, Math.round((H * 0.36) / 29)));
    spr(
      tick % 200 > 188 ? SPR.her.a : SPR.her.idle,
      W / 2,
      GY + 2 + ((tick >> 5) & 1 ? -1 : 0),
      1,
      s,
    );
  }
}
let last = 0,
  acc = 0;
function loop(t) {
  acc += Math.min(0.1, (t - last) / 1000 || 0);
  last = t;
  while (acc >= 1 / 60) {
    update();
    acc -= 1 / 60;
  }
  draw();
  requestAnimationFrame(loop);
}
// Per provare un punto preciso: index.html#zona7
zone0 = clamp((+(location.hash.match(/^#zona(\d+)$/) || [])[1] || 1) - 1, 0, 9);
reset(zone0);
size();
requestAnimationFrame(loop);
