import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ThemeToggle from './ThemeToggle.vue';
import { THEME_STORAGE_KEY } from './theme';

const html = document.documentElement;

beforeEach(() => {
  localStorage.clear();
  html.removeAttribute('data-theme');
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('ThemeToggle', () => {
  it('leaves the theme to the system until clicked', () => {
    mount(ThemeToggle);
    expect(html.hasAttribute('data-theme')).toBe(false);
  });

  it('cycles system, light, dark, system and persists each step', async () => {
    const wrapper = mount(ThemeToggle);
    await wrapper.find('button').trigger('click');
    expect(html.getAttribute('data-theme')).toBe('light');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');

    await wrapper.find('button').trigger('click');
    expect(html.getAttribute('data-theme')).toBe('dark');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');

    await wrapper.find('button').trigger('click');
    expect(html.hasAttribute('data-theme')).toBe(false);
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
  });

  it('restores the saved theme on mount', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    mount(ThemeToggle);
    expect(html.getAttribute('data-theme')).toBe('dark');
  });

  it('ignores an unknown saved value', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'neon');
    mount(ThemeToggle);
    expect(html.hasAttribute('data-theme')).toBe(false);
  });

  it('still switches theme when storage throws', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const wrapper = mount(ThemeToggle);
    await wrapper.find('button').trigger('click');
    expect(html.getAttribute('data-theme')).toBe('light');
  });

  it('names the current mode for assistive tech', async () => {
    const wrapper = mount(ThemeToggle);
    const before = wrapper.find('button').attributes('aria-label');
    await wrapper.find('button').trigger('click');
    expect(wrapper.find('button').attributes('aria-label')).not.toBe(before);
  });
});
