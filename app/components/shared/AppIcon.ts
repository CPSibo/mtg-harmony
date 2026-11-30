import { h, type Component, type FunctionalComponent } from 'vue';

/**
 * A Lucide icon (#304): a span with the icon's class from `icons.css`, drawn
 * in the text color. Functional, so it costs no component instance. Size and
 * color it with classes (`size-5`, `text-primary`). A component in place of a
 * name renders that component, as Nuxt UI's icon does.
 *
 * Nuxt UI's own components render this too: vite.config.ts points their
 * `Icon.vue` here, so they need no Iconify runtime.
 */
const AppIcon: FunctionalComponent<{
  name: string | Component;
  // Nuxt UI passes these to its icon. Declared so they don't land on the span.
  mode?: string;
  size?: string | number;
  customize?: unknown;
}> = (props) =>
  typeof props.name === 'string'
    ? h('span', { class: props.name, 'aria-hidden': 'true' })
    : h(props.name);

AppIcon.props = ['name', 'mode', 'size', 'customize'];

export default AppIcon;
