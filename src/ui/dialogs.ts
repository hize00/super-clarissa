import { SFX } from "../core/audio.js";
import { prefersReducedMotion } from "../core/utils.js";

let typingAction: (() => void) | null = null;

export function getTypingAction() {
  return typingAction;
}

export function typeText(node: HTMLElement, text: string, done?: () => void) {
  let characterIndex = 0;
  node.textContent = "";
  const interval = setInterval(
    () => {
      characterIndex++;
      node.textContent = text.slice(0, characterIndex);
      if (characterIndex % 3 === 0) SFX.blip();
      if (characterIndex >= text.length) finish();
    },
    prefersReducedMotion ? 1 : 22,
  );

  const finish = () => {
    clearInterval(interval);
    node.textContent = text;
    typingAction = null;
    done?.();
  };
  typingAction = finish;
}
