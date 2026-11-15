import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import Stage from './Stage.vue';

const fakeViewport = (w: number, h: number): void => {
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { value: w, configurable: true });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { value: h, configurable: true });
};

afterEach(() => {
  Reflect.deleteProperty(HTMLElement.prototype, 'clientWidth');
  Reflect.deleteProperty(HTMLElement.prototype, 'clientHeight');
});

describe('Stage', () => {
  it('sizes the board to the room and keeps that size through a re-render', async () => {
    fakeViewport(400, 700);
    const wrapper = mount(Stage, { slots: { board: '<div />' } });
    const stage = wrapper.element as HTMLElement;
    expect(stage.style.getPropertyValue('--board')).toBe('394px');
    (wrapper.vm as unknown as { $forceUpdate(): void }).$forceUpdate();
    await wrapper.vm.$nextTick();
    expect(stage.style.getPropertyValue('--board')).toBe('394px');
  });
});
