import { pickImageUri } from '~/composables/useScryfall';
import { cardImage } from '~/features/battlefield/boardCard';
import {
  isLandscapeFace,
  shownImageUri,
} from '~/features/battlefield/cardFaces';
import type { BoardCard } from '~/types/PlayArea';
import type { ScryfallCard } from '~/types/Scryfall';
import type { LoggedCard, LoggedCardText } from './types';

function textOf(card: ScryfallCard): LoggedCardText {
  const {
    mana_cost,
    type_line,
    oracle_text,
    power,
    toughness,
    card_faces,
    layout,
    keywords,
  } = card;
  return {
    mana_cost,
    type_line,
    oracle_text,
    power,
    toughness,
    // Text only: the log keeps the shown image once, as `imageUri`.
    card_faces: card_faces?.map(({ image_uris: _, ...text }) => text),
    // A card rebuilt from this (On-deck's Previous) needs them to lie the
    // right way: split cards and planes are landscape by layout.
    layout,
    keywords: keywords?.length ? [...keywords] : undefined,
  };
}

function isBoardCard(card: BoardCard | ScryfallCard): card is BoardCard {
  return 'scryfallInfo' in card;
}

/** A plain copy of what the log keeps about a card. */
export function snapshotCard(card: BoardCard | ScryfallCard): LoggedCard {
  if (isBoardCard(card)) {
    // A double-faced card on its back is snapshot on its back (#266). A
    // face-down single-faced card keeps its front: the standard back says
    // nothing about it. The log store keeps only a card's first snapshot
    // and reuses it for later entries (#286), so a card cast front up and
    // flipped later is still logged on its front.
    const onBack =
      !!card.flipped && !!card.scryfallInfo.card_faces?.[1]?.image_uris;
    return {
      instanceId: card.id,
      scryfallId: card.scryfallInfo.id,
      name: card.scryfallInfo.name,
      imageUri: onBack ? shownImageUri(card) : cardImage(card),
      landscape: isLandscapeFace(card.scryfallInfo, onBack) || undefined,
      scryfallUri: card.scryfallInfo.scryfall_uri,
      text: textOf(card.scryfallInfo),
    };
  }
  return {
    scryfallId: card.id,
    name: card.name,
    imageUri: pickImageUri(card) ?? '',
    landscape: isLandscapeFace(card) || undefined,
    scryfallUri: card.scryfall_uri,
    text: textOf(card),
  };
}
