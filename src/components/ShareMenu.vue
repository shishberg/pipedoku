<script setup lang="ts">
/** The share link button and its menu: copy the link to the starting puzzle, or to the board as it is now. */
import { IconButton } from '../ui/index.ts';
import { onBeforeUnmount, ref, watch } from 'vue';
import { usePopupMenu } from './popup';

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
const fieldEl = ref<HTMLInputElement | null>(null);
const copied = ref(false);
/** The link to copy by hand, set when the clipboard is not available. */
const manualUrl = ref<string | null>(null);
let timer: ReturnType<typeof setTimeout> | undefined;
/** Counts closes, so a clipboard write that settles late can tell the menu it was chosen in has gone. */
let session = 0;

const { el: popupEl, open, style, show, close, reflow, onKeydown, onFocusOut } = usePopupMenu({
  anchor: () => button.value?.$el ?? null,
  within: () => root.value,
  // With the link shown, Tab is how the field is reached from the items.
  closeOnTab: () => manualUrl.value === null,
  onClose: () => {
    manualUrl.value = null;
    session++;
  },
});

function toggle(): void {
  if (props.disabled) return;
  if (open.value) close();
  else void show();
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
    close(true);
    return;
  }
  const chosenIn = session;
  try {
    if (!navigator.clipboard) throw new Error('no clipboard');
    await navigator.clipboard.writeText(url);
  } catch {
    if (session !== chosenIn) return;
    manualUrl.value = url;
    await reflow();
    fieldEl.value?.focus({ preventScroll: true });
    fieldEl.value?.select();
    return;
  }
  if (session === chosenIn) close(true);
  showCopied();
}

watch(
  () => props.disabled,
  (off) => {
    if (off) close();
  },
);
onBeforeUnmount(() => clearTimeout(timer));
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
    <div v-if="open" ref="popupEl" class="popup share-popup" :style="style" @keydown="onKeydown" @focusout="onFocusOut" @contextmenu.prevent>
      <div class="menu" role="menu" aria-label="Share link">
        <button v-for="item in ITEMS" :key="item.kind" type="button" role="menuitem" class="popup-item item" :data-share-item="item.kind" tabindex="-1" @click="choose(item.kind)">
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
.share-popup {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: max-content;
}
.menu {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.item {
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
