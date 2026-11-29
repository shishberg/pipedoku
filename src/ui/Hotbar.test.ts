import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import Hotbar from './Hotbar.vue';

const setup = (selected: number | null = null) =>
  mount(Hotbar, {
    props: { items: ['a', 'b', 'c'], selected, label: 'Tiles' },
    slots: { item: '<template #item="{ item }"><i>{{ item }}</i></template>' },
  });

describe('Hotbar', () => {
  it('renders one slot per item with the slot content', () => {
    const w = setup();
    expect(w.findAll('[data-slot]').map((s) => s.text())).toEqual(['a', 'b', 'c']);
  });

  it('marks only the selected slot as pressed', () => {
    const w = setup(1);
    expect(w.findAll('[data-slot]').map((s) => s.attributes('aria-pressed'))).toEqual(['false', 'true', 'false']);
  });

  it('reports activation and pointer presses with the slot index', async () => {
    const w = setup();
    await w.findAll('[data-slot]')[2]!.trigger('click');
    await w.findAll('[data-slot]')[1]!.trigger('pointerdown');
    expect(w.emitted('activate')).toEqual([[2]]);
    expect(w.emitted('press')?.map((a) => a[1])).toEqual([1]);
  });

  it('is a labelled toolbar', () => {
    expect(setup().attributes('aria-label')).toBe('Tiles');
  });

  it('moves a slot with its item when the items are reordered, so focus follows the item', async () => {
    const w = setup();
    const b = w.findAll('[data-slot]')[1]!.element;
    await w.setProps({ items: ['c', 'b', 'a'] });
    expect(w.findAll('[data-slot]').map((s) => s.text())).toEqual(['c', 'b', 'a']);
    expect(w.findAll('[data-slot]')[1]!.element).toBe(b);
    const a = w.findAll('[data-slot]')[2]!.element;
    await w.setProps({ items: ['a', 'b', 'c'] });
    expect(w.findAll('[data-slot]')[0]!.element).toBe(a);
  });

  it('still renders repeated items', () => {
    const w = mount(Hotbar, { props: { items: ['a', 'a'], selected: null, label: 'Tiles' }, slots: { item: '<template #item="{ item }"><i>{{ item }}</i></template>' } });
    expect(w.findAll('[data-slot]')).toHaveLength(2);
  });
});
