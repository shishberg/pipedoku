<script setup lang="ts">
/**
 * A chunky confetti burst from the centre of its positioned parent, which it fills. It plays each time `burst` changes to a new non-zero value.
 * Pieces are laid out from their index, so a burst is the same every time. Reduced motion shows nothing.
 */
defineProps<{ burst: number }>();

const COUNT = 40;
/** How far the pieces fly, in px. */
const SPREAD = 150;
const COLOURS = ['var(--pipe-coral)', 'var(--pipe-teal)', 'var(--pipe-blue)', 'var(--pipe-violet)', 'var(--accent)'];
const GOLDEN = 0.618034;
const frac = (n: number): number => n - Math.floor(n);

const pieces = Array.from({ length: COUNT }, (_, i) => {
  const angle = (i / COUNT) * Math.PI * 2 + frac(i * GOLDEN) * 0.6;
  const reach = SPREAD * (0.45 + 0.55 * frac(i * 0.7548));
  const size = 9 + Math.round(frac(i * 0.5698) * 8);
  return {
    key: i,
    style: {
      '--dx': `${Math.round(Math.cos(angle) * reach)}px`,
      '--dy': `${Math.round(Math.sin(angle) * reach * 0.8 - SPREAD * 0.15)}px`,
      '--turn': `${Math.round((frac(i * 0.3247) - 0.5) * 900)}deg`,
      '--delay': `${Math.round(frac(i * 0.4142) * 120)}ms`,
      '--size': `${size}px`,
      '--colour': COLOURS[i % COLOURS.length],
      '--radius': i % 3 === 0 ? '50%' : '3px',
    },
  };
});
</script>

<template>
  <div class="confetti" aria-hidden="true">
    <template v-if="burst !== 0">
      <span v-for="p in pieces" :key="`${burst}:${p.key}`" class="piece" data-piece :style="p.style" />
    </template>
  </div>
</template>

<style scoped>
.confetti {
  position: absolute;
  inset: 0;
  overflow: visible;
  pointer-events: none;
  z-index: 5;
}

.piece {
  position: absolute;
  left: 50%;
  top: 50%;
  width: var(--size);
  height: var(--size);
  margin: calc(var(--size) / -2) 0 0 calc(var(--size) / -2);
  background: var(--colour);
  border: 2.5px solid var(--ink);
  border-radius: var(--radius);
  box-shadow: 0 2px 0 0 var(--ink);
  animation: burst 1.3s cubic-bezier(0.2, 0.7, 0.3, 1) var(--delay) both;
}

@keyframes burst {
  0% {
    transform: translate(0, 0) scale(0) rotate(0deg);
    opacity: 1;
  }
  12% {
    transform: translate(calc(var(--dx) * 0.2), calc(var(--dy) * 0.2)) scale(1.2) rotate(calc(var(--turn) * 0.1));
  }
  55% {
    transform: translate(var(--dx), var(--dy)) scale(1) rotate(calc(var(--turn) * 0.6));
    opacity: 1;
  }
  100% {
    transform: translate(calc(var(--dx) * 1.1), calc(var(--dy) + 110px)) scale(0.8) rotate(var(--turn));
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .piece {
    display: none;
  }
}
</style>
