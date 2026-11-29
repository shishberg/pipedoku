import { beforeEach, describe, expect, it } from 'vitest';
import { THEME_STORAGE_KEY } from './theme';
import { themeInit } from './vite';

function injectedScript(): string {
  const plugin = themeInit();
  const hook = plugin.transformIndexHtml as () => {
    tag: string;
    children: string;
    injectTo: string;
  }[];
  const tags = hook();
  expect(tags).toHaveLength(1);
  expect(tags[0]!.tag).toBe('script');
  expect(tags[0]!.injectTo).toBe('head-prepend');
  return tags[0]!.children;
}

const html = document.documentElement;

beforeEach(() => {
  localStorage.clear();
  html.removeAttribute('data-theme');
});

describe('themeInit', () => {
  it.each(['light', 'dark'])('applies a stored %s theme before paint', (t) => {
    localStorage.setItem(THEME_STORAGE_KEY, t);
    new Function(injectedScript())();
    expect(html.dataset.theme).toBe(t);
  });

  it('leaves the theme to the system when nothing valid is stored', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'purple');
    new Function(injectedScript())();
    expect(html.hasAttribute('data-theme')).toBe(false);
  });

  it('does not throw when storage is blocked', () => {
    const original = Object.getOwnPropertyDescriptor(window, 'localStorage')!;
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('blocked');
      },
    });
    try {
      expect(() => new Function(injectedScript())()).not.toThrow();
    } finally {
      Object.defineProperty(window, 'localStorage', original);
    }
  });
});
