import { localDateString } from './engine/generator';

/**
 * Development only: plays the daily puzzles of the date in `?date=YYYY-MM-DD`, with a small control to change it.
 * Each change reloads the page, because the session reads the date once at start.
 */
export function devDate(): () => string {
  const params = new URLSearchParams(location.search);
  const fromUrl = params.get('date');
  const date = fromUrl && /^\d{4}-\d{2}-\d{2}$/.test(fromUrl) ? fromUrl : localDateString(new Date());

  const go = (next: string) => {
    params.set('date', next);
    location.search = params.toString();
  };
  const shift = (days: number) => {
    const [y, m, d] = date.split('-').map(Number);
    go(localDateString(new Date(y!, m! - 1, d! + days)));
  };

  const bar = document.createElement('div');
  bar.dataset.devDate = '';
  bar.style.cssText =
    'position:fixed;bottom:8px;left:8px;z-index:9999;display:flex;gap:4px;align-items:center;' +
    'padding:4px 6px;border-radius:6px;background:#222c;color:#fff;font:13px system-ui';
  const button = (label: string, onClick: () => void) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = onClick;
    return b;
  };
  const input = document.createElement('input');
  input.type = 'date';
  input.value = date;
  input.onchange = () => input.value && go(input.value);
  bar.append(
    button('−1', () => shift(-1)),
    input,
    button('+1', () => shift(1)),
    button('+7', () => shift(7)),
    button('Today', () => go(localDateString(new Date()))),
  );
  document.body.append(bar);

  return () => date;
}
