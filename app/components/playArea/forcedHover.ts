import { shallowRef } from 'vue';

/**
 * The card the tour (#110) points at, shown as if hovered: its stack's
 * buttons, or the attach overlay while attaching. A card ID, or null.
 */
export const forcedHover = shallowRef<string | null>(null);
