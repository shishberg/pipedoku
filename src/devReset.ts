import { THEME_STORAGE_KEY } from './ui/theme';

interface Options {
  /** Where the button goes. */
  bar: HTMLElement;
  /** The browser's localStorage, or null when the browser blocks it. */
  storage: Pick<Storage, 'length' | 'key' | 'removeItem'> | null;
  reload: () => void;
}

/**
 * Development only: adds a Reset button to `bar` that removes this app's localStorage keys (`pipedoku:` and the theme) and reloads the page.
 * Other keys on the origin stay, since other projects may be served from the same dev port. The URL is kept, so `?date=` and `?nightmare` still apply. A blocked or failing storage does not stop the reload. Returns a function that removes it.
 */
export function installResetButton({ bar, storage, reload }: Options): () => void {
  const button = document.createElement('button');
  button.textContent = 'Reset';
  button.title = 'Clear this app\'s saved state (games, last tier, unlocks, theme) and reload';
  button.onclick = () => {
    try {
      if (storage) {
        const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i));
        for (const key of keys) if (key !== null && (key.startsWith('pipedoku:') || key === THEME_STORAGE_KEY)) storage.removeItem(key);
      }
    } catch {
      // Storage the browser blocks has nothing to clear.
    }
    reload();
  };
  bar.append(button);
  return () => button.remove();
}
