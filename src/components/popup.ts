import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { swallowNextClick } from './pointerGesture';
import './popup.css';

interface PopupAnchor {
  left: number;
  top: number;
  bottom: number;
  width: number;
}

const GAP = 6;
const MARGIN = 8;

/**
 * Viewport position for a popup next to an anchor: below it and centred on it, or above it when there is no room below,
 * and always inside the viewport with `MARGIN` px to spare.
 */
export function placePopup(
  anchor: PopupAnchor,
  size: { width: number; height: number },
  viewport: { width: number; height: number },
): { left: number; top: number } {
  const left = Math.max(MARGIN, Math.min(anchor.left + anchor.width / 2 - size.width / 2, viewport.width - size.width - MARGIN));
  let top = anchor.bottom + GAP;
  if (top + size.height > viewport.height - MARGIN) top = anchor.top - GAP - size.height;
  return { left, top: Math.max(MARGIN, Math.min(top, viewport.height - size.height - MARGIN)) };
}

interface PopupMenuOptions {
  /** The element the popup hangs from. It is also where focus returns when the popup closes with `refocus`. */
  anchor: () => HTMLElement | null;
  /** A press inside this element does not dismiss the popup. Defaults to the popup. */
  within?: () => Element | null;
  /** Whether Tab closes the popup. The share menu keeps Tab for moving between its items and its copy field. */
  closeOnTab?: () => boolean;
  /** Runs after the popup closes, for state the caller keeps beside it. */
  onClose?: () => void;
}

const ITEM = '[role="menuitem"]';

/**
 * The behaviour of a menu popup: placed against its anchor, hidden until measured, focus on open, arrow keys, Escape and Tab,
 * and dismissal by an outside press, a scroll or focus leaving. Bind `el`, `style`, `onKeydown` and `onFocusOut` on the popup
 * element, give it the `popup` class and its items the `popup-item` class.
 */
export function usePopupMenu(options: PopupMenuOptions) {
  const el = ref<HTMLElement | null>(null);
  const open = ref(false);
  const pos = ref<{ left: number; top: number } | null>(null);

  const items = (): HTMLElement[] => [...(el.value?.querySelectorAll<HTMLElement>(ITEM) ?? [])];

  /** Below the anchor, or above it when there is no room, inside the viewport. */
  function place(): void {
    const anchor = options.anchor()?.getBoundingClientRect();
    if (!anchor || !el.value) return;
    const { width, height } = el.value.getBoundingClientRect();
    pos.value = placePopup(anchor, { width, height }, { width: document.documentElement.clientWidth, height: window.innerHeight });
  }

  /** Hidden at the anchor until measured, because a hidden element cannot take focus yet. */
  const style = computed((): Record<string, string> => {
    if (!open.value) return {};
    if (pos.value !== null) return { left: `${pos.value.left}px`, top: `${pos.value.top}px` };
    const anchor = options.anchor()?.getBoundingClientRect();
    return { left: `${anchor?.left ?? 0}px`, top: `${anchor?.bottom ?? 0}px`, visibility: 'hidden' };
  });

  /** Waits for the popup to render, places it, and waits for the placement to render. Call it again when the popup's content changes size. */
  async function reflow(): Promise<void> {
    await nextTick();
    place();
    await nextTick();
  }

  /** Opens the popup and focuses the item `pick` chooses from the items in order, or the first. */
  async function show(pick?: (items: HTMLElement[]) => HTMLElement | undefined): Promise<void> {
    pos.value = null;
    open.value = true;
    await reflow();
    const all = items();
    (pick?.(all) ?? all[0])?.focus({ preventScroll: true });
  }

  function close(refocus = false): void {
    if (!open.value) return;
    open.value = false;
    pos.value = null;
    if (refocus) options.anchor()?.focus({ preventScroll: true });
    options.onClose?.();
  }

  function onKeydown(e: KeyboardEvent): void {
    const all = items();
    const at = all.indexOf(e.target as HTMLElement);
    // Only the items navigate. A field inside the popup keeps its own arrow, Home and End keys.
    if (at < 0 && e.key !== 'Escape' && e.key !== 'Tab') return;
    const go = (i: number): void => {
      e.preventDefault();
      all[(i + all.length) % all.length]?.focus();
    };
    switch (e.key) {
      case 'ArrowDown':
      case 'ArrowRight':
        return go(at + 1);
      case 'ArrowUp':
      case 'ArrowLeft':
        return go(at - 1);
      case 'Home':
        return go(0);
      case 'End':
        return go(all.length - 1);
      case 'Escape':
        e.preventDefault();
        e.stopPropagation(); // the hotbar's document-level Escape would also drop the armed tile
        return close(true);
      case 'Tab':
        if (options.closeOnTab?.() ?? true) close(true);
    }
  }

  /** Focus that moves out of the popup closes it. A null target is a click on something unfocusable, which the press handler covers. */
  function onFocusOut(e: FocusEvent): void {
    const next = e.relatedTarget as Node | null;
    if (next !== null && !el.value?.contains(next)) close();
  }

  function onDocPointerDown(e: Event): void {
    if ((options.within?.() ?? el.value)?.contains(e.target as Node)) return;
    close();
    // The press only dismisses the popup: the click it leads to must not reach whatever is underneath.
    if ((e as PointerEvent).button === 0) swallowNextClick();
  }
  const onScroll = (e: Event): void => {
    if (!el.value?.contains(e.target as Node)) close();
  };

  function listen(): void {
    document.addEventListener('pointerdown', onDocPointerDown, true);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', onScroll, true);
  }
  function stopListening(): void {
    document.removeEventListener('pointerdown', onDocPointerDown, true);
    window.removeEventListener('resize', place);
    window.removeEventListener('scroll', onScroll, true);
  }
  watch(open, (isOpen) => (isOpen ? listen() : stopListening()));
  onBeforeUnmount(stopListening);

  return { el, open, style, show, close, reflow, onKeydown, onFocusOut };
}
