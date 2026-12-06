interface Options {
  /** Where the button goes. */
  bar: HTMLElement;
  /** The browser's localStorage, or null when the browser blocks it. */
  storage: Pick<Storage, 'clear'> | null;
  reload: () => void;
}

/**
 * Development only: adds a Reset button to `bar` that clears all of this origin's localStorage and reloads the page. The URL is kept,
 * so `?date=` and `?nightmare` still apply. A blocked or failing storage does not stop the reload. Returns a function that removes it.
 */
export function installResetButton({ bar, storage, reload }: Options): () => void {
  const button = document.createElement('button');
  button.textContent = 'Reset';
  button.title = 'Clear all saved state (games, last tier, unlocks, theme) and reload';
  button.onclick = () => {
    try {
      storage?.clear();
    } catch {
      // Storage the browser blocks has nothing to clear.
    }
    reload();
  };
  bar.append(button);
  return () => button.remove();
}
