import { afterEach, describe, expect, it, vi } from 'vitest';
import { installResetButton } from './devReset';

const bars: HTMLElement[] = [];
afterEach(() => {
  for (const bar of bars.splice(0)) bar.remove();
});

function setup(storage: Pick<Storage, 'clear'> | null) {
  const bar = document.body.appendChild(document.createElement('div'));
  bars.push(bar);
  const reload = vi.fn();
  installResetButton({ bar, storage, reload });
  return { button: bar.querySelector('button')!, reload };
}

describe('dev Reset button', () => {
  it('clears the storage and then reloads the page', () => {
    const calls: string[] = [];
    const { button, reload } = setup({ clear: () => calls.push('clear') });
    reload.mockImplementation(() => calls.push('reload'));
    button.click();
    expect(calls).toEqual(['clear', 'reload']);
    expect(button.textContent).toBe('Reset');
  });

  it('still reloads when the storage throws or is blocked', () => {
    const throwing = setup({ clear: () => { throw new Error('blocked'); } });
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
