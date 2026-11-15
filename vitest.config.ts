import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'engine',
          environment: 'node',
          include: ['src/engine/**/*.test.ts'],
        },
      },
      {
        plugins: [vue()],
        test: {
          name: 'app',
          setupFiles: ['src/test-setup.ts'],
          environment: 'happy-dom',
          include: ['src/**/*.test.ts'],
          exclude: ['src/engine/**'],
        },
      },
      '../../packages/ui',
    ],
  },
});
