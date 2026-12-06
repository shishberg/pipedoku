import { createApp } from 'vue';
import App from './App.vue';
import { browserStore } from './game/storage';
import './components/board.css';

const dev = import.meta.env.DEV && import.meta.env.MODE === 'development';
// Development only: `?nightmare` unlocks Nightmare without solving Expert.
if (dev && new URLSearchParams(location.search).has('nightmare')) browserStore().unlockNightmare();
const today = dev ? (await import('./devDate')).devDate() : undefined;
createApp(App, { today }).mount('#app');
// Development only: a Solution button in the date bar shows the solution of the puzzle on screen, and a Reset button clears saved state.
if (dev) {
  const { installSolutionToggle } = await import('./devSolution');
  installSolutionToggle({ root: document.getElementById('app')!, bar: document.querySelector<HTMLElement>('[data-dev-date]')!, date: today!, store: browserStore() });
  const { installResetButton } = await import('./devReset');
  const storage = (() => {
    try {
      return window.localStorage;
    } catch {
      return null;
    }
  })();
  installResetButton({ bar: document.querySelector<HTMLElement>('[data-dev-date]')!, storage, reload: () => location.reload() });
}
