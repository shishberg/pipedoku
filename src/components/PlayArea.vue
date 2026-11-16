<script setup lang="ts">
/** One game's board and hotbar, plus the tile that follows the pointer while dragging. */
import { Confetti, Hotbar } from '@shishberg/ui';
import { onMounted, onUnmounted } from 'vue';
import type { Game } from '../game/game';
import BoardView from './BoardView.vue';
import Stage from './Stage.vue';
import TileArt from './TileArt.vue';
import { usePlacement } from './placement';
import { useWin } from './useWin';

const props = defineProps<{ game: Game }>();
const emit = defineEmits<{ solved: []; celebrate: [] }>();
const { tiles, selected, armed, preview, hover, blocked, toggle, deselect, pressSlot, pressCell } = usePlacement(props.game);
const { win, burst } = useWin(props.game, { onSolved: () => emit('solved'), onCelebrate: () => emit('celebrate') });

const onKey = (e: KeyboardEvent): void => {
  if (e.key === 'Escape') deselect();
};
onMounted(() => document.addEventListener('keydown', onKey));
onUnmounted(() => document.removeEventListener('keydown', onKey));
</script>

<template>
  <Stage>
    <template #board>
      <div class="board">
        <BoardView :game="game" :tiles="tiles" :armed="armed" :hover="hover" :blocked="blocked" :win="win" @press="pressCell" />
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
    <svg viewBox="0 0 100 100" aria-hidden="true"><TileArt :tile="preview.tile" :draft="preview.draft" /></svg>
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
.preview svg {
  display: block;
  width: 100%;
  height: 100%;
}
</style>
