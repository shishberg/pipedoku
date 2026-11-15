import vue from '@vitejs/plugin-vue';
import { themeInit } from '@shishberg/ui/vite';
import { defineConfig } from 'vite';

// `base` is left at '/' for dev and preview. deploy.sh passes --base=/<folder>/.
export default defineConfig({
  plugins: [vue(), themeInit()],
});
