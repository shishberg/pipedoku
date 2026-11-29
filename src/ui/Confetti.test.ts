import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import Confetti from './Confetti.vue';

describe('Confetti', () => {
  it('shows nothing until a burst is triggered', () => {
    const wrapper = mount(Confetti, { props: { burst: 0 } });
    expect(wrapper.findAll('[data-piece]')).toHaveLength(0);
    expect(wrapper.attributes('aria-hidden')).toBe('true');
  });

  it('throws the requested number of pieces', async () => {
    const wrapper = mount(Confetti, { props: { burst: 0, count: 12 } });
    await wrapper.setProps({ burst: 1 });
    expect(wrapper.findAll('[data-piece]')).toHaveLength(12);
  });

  it('replaces the pieces on the next burst so the animation restarts', async () => {
    const wrapper = mount(Confetti, { props: { burst: 1, count: 5 } });
    const first = wrapper.findAll('[data-piece]').map((p) => p.element);
    await wrapper.setProps({ burst: 2 });
    const second = wrapper.findAll('[data-piece]').map((p) => p.element);
    expect(second).toHaveLength(5);
    expect(second.some((el) => first.includes(el))).toBe(false);
  });

  it('lays pieces out the same way every time', () => {
    const style = () => mount(Confetti, { props: { burst: 1, count: 3 } }).findAll('[data-piece]').map((p) => p.attributes('style'));
    expect(style()).toEqual(style());
  });

  it('starts where it is told', () => {
    const wrapper = mount(Confetti, { props: { burst: 1, x: '30%', y: '10px' } });
    expect(wrapper.attributes('style')).toContain('--x: 30%');
    expect(wrapper.attributes('style')).toContain('--y: 10px');
  });
});
