import { ref, type Ref } from 'vue';
import { neighbourCell } from '../engine/board';
import type { Puzzle } from '../engine/puzzle';
import type { Dir } from '../engine/tiles';

/** Roving focus over a board's cells: one cell is the tab stop, and the arrow keys move it across the wrapped edges. */
export function useGridFocus(root: Readonly<Ref<Element | null>>, puzzle: () => Puzzle) {
  /** The one cell that is a tab stop. */
  const focused = ref(0);

  function moveFocus(from: number, dir: Dir): void {
    focused.value = neighbourCell(puzzle(), from, dir);
    root.value?.querySelector<HTMLElement>(`[data-gridcell="${focused.value}"]`)?.focus();
  }

  return { focused, moveFocus };
}
