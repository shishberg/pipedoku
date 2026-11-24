import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ShareMenu from './ShareMenu.vue';

const URLS = { start: 'https://example.test/pipedoku/#start', current: 'https://example.test/pipedoku/#current' };
const build = (kind: 'start' | 'current'): string => URLS[kind];

const setClipboard = (value: unknown): void => {
  Object.defineProperty(navigator, 'clipboard', { value, configurable: true });
};

const setup = (props: { disabled?: boolean } = {}) => {
  const wrapper = mount(ShareMenu, { props: { build, ...props }, attachTo: document.body });
  return wrapper;
};
type Wrapper = ReturnType<typeof setup>;

const button = (w: Wrapper) => w.find('[data-share]');
const menu = (w: Wrapper) => w.find('[role="menu"]');
const items = (w: Wrapper) => w.findAll('[role="menuitem"]');
const openMenu = async (w: Wrapper) => {
  await button(w).trigger('click');
  await flushPromises();
};

let writeText: ReturnType<typeof vi.fn>;
beforeEach(() => {
  writeText = vi.fn().mockResolvedValue(undefined);
  setClipboard({ writeText });
});
afterEach(() => {
  document.body.innerHTML = '';
  setClipboard(undefined);
  vi.useRealTimers();
});

describe('ShareMenu', () => {
  it('shows a labelled button with a closed menu', () => {
    const w = setup();
    expect(button(w).attributes('aria-label')).toBe('Share link');
    expect(button(w).attributes('aria-haspopup')).toBe('menu');
    expect(button(w).attributes('aria-expanded')).toBe('false');
    expect(menu(w).exists()).toBe(false);
  });

  it('opens a menu of two items, puzzle and current board, and focuses the first', async () => {
    const w = setup();
    await openMenu(w);
    expect(button(w).attributes('aria-expanded')).toBe('true');
    expect(menu(w).attributes('aria-label')).toBe('Share link');
    expect(items(w).map((i) => i.text())).toEqual(['Puzzle', 'Current board']);
    expect(document.activeElement).toBe(items(w)[0]!.element);
    // Once placed, the popup has viewport coordinates and is no longer hidden.
    const style = menu(w).element.closest('[style]')?.getAttribute('style') ?? '';
    expect(style).toMatch(/left: \d+(\.\d+)?px; top: \d+(\.\d+)?px/);
    expect(style).not.toContain('hidden');
  });

  it('toggles closed on a second press of the button', async () => {
    const w = setup();
    await openMenu(w);
    await openMenu(w);
    expect(menu(w).exists()).toBe(false);
  });

  it.each([
    [0, 'start'],
    [1, 'current'],
  ] as const)('copies the %i-th item\'s link, closes the menu and confirms', async (index, kind) => {
    const w = setup();
    await openMenu(w);
    await items(w)[index]!.trigger('click');
    await flushPromises();
    expect(writeText).toHaveBeenCalledWith(URLS[kind]);
    expect(menu(w).exists()).toBe(false);
    expect(button(w).attributes('data-copied')).toBeDefined();
    expect(w.find('[role="status"]').text()).toBe('Link copied');
    expect(document.activeElement).toBe(button(w).element);
  });

  it('clears the confirmation after about two seconds', async () => {
    vi.useFakeTimers();
    const w = setup();
    await openMenu(w);
    await items(w)[0]!.trigger('click');
    await flushPromises();
    expect(button(w).attributes('data-copied')).toBeDefined();
    vi.advanceTimersByTime(1900);
    await w.vm.$nextTick();
    expect(button(w).attributes('data-copied')).toBeDefined();
    vi.advanceTimersByTime(200);
    await w.vm.$nextTick();
    expect(button(w).attributes('data-copied')).toBeUndefined();
    expect(w.find('[role="status"]').text()).toBe('');
  });

  it.each([
    ['the clipboard write rejects', () => setClipboard({ writeText: vi.fn().mockRejectedValue(new Error('denied')) })],
    ['the clipboard write throws', () => setClipboard({ writeText: () => { throw new Error('denied'); } })],
    ['there is no clipboard API', () => setClipboard(undefined)],
  ])('keeps the menu open and shows the link in a selected read-only field when %s', async (_, arrange) => {
    arrange();
    const w = setup();
    await openMenu(w);
    await items(w)[1]!.trigger('click');
    await flushPromises();
    expect(menu(w).exists()).toBe(true);
    const field = w.find('input[readonly]');
    expect((field.element as HTMLInputElement).value).toBe(URLS.current);
    const input = field.element as HTMLInputElement;
    expect(document.activeElement).toBe(input);
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, URLS.current.length]);
    expect(button(w).attributes('data-copied')).toBeUndefined();
  });

  it('closes on Escape and returns focus to the button', async () => {
    const w = setup();
    await openMenu(w);
    await items(w)[0]!.trigger('keydown', { key: 'Escape' });
    expect(menu(w).exists()).toBe(false);
    expect(document.activeElement).toBe(button(w).element);
  });

  it('closes on Escape from the fallback field too', async () => {
    setClipboard(undefined);
    const w = setup();
    await openMenu(w);
    await items(w)[0]!.trigger('click');
    await flushPromises();
    await w.find('input').trigger('keydown', { key: 'Escape' });
    expect(menu(w).exists()).toBe(false);
  });

  it('leaves arrow, Home and End keys alone inside the copy field', async () => {
    setClipboard(undefined);
    const w = setup();
    await openMenu(w);
    await items(w)[0]!.trigger('click');
    await flushPromises();
    const input = w.find('input').element as HTMLInputElement;
    for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End']) {
      const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      input.dispatchEvent(e);
      expect(e.defaultPrevented).toBe(false);
    }
    expect(document.activeElement).toBe(input);
    expect(menu(w).exists()).toBe(true);
  });

  it('closes cleanly, with no confirmation, when the link cannot be built', async () => {
    const failing = mount(ShareMenu, {
      props: {
        build: () => {
          throw new Error('bad date');
        },
      },
      attachTo: document.body,
    });
    await failing.find('[data-share]').trigger('click');
    await flushPromises();
    await failing.findAll('[role="menuitem"]')[0]!.trigger('click');
    await flushPromises();
    expect(failing.find('[role="menu"]').exists()).toBe(false);
    expect(failing.find('[data-share]').attributes('data-copied')).toBeUndefined();
    expect(writeText).not.toHaveBeenCalled();
  });

  it('closes when focus moves to something outside the popup, but not between its own controls', async () => {
    setClipboard(undefined);
    const w = setup();
    await openMenu(w);
    await items(w)[0]!.trigger('click');
    await flushPromises();
    const outside = document.createElement('button');
    document.body.append(outside);
    const input = w.find('input');
    await input.trigger('focusout', { relatedTarget: items(w)[0]!.element });
    expect(menu(w).exists()).toBe(true);
    await input.trigger('focusout', { relatedTarget: null });
    expect(menu(w).exists()).toBe(true);
    await input.trigger('focusout', { relatedTarget: outside });
    expect(menu(w).exists()).toBe(false);
  });

  it('moves focus with the arrow keys, wrapping, and with Home and End', async () => {
    const w = setup();
    await openMenu(w);
    const [first, second] = items(w);
    await first!.trigger('keydown', { key: 'ArrowDown' });
    expect(document.activeElement).toBe(second!.element);
    await second!.trigger('keydown', { key: 'ArrowDown' });
    expect(document.activeElement).toBe(first!.element);
    await first!.trigger('keydown', { key: 'ArrowUp' });
    expect(document.activeElement).toBe(second!.element);
    await second!.trigger('keydown', { key: 'Home' });
    expect(document.activeElement).toBe(first!.element);
    await first!.trigger('keydown', { key: 'End' });
    expect(document.activeElement).toBe(second!.element);
  });

  it('closes on Tab', async () => {
    const w = setup();
    await openMenu(w);
    await items(w)[0]!.trigger('keydown', { key: 'Tab' });
    expect(menu(w).exists()).toBe(false);
  });

  it('closes on a press outside and swallows the click that follows', async () => {
    const w = setup();
    await openMenu(w);
    const other = vi.fn();
    const target = document.createElement('button');
    target.addEventListener('click', other);
    document.body.append(target);
    target.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
    await w.vm.$nextTick();
    expect(menu(w).exists()).toBe(false);
    target.click();
    expect(other).not.toHaveBeenCalled();
  });

  it('stays open for a press inside the menu', async () => {
    const w = setup();
    await openMenu(w);
    items(w)[0]!.element.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
    await w.vm.$nextTick();
    expect(menu(w).exists()).toBe(true);
  });

  it('closes on scroll, but not on a scroll inside the menu', async () => {
    const w = setup();
    await openMenu(w);
    items(w)[0]!.element.dispatchEvent(new Event('scroll'));
    await w.vm.$nextTick();
    expect(menu(w).exists()).toBe(true);
    document.body.dispatchEvent(new Event('scroll'));
    await w.vm.$nextTick();
    expect(menu(w).exists()).toBe(false);
  });

  it('is inert while disabled: aria-disabled, no menu, no clipboard write', async () => {
    const w = setup({ disabled: true });
    expect(button(w).attributes('aria-disabled')).toBe('true');
    await openMenu(w);
    expect(menu(w).exists()).toBe(false);
    expect(writeText).not.toHaveBeenCalled();
  });

  it('closes an open menu when it becomes disabled', async () => {
    const w = setup();
    await openMenu(w);
    await w.setProps({ disabled: true });
    expect(menu(w).exists()).toBe(false);
  });

  it('removes its document listeners when unmounted', async () => {
    const remove = vi.spyOn(document, 'removeEventListener');
    const w = setup();
    await openMenu(w);
    w.unmount();
    expect(remove).toHaveBeenCalledWith('pointerdown', expect.any(Function), true);
    remove.mockRestore();
  });
});
