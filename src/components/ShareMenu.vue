<script setup lang="ts">
/** The share link button and its menu: copy the link to the starting puzzle, or to the board as it is now. */
import { IconButton } from '../ui/index.ts';
import { nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { placePopup } from './popup';
import { swallowNextClick } from './pointerGesture';

export type ShareKind = 'start' | 'current';

const props = defineProps<{
  /** True while there is no game to share: the button does nothing. */
  disabled?: boolean;
  /** The link for a kind of share, built when it is chosen so it reflects the board at that moment. */
  build: (kind: ShareKind) => string;
}>();

const ITEMS: readonly { kind: ShareKind; label: string }[] = [
  { kind: 'start', label: 'Puzzle' },
  { kind: 'current', label: 'Current board' },
];
const COPIED_MS = 2000;

const root = ref<HTMLElement | null>(null);
const button = ref<{ $el: HTMLElement } | null>(null);
const popupEl = ref<HTMLElement | null>(null);
const fieldEl = ref<HTMLInputElement | null>(null);
const open = ref(false);
const copied = ref(false);
/** The link to copy by hand, set when the clipboard is not available. */
const manualUrl = ref<string | null>(null);
const pos = ref<{ left: number; top: number } | null>(null);
let timer: ReturnType<typeof setTimeout> | undefined;

const buttonEl = (): HTMLElement | null => button.value?.$el ?? null;
const menuButtons = (): HTMLElement[] => [...(popupEl.value?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];

/** Below the button and centred on it, kept inside the viewport. Hidden until measured, because a hidden element cannot take focus yet. */
function place(): void {
  const anchor = buttonEl()?.getBoundingClientRect();
  const el = popupEl.value;
  if (!anchor || !el) return;
  const { width, height } = el.getBoundingClientRect();
  pos.value = placePopup(anchor, { width, height }, { width: document.documentElement.clientWidth, height: window.innerHeight });
}

const style = (): Record<string, string> => {
  if (pos.value !== null) return { left: `${pos.value.left}px`, top: `${pos.value.top}px` };
  const anchor = buttonEl()?.getBoundingClientRect();
  return { left: `${anchor?.left ?? 0}px`, top: `${anchor?.bottom ?? 0}px`, visibility: 'hidden' };
};

async function openMenu(): Promise<void> {
  pos.value = null;
  manualUrl.value = null;
  open.value = true;
  await nextTick();
  place();
  await nextTick();
  menuButtons()[0]?.focus({ preventScroll: true });
}

function closeMenu(refocus = false): void {
  open.value = false;
  manualUrl.value = null;
  pos.value = null;
  if (refocus) buttonEl()?.focus({ preventScroll: true });
}

function toggle(): void {
  if (props.disabled) return;
  if (open.value) closeMenu();
  else void openMenu();
}

function showCopied(): void {
  copied.value = true;
  clearTimeout(timer);
  timer = setTimeout(() => (copied.value = false), COPIED_MS);
}

async function choose(kind: ShareKind): Promise<void> {
  let url: string;
  try {
    url = props.build(kind);
  } catch (e) {
    console.error(e);
    closeMenu(true);
    return;
  }
  try {
    if (!navigator.clipboard) throw new Error('no clipboard');
    await navigator.clipboard.writeText(url);
  } catch {
    manualUrl.value = url;
    await nextTick();
    place();
    await nextTick();
    fieldEl.value?.focus({ preventScroll: true });
    fieldEl.value?.select();
    return;
  }
  closeMenu(true);
  showCopied();
}

function onKeydown(e: KeyboardEvent): void {
  const buttons = menuButtons();
  const at = buttons.indexOf(e.target as HTMLElement);
  // Only the items navigate. The copy field keeps its own arrow, Home and End keys.
  if (at < 0 && e.key !== 'Escape' && e.key !== 'Tab') return;
  const go = (i: number): void => {
    e.preventDefault();
    buttons[(i + buttons.length) % buttons.length]?.focus();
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
      return go(buttons.length - 1);
    case 'Escape':
      e.preventDefault();
      e.stopPropagation();
      return closeMenu(true);
    case 'Tab':
      // With the link shown, Tab is how the field is reached from the items.
      if (manualUrl.value === null) closeMenu(true);
  }
}

/** Focus that moves out of the popup (Tab from the copy field, for one) closes it. A null target is a click on something unfocusable, which the press handler covers. */
function onFocusOut(e: FocusEvent): void {
  const next = e.relatedTarget as Node | null;
  if (next !== null && !popupEl.value?.contains(next)) closeMenu();
}

function onDocPointerDown(e: Event): void {
  if (root.value?.contains(e.target as Node)) return;
  closeMenu();
  // The press only dismisses the menu: the click it leads to must not reach whatever is underneath.
  if ((e as PointerEvent).button === 0) swallowNextClick();
}
const onScroll = (e: Event): void => {
  if (!popupEl.value?.contains(e.target as Node)) closeMenu();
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
watch(
  () => props.disabled,
  (off) => {
    if (off) closeMenu();
  },
);
onBeforeUnmount(() => {
  stopListening();
  clearTimeout(timer);
});
</script>

<template>
  <span ref="root" class="share">
    <IconButton
      ref="button"
      label="Share link"
      data-share
      aria-haspopup="menu"
      :aria-expanded="open"
      :aria-disabled="disabled ? 'true' : undefined"
      :data-copied="copied || undefined"
      @click="toggle"
    >
      <svg v-if="copied" viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 12.5l4.5 4.5 8.5-9.5" /></svg>
      <svg v-else viewBox="0 0 24 24" aria-hidden="true">
        <path d="M15 7h3a5 5 0 0 1 0 10h-3" />
        <path d="M9 17H6A5 5 0 0 1 6 7h3" />
        <path d="M8 12h8" />
      </svg>
    </IconButton>
    <span class="sr" role="status" aria-live="polite">{{ copied ? 'Link copied' : '' }}</span>
    <div v-if="open" ref="popupEl" class="popup" :style="style()" @keydown="onKeydown" @focusout="onFocusOut" @contextmenu.prevent>
      <div class="menu" role="menu" aria-label="Share link">
        <button v-for="item in ITEMS" :key="item.kind" type="button" role="menuitem" class="item" :data-share-item="item.kind" tabindex="-1" @click="choose(item.kind)">
          <svg v-if="item.kind === 'start'" viewBox="0 0 24 24" aria-hidden="true">
            <rect x="4" y="4" width="7" height="7" rx="1.5" />
            <rect x="13" y="4" width="7" height="7" rx="1.5" />
            <rect x="4" y="13" width="7" height="7" rx="1.5" />
            <rect x="13" y="13" width="7" height="7" rx="1.5" />
          </svg>
          <svg v-else viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 20l1-4L16 5l3 3L8 19z" />
            <path d="M14 7l3 3" />
          </svg>
          {{ item.label }}
        </button>
      </div>
      <label v-if="manualUrl !== null" class="manual">
        Copy this link
        <input ref="fieldEl" type="text" readonly :value="manualUrl" data-share-link @focus="fieldEl?.select()" />
      </label>
    </div>
  </span>
</template>

<style scoped>
/* The wrapper takes no box, so the button stays a direct flex item of the top bar's actions. */
.share {
  display: contents;
}
.sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
.popup {
  position: fixed;
  z-index: 20;
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: max-content;
  max-width: calc(100vw - 16px);
  padding: 8px;
  background: var(--surface-2);
  border: var(--border-width) solid var(--ink);
  border-radius: var(--radius);
  box-shadow: var(--shadow-big);
}
.menu {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.item {
  appearance: none;
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  padding: 0 14px 0 10px;
  font: inherit;
  font-weight: 600;
  color: var(--text);
  text-align: left;
  white-space: nowrap;
  background: var(--surface);
  border: 2px solid var(--ink);
  border-radius: 8px;
  box-shadow: 0 3px 0 0 var(--ink);
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}
.item svg {
  width: 20px;
  height: 20px;
  flex: none;
  fill: none;
  stroke: currentColor;
  stroke-width: 2.5;
  stroke-linecap: round;
  stroke-linejoin: round;
}
@media (hover: hover) {
  .item:hover {
    background: var(--cell-done-bg);
  }
}
.item:focus-visible {
  outline: var(--border-width) solid var(--pipe-blue);
  outline-offset: 2px;
}
.manual {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 0.85rem;
  font-weight: 600;
  color: var(--text);
}
.manual input {
  width: min(20rem, calc(100vw - 48px));
  padding: 8px;
  font: inherit;
  font-size: 0.85rem;
  color: var(--text);
  background: var(--surface);
  border: 2px solid var(--ink);
  border-radius: 8px;
}
</style>
