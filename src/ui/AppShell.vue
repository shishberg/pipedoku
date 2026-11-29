<script setup lang="ts">
import { provideLayout } from './layout';

defineProps<{ title: string }>();
const layout = provideLayout();
</script>

<template>
  <div class="shell" :data-layout="layout">
    <header class="bar">
      <h1 class="title">{{ title }}</h1>
      <div class="actions"><slot name="actions" /></div>
      <div v-if="$slots.header" class="row"><slot name="header" /></div>
    </header>
    <main class="main"><slot /></main>
  </div>
</template>

<style scoped>
/* The shell fills the viewport exactly: the header takes its height and the main area gets the rest. */
.shell {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  width: 100%;
  max-width: 40rem;
  height: 100vh;
  height: 100dvh;
  min-height: 34rem;
  margin: 0 auto;
  padding: max(var(--space-4), env(safe-area-inset-top))
    max(var(--space-4), env(safe-area-inset-right))
    max(var(--space-4), env(safe-area-inset-bottom))
    max(var(--space-4), env(safe-area-inset-left));
}

.bar {
  flex: none;
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: center;
  gap: var(--space-3) var(--space-3);
  padding: var(--space-3);
  background: var(--surface);
  border: var(--border-width) solid var(--ink);
  border-radius: var(--radius-l);
  box-shadow: var(--shadow-big);
}

.title {
  margin: 0;
  font-size: clamp(1.75rem, 8vw, 2.5rem);
  font-weight: 700;
  line-height: 1;
  letter-spacing: 0.01em;
  color: var(--pipe-coral);
  -webkit-text-stroke: 2px var(--ink);
  paint-order: stroke fill;
  text-shadow: 0 3px 0 var(--ink);
}

.actions {
  display: flex;
  gap: var(--space-2);
}

.row {
  grid-column: 1 / -1;
  padding-bottom: var(--shadow-offset);
}

.main {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
}

@media (max-height: 720px) and (orientation: portrait) {
  .shell {
    gap: var(--space-3);
    padding-block: max(var(--space-3), env(safe-area-inset-top)) max(var(--space-3), env(safe-area-inset-bottom));
  }
  .bar {
    gap: var(--space-2);
    padding: var(--space-2) var(--space-3);
  }
}

/*
 * Five icon buttons and the title share one row. Below 520 px the buttons and the title shrink with the viewport,
 * and below 360 px the page and bar padding shrink too, so everything fits at 320 px. These rules come after the
 * short-portrait rule above because they set the bar's padding as well.
 */
@media (max-width: 519px) {
  .shell {
    --icon-size: clamp(32px, 9.2vw, var(--tap));
  }
  .title {
    font-size: clamp(1.35rem, 6.6vw, 2.5rem);
  }
  .actions {
    gap: var(--space-1);
  }
  .actions :deep(.icon-button.chunky) {
    width: var(--icon-size);
    height: var(--icon-size);
    min-width: 0;
    min-height: 0;
  }
}

@media (max-width: 359px) {
  .shell {
    padding-inline: max(var(--space-2), env(safe-area-inset-left)) max(var(--space-2), env(safe-area-inset-right));
  }
  .bar {
    column-gap: 6px;
    padding-inline: var(--space-2);
  }
  .actions {
    gap: 2px;
  }
  .actions :deep(.icon-button svg) {
    width: 22px;
    height: 22px;
  }
}

/*
 * The header becomes a column beside the content (see SIDE_HEADER). `--side-header-width` is the one place the
 * column's width is set. An app can cap the shell with `--shell-side-max` so the header, board and hotbar sit
 * together, centred, on a wide viewport.
 */
.shell[data-layout='row'] {
  --side-header-width: clamp(13rem, 32vw, 20rem);
  flex-direction: row;
  align-items: flex-start;
  max-width: var(--shell-side-max, none);
  min-height: 0;
  gap: var(--space-5);
}
.shell[data-layout='row'] .bar {
  width: var(--side-header-width);
  gap: var(--space-2);
  padding: var(--space-2) var(--space-3);
}
/* The column is at most 20 rem wide, too narrow for the title and five icon buttons on one line: the title gets its own row. */
.shell[data-layout='row'] .title {
  grid-column: 1 / -1;
}
.shell[data-layout='row'] .actions {
  gap: 3px;
}
/* Five buttons and four 3 px gaps fill the bar's width less its border and padding (30 px), with 2 px to spare, up to 38 px each. */
.shell[data-layout='row'] .actions :deep(.icon-button.chunky) {
  width: clamp(30px, calc((var(--side-header-width) - 44px) / 5), 38px);
  height: clamp(30px, calc((var(--side-header-width) - 44px) / 5), 38px);
  min-width: 0;
  min-height: 0;
}
.shell[data-layout='row'] .title {
  font-size: 1.75rem;
}
.shell[data-layout='row'] .main {
  align-self: stretch;
  min-width: 0;
}
</style>
