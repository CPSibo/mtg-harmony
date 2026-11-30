import { h, type FunctionalComponent } from 'vue';
import { isMacOS, kbdLabel } from '~/utils/kbd';

/**
 * One key of a shortcut (#309), as Nuxt UI's `UKbd` drew it: `meta` is ⌘ on
 * a Mac and Ctrl elsewhere. Functional, so a menu's shortcuts cost no
 * component instances.
 */
const AppKbd: FunctionalComponent<{ value: string; size?: 'md' | 'lg' }> = (
  props,
) =>
  h(
    'kbd',
    {
      class: [
        'inline-flex items-center justify-center px-1 rounded-sm font-medium font-sans uppercase ring ring-inset ring-accented text-default bg-default',
        props.size === 'lg'
          ? 'h-6 min-w-[24px] text-[12px]'
          : 'h-5 min-w-[20px] text-[11px]',
      ],
    },
    kbdLabel(props.value, macOS),
  );

AppKbd.props = ['value', 'size'];

const macOS = isMacOS();

export default AppKbd;
