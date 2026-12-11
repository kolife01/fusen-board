/**
 * Bind creation to a genuine tap/click on the board's background.
 * Note and connection elements own their own gestures.
 */
export function attachPlacement(
  board: HTMLElement,
  canvas: HTMLElement,
  add: HTMLButtonElement,
  place: (x: number, y: number) => void,
  blocked: () => boolean,
): () => void {
  const controller = new AbortController();
  const { signal } = controller;
  let press: { id: number; x: number; y: number } | null = null;

  canvas.addEventListener("pointerdown", event => {
    press = event.isPrimary && event.button === 0 && event.target === canvas && !blocked()
      ? { id: event.pointerId, x: event.clientX, y: event.clientY }
      : null;
  }, { capture: true, signal });

  function discardDrag(event: PointerEvent) {
    if (press?.id === event.pointerId && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 5) {
      press = null;
    }
  }

  window.addEventListener("pointermove", discardDrag, { capture: true, signal });
  window.addEventListener("pointerup", discardDrag, { capture: true, signal });
  window.addEventListener("pointercancel", () => { press = null; }, { signal });
  board.addEventListener("scroll", () => { press = null; }, { signal });

  canvas.addEventListener("click", event => {
    const canPlace = press !== null && event.target === canvas && !blocked();
    press = null;
    if (!canPlace) return;
    const rect = canvas.getBoundingClientRect();
    place(event.clientX - rect.left, event.clientY - rect.top);
  }, { signal });

  add.addEventListener("click", () => {
    if (blocked()) return;
    // The top-left of a 180px square whose center is in the visible viewport.
    place(board.scrollLeft + Math.max(0, (board.clientWidth - 180) / 2),
      board.scrollTop + Math.max(0, (board.clientHeight - 180) / 2));
  }, { signal });

  return () => controller.abort();
}
