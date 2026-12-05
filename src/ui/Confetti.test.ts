import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import Confetti from './Confetti.vue';

describe('Confetti', () => {
  it('shows nothing until a burst is triggered', () => {
    const wrapper = mount(Confetti, { props: { burst: 0 } });
    expect(wrapper.findAll('[data-piece]')).toHaveLength(0);
    expect(wrapper.attributes('aria-hidden')).toBe('true');
  });

  it('throws a burst of pieces when triggered', async () => {
    const wrapper = mount(Confetti, { props: { burst: 0 } });
    await wrapper.setProps({ burst: 1 });
    expect(wrapper.findAll('[data-piece]')).toHaveLength(40);
  });

  it('replaces the pieces on the next burst so the animation restarts', async () => {
    const wrapper = mount(Confetti, { props: { burst: 1 } });
    const first = wrapper.findAll('[data-piece]').map((p) => p.element);
    await wrapper.setProps({ burst: 2 });
    const second = wrapper.findAll('[data-piece]').map((p) => p.element);
    expect(second).toHaveLength(first.length);
    expect(second.some((el) => first.includes(el))).toBe(false);
  });

  it('lays pieces out the same way every time', () => {
    const style = () => mount(Confetti, { props: { burst: 1 } }).findAll('[data-piece]').map((p) => p.attributes('style'));
    expect(style()).toEqual(style());
  });
});
