import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, nextTick, ref } from 'vue';
import { placePopup, usePopupMenu } from './popup';

const viewport = { width: 400, height: 600 };
const size = { width: 100, height: 80 };

describe('placePopup', () => {
  it('sits below the anchor, centred on it', () => {
    expect(placePopup({ left: 150, top: 100, bottom: 140, width: 40 }, size, viewport)).toEqual({ left: 120, top: 146 });
  });

  it('goes above the anchor when there is no room below', () => {
    expect(placePopup({ left: 150, top: 540, bottom: 580, width: 40 }, size, viewport)).toEqual({ left: 120, top: 454 });
  });

  it('stays inside the viewport at either side', () => {
    expect(placePopup({ left: 0, top: 100, bottom: 140, width: 20 }, size, viewport).left).toBe(8);
    expect(placePopup({ left: 380, top: 100, bottom: 140, width: 20 }, size, viewport).left).toBe(292);
  });

  it('stays inside the viewport when it fits neither above nor below', () => {
    const tall = { width: 100, height: 580 };
    const { top } = placePopup({ left: 150, top: 300, bottom: 340, width: 40 }, tall, viewport);
    expect(top).toBe(8);
  });
});

const Host = defineComponent({
  props: { closeOnTab: { type: Boolean, default: true }, pickLast: Boolean },
  setup(props) {
    const anchor = ref<HTMLElement | null>(null);
    const popup = usePopupMenu({ anchor: () => anchor.value, closeOnTab: () => props.closeOnTab });
    return () =>
      h('div', [
        h('button', { ref: anchor, 'data-anchor': '', onClick: () => void popup.show(props.pickLast ? (items) => items.at(-1) : undefined) }),
        popup.open.value &&
          h('div', { ref: popup.el, class: 'popup', 'data-popup': '', style: popup.style.value, onKeydown: popup.onKeydown, onFocusout: popup.onFocusOut }, [
            ...[0, 1, 2].map((i) => h('button', { role: 'menuitem', 'data-item': i })),
            h('input', { 'data-field': '' }),
          ]),
      ]);
  },
});

describe('usePopupMenu', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });
  // happy-dom reports no viewport width, which would clamp every placement to the margin.
  Object.defineProperty(document.documentElement, 'clientWidth', { value: 1000, configurable: true });

  const setup = async (props: { closeOnTab?: boolean; pickLast?: boolean } = {}) => {
    const w = mount(Host, { props, attachTo: document.body });
    await w.find('[data-anchor]').trigger('click');
    await flushPromises();
    return w;
  };
  const popup = (w: Awaited<ReturnType<typeof setup>>) => w.find('[data-popup]');
  const items = (w: Awaited<ReturnType<typeof setup>>) => w.findAll('[role="menuitem"]');
  const anchor = (w: Awaited<ReturnType<typeof setup>>) => w.find('[data-anchor]').element;

  it('opens placed in the viewport, not hidden, with the first item focused', async () => {
    const w = await setup();
    expect(popup(w).attributes('style')).toMatch(/left: \d+(\.\d+)?px; top: \d+(\.\d+)?px/);
    expect(popup(w).attributes('style')).not.toContain('hidden');
    expect(document.activeElement).toBe(items(w)[0]!.element);
  });

  it('focuses the item the caller picks', async () => {
    const w = await setup({ pickLast: true });
    expect(document.activeElement).toBe(items(w)[2]!.element);
  });

  it('is hidden at the anchor until it has been measured', async () => {
    const w = mount(Host, { attachTo: document.body });
    (w.find('[data-anchor]').element as HTMLElement).click();
    await nextTick();
    expect(popup(w).attributes('style')).toContain('visibility: hidden');
  });

  it('moves focus with the arrow keys, wrapping, and with Home and End', async () => {
    const w = await setup();
    const [a, b, c] = items(w);
    await a!.trigger('keydown', { key: 'ArrowDown' });
    expect(document.activeElement).toBe(b!.element);
    await c!.trigger('keydown', { key: 'ArrowRight' });
    expect(document.activeElement).toBe(a!.element);
    await a!.trigger('keydown', { key: 'ArrowUp' });
    expect(document.activeElement).toBe(c!.element);
    await b!.trigger('keydown', { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(a!.element);
    await c!.trigger('keydown', { key: 'Home' });
    expect(document.activeElement).toBe(a!.element);
    await a!.trigger('keydown', { key: 'End' });
    expect(document.activeElement).toBe(c!.element);
  });

  it('leaves the arrow, Home and End keys alone outside the items', async () => {
    const w = await setup();
    for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End']) {
      const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      w.find('[data-field]').element.dispatchEvent(e);
      expect(e.defaultPrevented).toBe(false);
    }
    expect(popup(w).exists()).toBe(true);
  });

  it('closes on Escape, returns focus to the anchor and keeps the key from document listeners', async () => {
    const w = await setup();
    const seen = vi.fn();
    document.addEventListener('keydown', seen);
    await items(w)[1]!.trigger('keydown', { key: 'Escape' });
    document.removeEventListener('keydown', seen);
    expect(popup(w).exists()).toBe(false);
    expect(document.activeElement).toBe(anchor(w));
    expect(seen).not.toHaveBeenCalled();
  });

  it('closes on Escape from a field inside the popup too', async () => {
    const w = await setup();
    await w.find('[data-field]').trigger('keydown', { key: 'Escape' });
    expect(popup(w).exists()).toBe(false);
  });

  it('closes on Tab and returns focus to the anchor, unless the caller keeps Tab', async () => {
    const w = await setup();
    await items(w)[0]!.trigger('keydown', { key: 'Tab' });
    expect(popup(w).exists()).toBe(false);
    expect(document.activeElement).toBe(anchor(w));
    const kept = await setup({ closeOnTab: false });
    await items(kept)[0]!.trigger('keydown', { key: 'Tab' });
    expect(popup(kept).exists()).toBe(true);
  });

  it('closes on a press outside and swallows the click that follows, but not on a press inside', async () => {
    const w = await setup();
    items(w)[0]!.element.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
    await w.vm.$nextTick();
    expect(popup(w).exists()).toBe(true);
    const other = vi.fn();
    const target = document.createElement('button');
    target.addEventListener('click', other);
    document.body.append(target);
    target.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
    await w.vm.$nextTick();
    expect(popup(w).exists()).toBe(false);
    target.click();
    expect(other).not.toHaveBeenCalled();
  });

  it('closes on a scroll outside the popup, but not on a scroll inside it', async () => {
    const w = await setup();
    items(w)[0]!.element.dispatchEvent(new Event('scroll'));
    await w.vm.$nextTick();
    expect(popup(w).exists()).toBe(true);
    document.body.dispatchEvent(new Event('scroll'));
    await w.vm.$nextTick();
    expect(popup(w).exists()).toBe(false);
  });

  it('follows its anchor on resize instead of closing', async () => {
    const w = await setup();
    const left = (): number => parseFloat(popup(w).attributes('style')!.match(/left: ([\d.]+)px/)![1]!);
    expect(left()).toBe(8);
    anchor(w).getBoundingClientRect = () => ({ left: 300, top: 100, bottom: 140, width: 40 }) as DOMRect;
    window.dispatchEvent(new Event('resize'));
    await w.vm.$nextTick();
    expect(popup(w).exists()).toBe(true);
    expect(left()).toBe(320);
  });

  it('closes when focus moves to something outside it, but not between its own controls or to nothing', async () => {
    const w = await setup();
    const outside = document.createElement('button');
    document.body.append(outside);
    const field = w.find('[data-field]');
    await field.trigger('focusout', { relatedTarget: items(w)[0]!.element });
    await field.trigger('focusout', { relatedTarget: null });
    expect(popup(w).exists()).toBe(true);
    await field.trigger('focusout', { relatedTarget: outside });
    expect(popup(w).exists()).toBe(false);
  });

  it('removes its document listeners when unmounted', async () => {
    const remove = vi.spyOn(document, 'removeEventListener');
    const w = await setup();
    w.unmount();
    expect(remove).toHaveBeenCalledWith('pointerdown', expect.any(Function), true);
    remove.mockRestore();
  });
});
