import { computed, onScopeDispose, ref, type Ref } from 'vue';
import type { Layout } from '../ui/index.ts';

/** The smallest slot that is comfortable to tap; a column that would make slots smaller than this splits in two. */
const MIN_SLOT = 40;
const MAX_SLOT = 76;
/** Room kept free of the side hotbar's column, in rem. */
const ALLOWANCE_REM = 2.5;

interface View {
  side: boolean;
  slots: number;
  width: number;
  height: number;
  /** The root font size, in px. */
  rem: number;
  /** `--border-width`, in px. */
  border: number;
}

export interface HotbarGeometry {
  columns: 1 | 2;
  /** The custom properties `Hotbar` reads, for the element that contains it. */
  vars: Record<string, string | number>;
}

/**
 * The hotbar's column count and sizes. The gap between slots, which is also the hotbar's padding, is `clamp(2px, 1.2vw, 8px)`.
 * Beside the board, slots share the window height less the allowance, the hotbar's borders and its gaps. One column is used
 * unless that makes slots smaller than `MIN_SLOT`; then two. Under the board the hotbar is a row, so 1.
 */
export function hotbarGeometry({ side, slots, width, height, rem, border }: View): HotbarGeometry {
  const gap = Math.min(8, Math.max(2, width * 0.012));
  const slotSize = (rows: number): number => (height - ALLOWANCE_REM * rem - 2 * border - (rows + 1) * gap) / rows;
  const columns = side && slots > 1 && slotSize(slots) < MIN_SLOT ? 2 : 1;
  const vars: HotbarGeometry['vars'] = { '--hotbar-gap': `${gap}px` };
  if (side) {
    const max = Math.max(0, Math.min(MAX_SLOT, slotSize(Math.ceil(slots / columns))));
    Object.assign(vars, { '--hotbar-columns': columns, '--slot-max': `${max}px`, '--slot-min': `${Math.min(MIN_SLOT, max)}px` });
  }
  return { columns, vars };
}

/** The hotbar's geometry for the current window, following resizes and orientation changes. The only place that decides it. */
export function useHotbarGeometry(layout: Readonly<Ref<Layout>>, slots: Readonly<Ref<number>>): Readonly<Ref<HotbarGeometry>> {
  const size = ref({ width: window.innerWidth, height: window.innerHeight });
  const update = (): void => void (size.value = { width: window.innerWidth, height: window.innerHeight });
  window.addEventListener('resize', update);
  onScopeDispose(() => window.removeEventListener('resize', update));
  return computed(() => {
    const root = getComputedStyle(document.documentElement);
    const rem = parseFloat(root.fontSize) || 16;
    const border = parseFloat(root.getPropertyValue('--border-width')) || 0;
    return hotbarGeometry({ side: layout.value === 'row', slots: slots.value, rem, border, ...size.value });
  });
}
