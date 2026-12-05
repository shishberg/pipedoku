import { mount, type VueWrapper } from '@vue/test-utils';
import App from './App.vue';
import { createStore } from './game/storage';
import { memoryBackend } from './game/testing';

type AppProps = InstanceType<typeof App>['$props'];

/** Mounts the app on the document with an empty in-memory store unless `props` give one. The test setup unmounts it after each test. */
export const mountApp = (props: AppProps = {}): VueWrapper => mount(App, { props: { store: createStore(memoryBackend()), ...props }, attachTo: document.body });

/** The click target on side `dir` of `cell`. */
export const hit = (w: VueWrapper, cell: number, dir = 0) => w.find(`[data-hit][data-cell="${cell}"][data-dir="${dir}"]`);

/** The state of each of `cell`'s four walls on the board's art layer. */
export const armsOf = (w: VueWrapper, cell: number) => w.findAll(`[data-art] [data-cell="${cell}"] [data-arm]`).map((a) => a.attributes('data-state'));
