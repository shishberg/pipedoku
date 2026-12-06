import { afterEach, describe, expect, it, vi } from 'vitest';
import { installResetButton } from './devReset';
import { THEME_STORAGE_KEY } from './ui/theme';

const bars: HTMLElement[] = [];
afterEach(() => {
  for (const bar of bars.splice(0)) bar.remove();
});

type Store = Pick<Storage, 'length' | 'key' | 'removeItem'>;

function memoryStorage(entries: Record<string, string>): Store & { keys: () => string[] } {
  const data = new Map(Object.entries(entries));
  return {
    get length() {
      return data.size;
    },
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => void data.delete(k),
    keys: () => [...data.keys()],
  };
}

function setup(storage: Store | null) {
  const bar = document.body.appendChild(document.createElement('div'));
  bars.push(bar);
  const reload = vi.fn();
  installResetButton({ bar, storage, reload });
  return { button: bar.querySelector('button')!, reload };
}

describe('dev Reset button', () => {
  it('removes this app\'s keys and the theme key, keeps other keys, then reloads', () => {
    const storage = memoryStorage({
      'pipedoku:v1:2026-11-16:easy': '{}',
      'pipedoku:v1:tier': 'easy',
      'pipedoku:v1:nightmare': '1',
      'pipedoku:v1:shared': '{}',
      [THEME_STORAGE_KEY]: 'dark',
      'other-app:state': 'keep',
      'pipedokuish': 'keep',
    });
    const { button, reload } = setup(storage);
    reload.mockImplementation(() => expect(storage.keys().sort()).toEqual(['other-app:state', 'pipedokuish']));
    button.click();
    expect(storage.keys().sort()).toEqual(['other-app:state', 'pipedokuish']);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(button.textContent).toBe('Reset');
  });

  it('still reloads when the storage throws or is blocked', () => {
    const throwing = setup({ length: 1, key: () => 'pipedoku:v1:tier', removeItem: () => { throw new Error('blocked'); } });
    throwing.button.click();
    expect(throwing.reload).toHaveBeenCalledTimes(1);
    const missing = setup(null);
    missing.button.click();
    expect(missing.reload).toHaveBeenCalledTimes(1);
  });

  it('removes the button on dispose', () => {
    const bar = document.body.appendChild(document.createElement('div'));
    bars.push(bar);
    const dispose = installResetButton({ bar, storage: null, reload: () => {} });
    expect(bar.querySelector('button')).not.toBeNull();
    dispose();
    expect(bar.querySelector('button')).toBeNull();
  });
});
