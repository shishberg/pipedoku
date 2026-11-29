import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AppShell from './AppShell.vue';
import { SIDE_HEADER } from './layout';

afterEach(() => vi.unstubAllGlobals());

function stubMedia(matches: boolean) {
  const listeners = new Set<() => void>();
  const query = { matches, addEventListener: (_: string, l: () => void) => listeners.add(l), removeEventListener: (_: string, l: () => void) => listeners.delete(l) };
  const asked: string[] = [];
  vi.stubGlobal('matchMedia', (q: string) => (asked.push(q), query));
  return {
    asked,
    set(next: boolean) {
      query.matches = next;
      listeners.forEach((l) => l());
    },
  };
}

describe('AppShell layout', () => {
  it('exposes the side-header query as data-layout and follows changes', async () => {
    const media = stubMedia(false);
    const wrapper = mount(AppShell, { props: { title: 'T' } });
    expect(media.asked).toContain(SIDE_HEADER);
    expect(wrapper.find('.shell').attributes('data-layout')).toBe('column');
    media.set(true);
    await wrapper.vm.$nextTick();
    expect(wrapper.find('.shell').attributes('data-layout')).toBe('row');
  });
});
