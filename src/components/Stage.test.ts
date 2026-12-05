import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Stage from './Stage.vue';

const fakeViewport = (w: number, h: number): void => {
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { value: w, configurable: true });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { value: h, configurable: true });
};

const wrappers: ReturnType<typeof mount>[] = [];
afterEach(() => {
  wrappers.splice(0).forEach((w) => w.unmount());
  vi.unstubAllGlobals();
  Reflect.deleteProperty(HTMLElement.prototype, 'clientWidth');
  Reflect.deleteProperty(HTMLElement.prototype, 'clientHeight');
});

const TOKENS = '--board-max: 640px; --shadow-x: 6px; --shadow-y: 8px';

describe('Stage', () => {
  it('sizes the board to the room and keeps that size through a re-render', async () => {
    fakeViewport(400, 700);
    const wrapper = mount(Stage, { attachTo: document.body, attrs: { style: TOKENS }, slots: { board: '<div />' } });
    wrappers.push(wrapper);
    const stage = wrapper.element as HTMLElement;
    expect(stage.style.getPropertyValue('--board')).toBe('394px');
    (wrapper.vm as unknown as { $forceUpdate(): void }).$forceUpdate();
    await wrapper.vm.$nextTick();
    expect(stage.style.getPropertyValue('--board')).toBe('394px');
  });

  describe('in the row layout', () => {
    const observed: (() => void)[] = [];
    afterEach(() => {
      observed.length = 0;
    });
    // The hotbar's resolved minimum width is 100px; the board must leave at least that.
    const mountRow = (w: number, h: number, hotbarMin = '100px') => {
      fakeViewport(w, h);
      vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
      vi.stubGlobal('ResizeObserver', class { constructor(cb: () => void) { observed.push(cb); } observe() {} disconnect() {} });
      // Computed styles resolve only for elements in the document.
      const wrapper = mount(Stage, { attachTo: document.body, attrs: { style: TOKENS }, slots: { board: '<div />', below: `<div style="min-width: ${hotbarMin}" />` } });
      wrappers.push(wrapper);
      return wrapper;
    };
    const board = (wrapper: ReturnType<typeof mountRow>): string => (wrapper.element as HTMLElement).style.getPropertyValue('--board');

    it('is no larger than --board-max', () => {
      expect(board(mountRow(1900, 1000))).toBe('640px');
    });

    it('leaves the hotbar its minimum width', () => {
      // Width-bound: 700 - 100 (hotbar minimum) - 6 - 6 (shadows) = 588.
      expect(board(mountRow(700, 700))).toBe('588px');
    });

    it('is bound by height when there is width to spare', () => {
      expect(board(mountRow(1200, 500))).toBe('492px');
    });

    it('treats a hotbar minimum that is not a length as zero', () => {
      expect(board(mountRow(500, 700, 'auto'))).toBe('488px');
    });

    it('gives the same board whatever --board held before, writing --board once per measurement', () => {
      const wrapper = mountRow(700, 700);
      const stage = wrapper.element as HTMLElement;
      const write = vi.spyOn(stage.style, 'setProperty');
      for (const before of ['0px', '50px', '700px', '640px']) {
        stage.style.setProperty('--board', before);
        write.mockClear();
        observed.forEach((measure) => measure());
        expect(write.mock.calls.filter(([name]) => name === '--board')).toHaveLength(1);
        expect(board(wrapper)).toBe('588px');
      }
    });
  });
});
