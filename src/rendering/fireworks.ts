import { SFX } from "../core/audio.js";
import { prefersReducedMotion } from "../core/utils.js";
import type { Particle } from "../core/physics.js";

export type FireworkPosition = {
  cameraX: number;
  groundY: number;
  viewportWidth: number;
};

export function spawnFirework(
  particles: Particle[],
  position: FireworkPosition,
) {
  const x =
      position.cameraX + 20 + Math.random() * (position.viewportWidth - 40),
    y = -position.groundY + 20 + Math.random() * position.groundY * 0.45,
    color = ["#f0bd4c", "#c9586c", "#7fd6cf", "#fff6ea", "#ec7a45"][
      (Math.random() * 5) | 0
    ],
    particleCount = prefersReducedMotion ? 14 : 42;

  SFX.boom();
  for (let index = 0; index < particleCount; index++) {
    const angle = (index / particleCount) * 6.28,
      speed = 50 + (index % 3) * 22;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      l: 46 + (index % 3) * 8,
      k: color,
      g: 36,
    });
  }
}
