import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import App from './App.vue';
import { TIER_IDS } from './engine/tiers';

describe('App', () => {
  it('shows the title and the four tiers, with the first selected', () => {
    const wrapper = mount(App);
    expect(wrapper.find('h1').text()).toBe('Pipedoku');
    const tiers = wrapper.findAll('[data-value]');
    expect(tiers.map((t) => t.text())).toEqual([
      'Easy',
      'Medium',
      'Hard',
      'Expert',
    ]);
    expect(tiers.map((t) => t.attributes('aria-pressed'))).toEqual([
      'true',
      'false',
      'false',
      'false',
    ]);
  });

  it('highlights the tier that is clicked', async () => {
    const wrapper = mount(App);
    await wrapper.findAll('[data-value]')[3]!.trigger('click');
    const pressed = wrapper
      .findAll('[data-value]')
      .map((t) => t.attributes('aria-pressed'));
    expect(pressed).toEqual(['false', 'false', 'false', 'true']);
  });

  it('names the difficulty group and builds it from the engine tiers', () => {
    const wrapper = mount(App);
    expect(wrapper.find('[role="group"]').attributes('aria-label')).toBe(
      'Difficulty',
    );
    expect(wrapper.findAll('[data-value]').map((t) => t.attributes('data-value'))).toEqual(
      [...TIER_IDS],
    );
  });

  it('has a theme toggle', () => {
    const wrapper = mount(App);
    expect(wrapper.find('[data-theme-toggle]').exists()).toBe(true);
  });
});
