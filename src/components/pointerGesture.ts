/** Pointer movement, in pixels, before a press becomes a drag. Below it the press stays a tap, so click still fires. A finger wobbles more than a mouse. */
const dragThreshold = (pointerType: string): number => (pointerType === 'mouse' ? 6 : 12);

/** How long to wait for the click that follows a drag before giving up. Touch browsers can send it late. */
const CLICK_WAIT_MS = 1000;

/** A press or click that opens the context menu rather than acting on the board: the right button, or Ctrl+click on macOS. */
export const isSecondary = (e: MouseEvent): boolean => e.button !== 0 || e.ctrlKey;

export interface Gesture {
  /** The pointer moved past the threshold. Called once, before the first `onMove`. */
  onStart(): void;
  onMove(x: number, y: number): void;
  /** The pointer was released after a drag. */
  onEnd(x: number, y: number): void;
  onCancel(): void;
}

/** After a drag the browser still sends a click to the pressed element. Swallows that one click, whenever it arrives, until the next press. */
export function swallowNextClick(): void {
  const done = (): void => {
    window.removeEventListener('click', stop, true);
    window.removeEventListener('pointerdown', done, true);
    clearTimeout(timer);
  };
  const stop = (e: Event): void => {
    e.stopPropagation();
    e.preventDefault();
    done();
  };
  const timer = setTimeout(done, CLICK_WAIT_MS);
  window.addEventListener('click', stop, true);
  window.addEventListener('pointerdown', done, true);
}

/** Ends of the gestures being followed, so something else (a menu opening) can stop them. */
const running = new Set<() => void>();

/** Cancels every gesture being followed: a drag already started gets `onCancel`, and a press that is not a drag yet never becomes one. */
export function cancelActiveGestures(): void {
  for (const stop of [...running]) stop();
}

/**
 * Follows one pointer from a `pointerdown` until it is released. Mouse, pen and touch all arrive as pointer events,
 * and capturing the pointer keeps them flowing when it leaves the pressed element.
 * A press that never passes the threshold reports nothing, so taps are left to `click`.
 */
export function trackGesture(down: PointerEvent, gesture: Gesture): void {
  if (!down.isPrimary || (down.pointerType === 'mouse' && isSecondary(down))) return;
  const target = down.currentTarget as Element | null;
  const id = down.pointerId;
  let active = false;
  try {
    target?.setPointerCapture(id);
  } catch {
    // The pointer is already gone: the window listeners below still end the gesture.
  }

  const move = (e: PointerEvent): void => {
    if (e.pointerId !== id) return;
    if (!active) {
      if (Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < dragThreshold(down.pointerType)) return;
      active = true;
      gesture.onStart();
    }
    gesture.onMove(e.clientX, e.clientY);
  };
  const finish = (e: PointerEvent, completed: boolean): void => {
    if (e.pointerId !== id) return;
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', cancel);
    running.delete(abort);
    try {
      target?.releasePointerCapture(id);
    } catch {
      // Already released.
    }
    if (!active) return;
    if (completed) {
      swallowNextClick();
      gesture.onEnd(e.clientX, e.clientY);
    } else {
      gesture.onCancel();
    }
  };
  const abort = (): void => finish(new PointerEvent('pointercancel', { pointerId: id }), false);
  const up = (e: PointerEvent): void => finish(e, true);
  const cancel = (e: PointerEvent): void => finish(e, false);

  running.add(abort);
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', cancel);
}
