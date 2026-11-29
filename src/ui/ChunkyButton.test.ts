import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import ChunkyButton from './ChunkyButton.vue';
import IconButton from './IconButton.vue';

describe('ChunkyButton', () => {
  it('reflects selected in aria-pressed', () => {
    const wrapper = mount(ChunkyButton, {
      props: { selected: true },
      slots: { default: 'Go' },
    });
    expect(wrapper.attributes('aria-pressed')).toBe('true');
  });

  it('is a plain button when selected is not given', () => {
    const wrapper = mount(ChunkyButton, { slots: { default: 'Go' } });
    expect(wrapper.attributes('aria-pressed')).toBeUndefined();
    expect(wrapper.attributes('type')).toBe('button');
  });

  it('has the icon shape only when asked', () => {
    const plain = mount(ChunkyButton, { slots: { default: 'Go' } });
    const icon = mount(ChunkyButton, {
      props: { icon: true },
      slots: { default: '<svg />' },
    });
    expect(plain.classes()).not.toContain('icon');
    expect(icon.classes()).toContain('icon');
  });

  it('passes clicks through', async () => {
    let clicks = 0;
    const wrapper = mount(ChunkyButton, {
      attrs: { onClick: () => clicks++ },
      slots: { default: 'Go' },
    });
    await wrapper.trigger('click');
    expect(clicks).toBe(1);
  });
});

describe('ChunkyButton disabled', () => {
  it('does not click through when disabled', async () => {
    let clicks = 0;
    const wrapper = mount(ChunkyButton, {
      attrs: { disabled: true, onClick: () => clicks++ },
      slots: { default: 'Go' },
    });
    await wrapper.trigger('click');
    expect(wrapper.attributes('disabled')).toBeDefined();
    expect(clicks).toBe(0);
  });
});

describe('ChunkyButton aria-disabled', () => {
  it('stays focusable and exposes aria-disabled for the shared disabled style', async () => {
    const wrapper = mount(ChunkyButton, { attrs: { 'aria-disabled': 'true' }, slots: { default: 'Go' }, attachTo: document.body });
    (wrapper.element as HTMLButtonElement).focus();
    expect(wrapper.attributes('disabled')).toBeUndefined();
    expect(wrapper.attributes('aria-disabled')).toBe('true');
    expect(document.activeElement).toBe(wrapper.element);
    wrapper.unmount();
  });
});

describe('IconButton', () => {
  it('requires a label and exposes it to assistive tech', () => {
    const wrapper = mount(IconButton, {
      props: { label: 'Reset' },
      slots: { default: '<svg />' },
    });
    expect(wrapper.attributes('aria-label')).toBe('Reset');
  });

  it('uses the icon shape of ChunkyButton', () => {
    const wrapper = mount(IconButton, {
      props: { label: 'Reset' },
      slots: { default: '<svg />' },
    });
    expect(wrapper.classes()).toContain('icon');
  });
});
