import { $ } from "../core/utils.js";

export type GameStateName = "title" | "play" | "dialog" | "pop" | "final";

export const movementKeys = { left: 0, right: 0, jump: 0 };

export const isTouchDevice =
  matchMedia("(pointer:coarse)").matches || "ontouchstart" in window;

if (isTouchDevice) document.body.classList.add("touch");

export function clearMovementKeys() {
  movementKeys.left = movementKeys.right = movementKeys.jump = 0;
  ["kl", "kr", "jump"].forEach((id) => $(id).classList.remove("on"));
}

export type InputCallbacks = {
  getState: () => string;
  startGame: () => void;
  getTypingAction: () => (() => void) | null;
  pressJump: () => void;
};

export function setupInput(callbacks: InputCallbacks) {
  addEventListener("keydown", (event) => {
    const key = event.key;
    const state = callbacks.getState();

    if (state === "title") {
      if (key === "Enter" || key === " ") {
        event.preventDefault();
        callbacks.startGame();
      }
      return;
    }
    if (state === "dialog") {
      if (event.repeat) {
        event.preventDefault();
        return;
      }
      const typingAction = callbacks.getTypingAction();
      if (typingAction && /^(Enter| |ArrowUp)$/.test(key)) {
        event.preventDefault();
        typingAction();
        return;
      }
      if (key === "ArrowDown" || key === "ArrowUp") {
        const buttons = [...$("dlg").querySelectorAll("button")].filter(
          (button): button is HTMLButtonElement =>
            button instanceof HTMLButtonElement,
        );
        const currentIndex = buttons.indexOf(
          document.activeElement as HTMLButtonElement,
        );
        if (buttons.length) {
          const direction = key === "ArrowDown" ? 1 : -1;
          buttons[
            (currentIndex + direction + buttons.length) % buttons.length
          ].focus();
          event.preventDefault();
        }
      }
      return;
    }
    if (state !== "play") return;
    if (key === "ArrowLeft" || key === "a") movementKeys.left = 1;
    else if (key === "ArrowRight" || key === "d") movementKeys.right = 1;
    else if (key === " " || key === "ArrowUp" || key === "w") {
      if (!event.repeat) callbacks.pressJump();
    } else return;
    event.preventDefault();
  });

  addEventListener("keyup", (event) => {
    const key = event.key;
    if (key === "ArrowLeft" || key === "a") movementKeys.left = 0;
    if (key === "ArrowRight" || key === "d") movementKeys.right = 0;
    if (key === " " || key === "ArrowUp" || key === "w") movementKeys.jump = 0;
  });
  addEventListener("blur", clearMovementKeys);
  addEventListener("contextmenu", (event) => event.preventDefault());

  setupTouchControls(callbacks);
}

function setupTouchControls(callbacks: InputCallbacks) {
  const directionControl = $("dir");
  let activePointerId: number | null = null;

  const updateDirection = (event: PointerEvent) => {
    const bounds = directionControl.getBoundingClientRect();
    const movingLeft = event.clientX < bounds.left + bounds.width / 2;
    movementKeys.left = movingLeft ? 1 : 0;
    movementKeys.right = movingLeft ? 0 : 1;
    $("kl").classList.toggle("on", movingLeft);
    $("kr").classList.toggle("on", !movingLeft);
  };

  directionControl.onpointerdown = (event) => {
    event.preventDefault();
    activePointerId = event.pointerId;
    try {
      directionControl.setPointerCapture(activePointerId);
    } catch {}
    updateDirection(event);
  };
  directionControl.onpointermove = (event) => {
    if (event.pointerId === activePointerId) updateDirection(event);
  };
  directionControl.onpointerup = directionControl.onpointercancel = (event) => {
    if (event.pointerId !== activePointerId) return;
    activePointerId = null;
    movementKeys.left = movementKeys.right = 0;
    $("kl").classList.remove("on");
    $("kr").classList.remove("on");
  };

  const jumpControl = $("jump");
  jumpControl.onpointerdown = (event) => {
    event.preventDefault();
    try {
      jumpControl.setPointerCapture(event.pointerId);
    } catch {}
    jumpControl.classList.add("on");
    if (callbacks.getState() === "play") callbacks.pressJump();
  };
  jumpControl.onpointerup = jumpControl.onpointercancel = () => {
    movementKeys.jump = 0;
    jumpControl.classList.remove("on");
  };

  $("app").addEventListener(
    "touchmove",
    (event) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target?.closest("#end,#dlg")) event.preventDefault();
    },
    { passive: false },
  );
}
