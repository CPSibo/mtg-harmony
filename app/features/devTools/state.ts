import { ref } from 'vue';

/**
 * Whether the dev toolbox is open (#268). Module state rather than a store:
 * it's only ever opened from the menu and the palette, and isn't saved.
 *
 * Check `__DEV_TOOLS__` itself where the toolbox is reached, not a constant
 * exported from here: Vite writes the define in as a literal, so a build from
 * main drops the code behind it, but it doesn't follow a constant across
 * modules.
 */
export const devToolsOpen = ref(false);
