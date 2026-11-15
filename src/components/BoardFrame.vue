<template>
  <div class="frame"><slot /></div>
</template>

<style scoped>
.frame {
  width: var(--board, min(100%, 560px));
  background: var(--strip-bg);
  border: var(--border-width) solid var(--ink);
  border-radius: var(--radius-l);
  box-shadow: var(--shadow-big);
  overflow: hidden;
  line-height: 0;
  touch-action: manipulation;
}
</style>
