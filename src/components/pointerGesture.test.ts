import { afterEach, describe, expect, it, vi } from 'vitest';
import { cancelActiveGestures, trackGesture, type Gesture } from './pointerGesture';

const pointer = (type: string, init: { x: number; y: number; pointerType?: string }): PointerEvent =>
  new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, pointerType: init.pointerType ?? 'mouse', clientX: init.x, clientY: init.y });

const setup = (pointerType: string) => {
  const target = document.createElement('button');
  document.body.append(target);
  const gesture: Gesture = { onStart: vi.fn(), onMove: vi.fn(), onEnd: vi.fn(), onCancel: vi.fn() };
  const clicks = vi.fn();
  target.addEventListener('click', clicks);
  const down = pointer('pointerdown', { x: 100, y: 100, pointerType });
  Object.defineProperty(down, 'currentTarget', { value: target });
  trackGesture(down, gesture);
  const move = (x: number, y: number) => window.dispatchEvent(pointer('pointermove', { x, y, pointerType }));
  const up = (x: number, y: number) => window.dispatchEvent(pointer('pointerup', { x, y, pointerType }));
  return { target, gesture, clicks, move, up };
};

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('drag threshold', () => {
  it('starts a mouse drag after 6px', () => {
    const { gesture, move } = setup('mouse');
    move(108, 100);
    expect(gesture.onStart).toHaveBeenCalledOnce();
  });

  it('keeps an 8px touch wobble a tap', () => {
    const { gesture, move, up } = setup('touch');
    move(108, 100);
    up(108, 100);
    expect(gesture.onStart).not.toHaveBeenCalled();
    expect(gesture.onEnd).not.toHaveBeenCalled();
  });

  it('starts a touch drag after 12px', () => {
    const { gesture, move } = setup('touch');
    move(113, 100);
    expect(gesture.onStart).toHaveBeenCalledOnce();
  });
});

describe('click after a drag', () => {
  const drag = (s: ReturnType<typeof setup>) => {
    s.move(140, 100);
    s.up(140, 100);
  };

  it('is swallowed even when it arrives well after the release', () => {
    vi.useFakeTimers();
    const s = setup('touch');
    drag(s);
    vi.advanceTimersByTime(400);
    s.target.click();
    expect(s.clicks).not.toHaveBeenCalled();
  });

  it('is swallowed once, then clicks work again', () => {
    const s = setup('mouse');
    drag(s);
    s.target.click();
    s.target.click();
    expect(s.clicks).toHaveBeenCalledOnce();
  });

  it('does not swallow a click that follows a new press', () => {
    const s = setup('touch');
    drag(s);
    s.target.dispatchEvent(pointer('pointerdown', { x: 5, y: 5, pointerType: 'touch' }));
    s.target.click();
    expect(s.clicks).toHaveBeenCalledOnce();
  });

  it('gives up waiting for a click that never comes', () => {
    vi.useFakeTimers();
    const s = setup('touch');
    drag(s);
    vi.advanceTimersByTime(2000);
    s.target.click();
    expect(s.clicks).toHaveBeenCalledOnce();
  });
});

describe('cancelActiveGestures', () => {
  it('cancels a running drag, so later movement and release report nothing', () => {
    const { gesture, move, up } = setup('mouse');
    move(140, 100);
    cancelActiveGestures();
    expect(gesture.onCancel).toHaveBeenCalledOnce();
    move(160, 100);
    up(160, 100);
    expect(gesture.onMove).toHaveBeenCalledOnce();
    expect(gesture.onEnd).not.toHaveBeenCalled();
  });

  it('stops a press that has not become a drag yet from becoming one', () => {
    const { gesture, move } = setup('mouse');
    cancelActiveGestures();
    move(160, 100);
    expect(gesture.onStart).not.toHaveBeenCalled();
    expect(gesture.onCancel).not.toHaveBeenCalled();
  });

  it('ignores a mouse press with Ctrl held, which the platform treats as a right click', () => {
    const target = document.createElement('button');
    document.body.append(target);
    const gesture: Gesture = { onStart: vi.fn(), onMove: vi.fn(), onEnd: vi.fn(), onCancel: vi.fn() };
    const down = new PointerEvent('pointerdown', { pointerId: 1, isPrimary: true, pointerType: 'mouse', button: 0, ctrlKey: true, clientX: 100, clientY: 100 });
    Object.defineProperty(down, 'currentTarget', { value: target });
    trackGesture(down, gesture);
    window.dispatchEvent(pointer('pointermove', { x: 150, y: 100 }));
    expect(gesture.onStart).not.toHaveBeenCalled();
  });
});
