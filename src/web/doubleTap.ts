const doubleTapMilliseconds = 400;

/** Calls `action` when Ctrl is pressed and released twice in quick succession with nothing else in between. */
export function onDoubleTapCtrl(action: () => void): void {
  let ctrlDown = false;
  let interrupted = false;
  let lastTap = -Infinity;

  window.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Control" && !event.repeat) {
        ctrlDown = true;
        interrupted = false;
      } else if (event.key !== "Control") {
        interrupted = true;
        lastTap = -Infinity;
      }
    },
    true,
  );

  window.addEventListener(
    "keyup",
    (event) => {
      if (event.key !== "Control" || !ctrlDown) return;
      ctrlDown = false;
      if (interrupted) return;
      const now = performance.now();
      if (now - lastTap < doubleTapMilliseconds) {
        lastTap = -Infinity;
        action();
      } else {
        lastTap = now;
      }
    },
    true,
  );

  const interrupt = () => {
    interrupted = true;
    lastTap = -Infinity;
  };
  window.addEventListener("mousedown", interrupt, true);
  window.addEventListener("wheel", interrupt, true);
  window.addEventListener("blur", interrupt);
}
