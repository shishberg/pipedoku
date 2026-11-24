import { describe, expect, it } from 'vitest';
import { placePopup } from './popup';

const viewport = { width: 400, height: 600 };
const size = { width: 100, height: 80 };

describe('placePopup', () => {
  it('sits below the anchor, centred on it', () => {
    expect(placePopup({ left: 150, top: 100, bottom: 140, width: 40 }, size, viewport)).toEqual({ left: 120, top: 146 });
  });

  it('goes above the anchor when there is no room below', () => {
    expect(placePopup({ left: 150, top: 540, bottom: 580, width: 40 }, size, viewport)).toEqual({ left: 120, top: 454 });
  });

  it('stays inside the viewport at either side', () => {
    expect(placePopup({ left: 0, top: 100, bottom: 140, width: 20 }, size, viewport).left).toBe(8);
    expect(placePopup({ left: 380, top: 100, bottom: 140, width: 20 }, size, viewport).left).toBe(292);
  });

  it('stays inside the viewport when it fits neither above nor below', () => {
    const tall = { width: 100, height: 580 };
    const { top } = placePopup({ left: 150, top: 300, bottom: 340, width: 40 }, tall, viewport);
    expect(top).toBe(8);
  });
});
