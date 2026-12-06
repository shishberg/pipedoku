import { createApp } from 'vue';
import App from './App.vue';
import { browserStore } from './game/storage';
import './components/board.css';

const dev = import.meta.env.DEV && import.meta.env.MODE === 'development';
// Development only: `?nightmare` unlocks Nightmare without solving Expert.
if (dev && new URLSearchParams(location.search).has('nightmare')) browserStore().unlockNightmare();
const props = dev ? { today: (await import('./devDate')).devDate() } : {};
createApp(App, props).mount('#app');
