import { ref } from 'vue';

/**
 * Whether the On-deck panel is open. Shared, so the tour (#110) can open it
 * to show its demo card.
 */
export const onDeckOpen = ref(false);
