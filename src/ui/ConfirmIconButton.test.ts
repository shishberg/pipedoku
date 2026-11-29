import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ConfirmIconButton from './ConfirmIconButton.vue';

const setup = () => mount(ConfirmIconButton, { props: { label: 'Reset' }, slots: { default: '<svg />' } });

describe('ConfirmIconButton', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('arms on the first press without confirming', async () => {
    const w = setup();
    expect(w.attributes('data-armed')).toBe('false');
    await w.trigger('click');
    expect(w.attributes('data-armed')).toBe('true');
    expect(w.emitted('confirm')).toBeUndefined();
  });

  it('confirms on a second press within the timeout and disarms', async () => {
    const w = setup();
    await w.trigger('click');
    vi.advanceTimersByTime(2999);
    await w.trigger('click');
    expect(w.emitted('confirm')).toHaveLength(1);
    expect(w.attributes('data-armed')).toBe('false');
  });

  it('disarms after 3 seconds, so the next press only arms again', async () => {
    const w = setup();
    await w.trigger('click');
    vi.advanceTimersByTime(3000);
    await w.vm.$nextTick();
    expect(w.attributes('data-armed')).toBe('false');
    await w.trigger('click');
    expect(w.emitted('confirm')).toBeUndefined();
    expect(w.attributes('data-armed')).toBe('true');
  });

  it('keeps its accessible name', () => {
    expect(setup().attributes('aria-label')).toBe('Reset');
  });
});
