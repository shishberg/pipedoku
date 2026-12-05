import { createApp } from 'vue';
import App from './App.vue';
import './components/board.css';

const props = import.meta.env.DEV && import.meta.env.MODE === 'development' ? { today: (await import('./devDate')).devDate() } : {};
createApp(App, props).mount('#app');
