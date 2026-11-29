import vue from '@vitejs/plugin-vue';
import { themeInit } from './src/ui/vite.ts';
import { defineConfig } from 'vite';

// `base` is left at '/'. Pass `--base=/<path>/` to `vite build` to serve from a subpath.
export default defineConfig({
  plugins: [vue(), themeInit()],
});
