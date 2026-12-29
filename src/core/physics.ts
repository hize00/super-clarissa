export type Rectangle = {
  x: number;
  y: number;
  w: number;
  h: number;
};

export type Solid = Rectangle & {
  i?: number;
  gate?: number;
};

export type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  l: number;
  k: string;
  g: number;
};

export function rectanglesOverlap(
  first: Rectangle,
  second: Rectangle,
): boolean {
  return (
    first.x < second.x + second.w &&
    first.x + first.w > second.x &&
    first.y < second.y + second.h &&
    first.y + first.h > second.y
  );
}

export function createSolids(
  groundSegments: number[][],
  blocks: Array<Rectangle & { i?: number }>,
  gates: Array<{ x: number; open: boolean }>,
): Solid[] {
  const solids: Solid[] = groundSegments.map(([left, right]) => ({
    x: left,
    y: 0,
    w: right - left,
    h: 300,
  }));

  blocks.forEach((block, index) =>
    solids.push({
      x: block.x,
      y: block.y,
      w: block.w,
      h: block.h,
      i: index,
    }),
  );
  gates.forEach((gate, index) => {
    if (!gate.open) {
      solids.push({ x: gate.x, y: -600, w: 8, h: 600, gate: index });
    }
  });
  return solids;
}

export function spawnParticleBurst(
  particles: Particle[],
  x: number,
  y: number,
  color: string,
  speed = 90,
  lifetime = 40,
) {
  const angle = Math.random() * 6.28;
  const magnitude = speed * (0.3 + Math.random() * 0.7);
  particles.push({
    x,
    y,
    vx: Math.cos(angle) * magnitude,
    vy: Math.sin(angle) * magnitude - 20,
    l: lifetime,
    k: color,
    g: 140,
  });
}

export function updateParticles(
  particles: Particle[],
  deltaSeconds: number,
): Particle[] {
  return particles.filter((particle) => {
    particle.x += particle.vx * deltaSeconds;
    particle.y += particle.vy * deltaSeconds;
    particle.vy += particle.g * deltaSeconds;
    return --particle.l > 0;
  });
}
