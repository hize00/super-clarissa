import {
  clamp,
  linearInterpolate,
  mixHexColors,
  seededRandom,
  drawRectangle,
  canvasContext,
} from "../core/utils.js";

type SkyStop = [number, string, string, string];

const SKY: SkyStop[] = [
  [0, "#4fa9b5", "#a5dccb", "#ffeab5"],
  [900, "#e08a72", "#f5b577", "#ffe3a3"],
  [1500, "#6a3f78", "#c65f80", "#f9a27c"],
  [2300, "#1b1840", "#46306e", "#a14f7e"],
  [3000, "#0e0c26", "#221c4c", "#4d3a75"],
];

export type BackgroundOptions = {
  cameraX: number;
  groundY: number;
  viewportWidth: number;
  tick: number;
};

function skyAt(cameraX: number) {
  let index = 0;
  while (index < SKY.length - 2 && cameraX > SKY[index + 1][0]) index++;
  const from = SKY[index],
    to = SKY[index + 1],
    amount = clamp((cameraX - from[0]) / (to[0] - from[0]), 0, 1);
  return [1, 2, 3].map((channel) =>
    mixHexColors(from[channel], to[channel], amount),
  );
}

export function drawDisc(x: number, y: number, radius: number, color: string) {
  for (let row = -radius; row <= radius; row++) {
    const width = Math.round(Math.sqrt(radius * radius - row * row));
    drawRectangle(x - width, y + row, width * 2, 1, color);
  }
}

export function drawLace(
  x: number,
  y: number,
  width: number,
  color = "#120d1a",
) {
  for (let offset = 0; offset < width; offset += 6) {
    drawRectangle(x + offset, y, 6, 2, color);
    drawRectangle(x + offset + 1, y + 2, 4, 1, color);
    drawRectangle(x + offset + 2, y + 3, 2, 1, color);
  }
}

export function drawBulbs(x: number, width: number, y: number, tick: number) {
  for (let offset = 0; offset <= width; offset += 2) {
    const sag = Math.sin((offset / width) * Math.PI) * 12;
    drawRectangle(x + offset, y + sag, 2, 1, "#1a1220");
    if (offset % 16 === 8)
      drawRectangle(
        x + offset,
        y + sag + 1,
        3,
        3,
        ((tick >> 4) + offset) & 16 ? "#ffe7a0" : "#f0bd4c",
      );
  }
}

export function drawTree(x: number, height = 34) {
  drawRectangle(x - 2, -height * 0.5, 4, height * 0.5, "#5b3a33");
  drawDisc(x, (-height * 0.62) | 0, (height * 0.34) | 0, "#2c6b62");
  drawDisc(x - 3, (-height * 0.7) | 0, (height * 0.2) | 0, "#46907b");
}

export function drawBackground(options: BackgroundOptions) {
  const { cameraX, groundY, viewportWidth, tick } = options;
  const [first, second, third] = skyAt(cameraX),
    nightAmount = clamp((cameraX - 1300) / 1000, 0, 1),
    bandCount = 14;

  for (let index = 0; index < bandCount; index++) {
    const bandAmount = index / (bandCount - 1),
      color =
        bandAmount < 0.5
          ? mixHexColors(first, second, bandAmount * 2)
          : mixHexColors(second, third, bandAmount * 2 - 1),
      y = Math.round((groundY * index) / bandCount),
      height = Math.ceil(groundY / bandCount) + 1;
    drawRectangle(0, y, viewportWidth, height, color);
    if (index) {
      canvasContext.fillStyle = color;
      for (let x = index % 2; x < viewportWidth; x += 4)
        canvasContext.fillRect(x, y - 1, 2, 1);
    }
  }

  if (nightAmount > 0) {
    canvasContext.globalAlpha = nightAmount;
    for (let index = 0; index < 60; index++) {
      if ((tick >> 4) % 9 === index % 9) continue;
      drawRectangle(
        seededRandom(index) * viewportWidth,
        seededRandom(index + 99) * groundY * 0.7,
        1,
        1,
        "#fff6ea",
      );
    }
    canvasContext.globalAlpha = 1;
  }

  const sunX = Math.round(viewportWidth * 0.74),
    sunY = Math.round(
      linearInterpolate(
        groundY * 0.28,
        groundY * 0.9,
        clamp(cameraX / 1500, 0, 1),
      ),
    );
  if (cameraX < 1700) drawDisc(sunX, sunY, 14, "#fff1b8");
  if (nightAmount > 0.2)
    drawDisc(
      Math.round(viewportWidth * 0.76),
      Math.round(groundY * linearInterpolate(0.7, 0.24, nightAmount)),
      11,
      "#fff1d6",
    );

  const far = mixHexColors(second, "#2b3a5c", 0.35),
    mid = mixHexColors(third, "#1d2f45", 0.6);
  for (let x = 0; x < viewportWidth; x += 2) {
    const worldX = x + cameraX * 0.12,
      height =
        34 + Math.sin(worldX * 0.021) * 17 + Math.sin(worldX * 0.053) * 8;
    drawRectangle(x, groundY - height - 22, 2, height + 22, far);
  }

  const skylineOffset = (cameraX * 0.3) | 0;
  for (
    let index = ((skylineOffset / 26) | 0) - 1;
    index < (skylineOffset + viewportWidth) / 26 + 1;
    index++
  ) {
    const height = (20 + seededRandom(index + 7) * 38) | 0,
      x = index * 26 - skylineOffset,
      width = (20 + seededRandom(index) * 8) | 0;
    drawRectangle(x, groundY - height, width, height, mid);
    if (seededRandom(index + 3) > 0.5)
      for (let offset = 0; offset < width / 2; offset += 2)
        drawRectangle(
          x + offset,
          groundY - height - offset / 2 - 1,
          width - offset * 2,
          2,
          mid,
        );
    else drawRectangle(x + 4, groundY - height - 5, 3, 5, mid);

    for (let windowY = 6; windowY < height - 5; windowY += 8)
      for (let windowX = 4; windowX < width - 4; windowX += 6)
        if (
          seededRandom(index * 31 + windowY * 7 + windowX) <
          0.25 + nightAmount * 0.4
        )
          drawRectangle(
            x + windowX,
            groundY - height + windowY,
            2,
            3,
            nightAmount > 0.3 ? "#f0bd4c" : mixHexColors(mid, "#ffeab5", 0.45),
          );
  }

  if (nightAmount < 0.5)
    for (let index = 0; index < 5; index++) {
      const x =
          ((((index * 83 - cameraX * 0.2 - tick * 0.05) %
            (viewportWidth + 80)) +
            viewportWidth +
            80) %
            (viewportWidth + 80)) -
          50,
        y = groundY * (0.16 + seededRandom(index + 20) * 0.3);
      [
        [8, 0, 16],
        [3, 3, 30],
        [0, 6, 40],
      ].forEach(([offsetX, offsetY, width]) =>
        drawRectangle(
          x + offsetX,
          y + offsetY,
          width,
          3,
          mixHexColors(first, "#ffffff", 0.55),
        ),
      );
    }
}
