import { h, type Component, type FunctionalComponent } from 'vue';

/**
 * A Lucide icon (#304): a span with the icon's class from `icons.css`, drawn
 * in the text color. Functional, so it costs no component instance. Size and
 * color it with classes (`size-5`, `text-primary`). A component in place of a
 * name renders that component, such as a mana symbol from `manaIcon`.
 */
const AppIcon: FunctionalComponent<{ name: string | Component }> = (props) =>
  typeof props.name === 'string'
    ? h('span', { class: props.name, 'aria-hidden': 'true' })
    : h(props.name);

AppIcon.props = ['name'];

export default AppIcon;
