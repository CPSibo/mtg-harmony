import type { InjectionKey } from 'vue';
import type { BoardCard } from '~/types/PlayArea';

/**
 * Opens the window for setting a card's custom P/T: on touch, a tap on the
 * card's P/T box opens it, and card details does on any device. The board
 * provides it and hosts the window.
 */
export const EDIT_CUSTOM_PT: InjectionKey<(card: BoardCard) => void> =
  Symbol('editCustomPt');
