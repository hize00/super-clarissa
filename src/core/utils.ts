import { IC } from "../rendering/pixel-art.js";

export function $(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Elemento DOM mancante: #${id}`);
  return element;
}
export const canvasElement = $("cv") as HTMLCanvasElement;

export const canvasContext = canvasElement.getContext("2d")!;

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text != null) element.textContent = text;
  return element;
}

export const clamp = (value, minimum, maximum) =>
    Math.max(minimum, Math.min(maximum, value)),
  linearInterpolate = (start, end, amount) => start + (end - start) * amount,
  seededRandom = (seed) => {
    const scaledSeed = Math.sin(seed * 127.1) * 43758.5;
    return scaledSeed - Math.floor(scaledSeed);
  };

export const prefersReducedMotion = matchMedia(
  "(prefers-reduced-motion:reduce)",
).matches;

export const hexToRgb = (hexColor) =>
    [1, 3, 5].map((offset) => parseInt(hexColor.slice(offset, offset + 2), 16)),
  mixHexColors = (firstHex, secondHex, amount) => {
    const firstRgb = hexToRgb(firstHex);
    const secondRgb = hexToRgb(secondHex);
    return (
      "#" +
      firstRgb
        .map((value, channel) =>
          Math.round(linearInterpolate(value, secondRgb[channel], amount))
            .toString(16)
            .padStart(2, "0"),
        )
        .join("")
    );
  };

export const drawRectangle = (x, y, width, height, color) => {
  canvasContext.fillStyle = color;
  canvasContext.fillRect(Math.round(x), Math.round(y), width, height);
};

export const copyIcon = (iconName) => {
  const iconCanvas = el("canvas", "ic"),
    iconImage = IC[iconName];
  iconCanvas.width = iconImage.width;
  iconCanvas.height = iconImage.height;
  iconCanvas.getContext("2d").drawImage(iconImage, 0, 0);
  return iconCanvas;
};
