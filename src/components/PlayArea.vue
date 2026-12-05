<script setup lang="ts">
/** One game's board and hotbar, plus the tile that follows the pointer while dragging. */
import { Confetti, Hotbar, injectLayout } from '../ui/index.ts';
import { computed, onMounted, onUnmounted, ref, useId } from 'vue';
import type { Game } from '../game/game';
import BoardView from './BoardView.vue';
import DraftArt from './DraftArt.vue';
import HatchPattern from './HatchPattern.vue';
import Stage from './Stage.vue';
import TileArt from './TileArt.vue';
import { CELL, cellOrigin } from './boardGeometry';
import { usePlacement } from './placement';
import { useWin } from './useWin';

const hatchId = `${useId()}-hatch`;
const props = defineProps<{ game: Game }>();
const emit = defineEmits<{ solved: []; celebrate: [] }>();
const layout = injectLayout();
const boardEl = ref<HTMLElement | null>(null);
const side = computed(() => layout.value === 'row');
const { tiles, columns, selected, placing, preview, toggle, deselect, pressSlot, pressCell } = usePlacement(props.game, layout, boardEl);
const { win, burst } = useWin(props.game, { onSolved: () => emit('solved'), onCelebrate: () => emit('celebrate') });

const onKey = (e: KeyboardEvent): void => {
  if (e.key === 'Escape') deselect();
};
onMounted(() => document.addEventListener('keydown', onKey));
onUnmounted(() => document.removeEventListener('keydown', onKey));
</script>

<template>
  <Stage :style="{ '--hotbar-rows': Math.ceil(tiles.length / columns), '--hotbar-columns': side ? columns : undefined }">
    <template #board>
      <div ref="boardEl" class="board">
        <BoardView :game="game" :tiles="tiles" :placing="placing" :win="win" @press="pressCell" />
        <Confetti :burst="burst" />
      </div>
    </template>
    <template #below>
      <Hotbar :items="tiles" :selected="selected" label="Tiles" @press="pressSlot" @activate="toggle">
        <template #item="{ item }">
          <svg viewBox="0 0 100 100" aria-hidden="true"><TileArt :tile="item" /></svg>
        </template>
      </Hotbar>
    </template>
  </Stage>
  <div
    v-if="preview"
    class="preview"
    data-drag-preview
    :style="{ left: `${preview.px}px`, top: `${preview.py}px`, width: `${preview.size}px`, height: `${preview.size}px` }"
  >
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <template v-if="preview.kind === 'draft'">
        <defs><HatchPattern :id="hatchId" /></defs>
        <rect width="100" height="100" rx="10" class="draft-bg" />
        <DraftArt :mask="preview.mask" :origin="cellOrigin(preview.from, game.puzzle.size)" :span="game.puzzle.size * CELL" :hatch="hatchId" />
      </template>
      <TileArt v-else :tile="preview.tile" />
    </svg>
  </div>
</template>

<style scoped>
.board {
  position: relative;
  width: var(--board, min(100%, 560px));
  flex: none;
}
.preview {
  position: fixed;
  z-index: 10;
  transform: translate(-50%, -50%) scale(1.15);
  pointer-events: none;
  filter: drop-shadow(0 4px 0 var(--ink));
}
.draft-bg {
  fill: var(--cell-bg);
}
.preview svg {
  display: block;
  width: 100%;
  height: 100%;
}
</style>
