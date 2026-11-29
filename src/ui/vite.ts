import type { Plugin } from 'vite';
import { THEME_STORAGE_KEY } from './theme.ts';

/** Applies the stored light/dark choice before first paint, so the page does not flash. */
export function themeInit(): Plugin {
  const script = `try{var t=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}`;
  return {
    name: 'shishberg-theme-init',
    transformIndexHtml: () => [
      { tag: 'script', children: script, injectTo: 'head-prepend' },
    ],
  };
}
