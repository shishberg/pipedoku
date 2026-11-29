<script setup lang="ts">
/** An icon button that needs a second press within `timeout` ms to confirm. The first press arms it. */
import { onUnmounted, ref } from 'vue';
import IconButton from './IconButton.vue';

const props = withDefaults(defineProps<{ label: string; armedLabel?: string; timeout?: number }>(), {
  armedLabel: undefined,
  timeout: 3000,
});
const emit = defineEmits<{ confirm: [] }>();

const armed = ref(false);
let timer: ReturnType<typeof setTimeout> | undefined;

function disarm(): void {
  clearTimeout(timer);
  armed.value = false;
}

function press(): void {
  if (armed.value) {
    disarm();
    emit('confirm');
    return;
  }
  armed.value = true;
  timer = setTimeout(disarm, props.timeout);
}

onUnmounted(() => clearTimeout(timer));
</script>

<template>
  <IconButton class="confirm" :class="{ armed }" :data-armed="armed" :label="armed ? (armedLabel ?? label) : label" @click="press">
    <slot />
  </IconButton>
</template>

<style scoped>
.icon-button.confirm.armed,
.icon-button.confirm.armed:hover {
  background: var(--danger);
  color: #fff;
  animation: wiggle 400ms ease-in-out;
}

@keyframes wiggle {
  20% {
    transform: rotate(-12deg);
  }
  50% {
    transform: rotate(10deg);
  }
  80% {
    transform: rotate(-6deg);
  }
}
</style>
