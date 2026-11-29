import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import SegmentedButtons from './SegmentedButtons.vue';

const options = [
  { value: 'easy', label: 'Easy' },
  { value: 'medium', label: 'Medium' },
  { value: 'hard', label: 'Hard' },
];

describe('SegmentedButtons', () => {
  it('marks only the selected option as pressed', () => {
    const wrapper = mount(SegmentedButtons, {
      props: { options, label: 'Difficulty', modelValue: 'medium' },
    });
    const pressed = wrapper
      .findAll('button')
      .map((b) => b.attributes('aria-pressed'));
    expect(pressed).toEqual(['false', 'true', 'false']);
  });

  it('marks no option as pressed when modelValue is null, and still emits clicks', async () => {
    const wrapper = mount(SegmentedButtons, {
      props: { options, label: 'Difficulty', modelValue: null },
    });
    expect(wrapper.findAll('button').map((b) => b.attributes('aria-pressed'))).toEqual(['false', 'false', 'false']);
    expect(wrapper.findAll('button').some((b) => b.classes('selected'))).toBe(false);
    await wrapper.findAll('button')[1]!.trigger('click');
    expect(wrapper.emitted('update:modelValue')).toEqual([['medium']]);
  });

  it('emits the value of the clicked option', async () => {
    const wrapper = mount(SegmentedButtons, {
      props: { options, label: 'Difficulty', modelValue: 'easy' },
    });
    await wrapper.findAll('button')[2]!.trigger('click');
    expect(wrapper.emitted('update:modelValue')).toEqual([['hard']]);
  });

  it('moves the selection when the parent updates modelValue', async () => {
    const wrapper = mount(SegmentedButtons, {
      props: { options, label: 'Difficulty', modelValue: 'easy' },
    });
    await wrapper.setProps({ modelValue: 'hard' });
    const pressed = wrapper
      .findAll('button')
      .map((b) => b.attributes('aria-pressed'));
    expect(pressed).toEqual(['false', 'false', 'true']);
  });

  it('renders each label', () => {
    const wrapper = mount(SegmentedButtons, {
      props: { options, label: 'Difficulty', modelValue: 'easy' },
    });
    expect(wrapper.text()).toContain('Easy');
    expect(wrapper.text()).toContain('Hard');
  });

  it('names the group for assistive tech', () => {
    const wrapper = mount(SegmentedButtons, {
      props: { options, label: 'Difficulty', modelValue: 'easy' },
    });
    const group = wrapper.find('[role="group"]');
    expect(group.attributes('aria-label')).toBe('Difficulty');
  });

  it('shows a check badge only on checked options', () => {
    const wrapper = mount(SegmentedButtons, {
      props: { options, label: 'Difficulty', modelValue: 'easy', checked: ['hard'] },
    });
    const badged = wrapper.findAll('button').map((b) => b.find('[data-badge]').exists());
    expect(badged).toEqual([false, false, true]);
  });
});
