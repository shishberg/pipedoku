export type ThemeChoice = 'system' | 'light' | 'dark';

export const THEME_STORAGE_KEY = 'shishberg:theme';

const ORDER: readonly ThemeChoice[] = ['system', 'light', 'dark'];

export const nextTheme = (t: ThemeChoice): ThemeChoice =>
  ORDER[(ORDER.indexOf(t) + 1) % ORDER.length]!;

export function readStoredTheme(): ThemeChoice {
  try {
    const v = localStorage.getItem(THEME_STORAGE_KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}

/** Sets or clears `data-theme` on `<html>` and remembers the choice. */
export function applyTheme(choice: ThemeChoice): void {
  const root = document.documentElement;
  if (choice === 'system') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', choice);
  try {
    if (choice === 'system') localStorage.removeItem(THEME_STORAGE_KEY);
    else localStorage.setItem(THEME_STORAGE_KEY, choice);
  } catch {
    // Storage can be blocked; the theme still applies for this session.
  }
}
