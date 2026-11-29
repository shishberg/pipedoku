import { inject, onScopeDispose, provide, readonly, ref, type InjectionKey, type Ref } from 'vue';

/**
 * Viewports where the shell puts the header beside the content: a landscape phone (up to 520px tall), or a wide
 * screen (at least 3:2 and 900px wide) up to 900px tall, such as a laptop. Beside the content the board is limited
 * by the viewport's height and by its width less the header and hotbar columns; above it, by the height less the
 * header and hotbar rows, which is already near full size once the viewport is more than 900px tall. The only copy of this query.
 */
export const SIDE_HEADER =
  '(orientation: landscape) and (max-height: 520px), (min-aspect-ratio: 3/2) and (min-width: 900px) and (max-height: 900px)';

export type Layout = 'row' | 'column';

const LAYOUT: InjectionKey<Readonly<Ref<Layout>>> = Symbol('layout');

/** Tracks whether the header goes beside the content: `row` when it does, otherwise `column`. */
export function useLayout(): Readonly<Ref<Layout>> {
  const query = typeof matchMedia === 'function' ? matchMedia(SIDE_HEADER) : null;
  const layout = ref<Layout>(query?.matches ? 'row' : 'column');
  if (query) {
    const update = (): void => void (layout.value = query.matches ? 'row' : 'column');
    query.addEventListener('change', update);
    onScopeDispose(() => query.removeEventListener('change', update));
  }
  return readonly(layout);
}

/** Tracks the layout for the shell and shares it with everything inside. Styles read it from the shell's `data-layout`. */
export function provideLayout(): Readonly<Ref<Layout>> {
  const layout = useLayout();
  provide(LAYOUT, layout);
  return layout;
}

/** The enclosing shell's layout, or a fresh tracker outside one. */
export const injectLayout = (): Readonly<Ref<Layout>> => inject(LAYOUT, useLayout, true);
