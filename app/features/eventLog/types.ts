import type { CopyMode } from '~/features/battlefield';
import type { BoardCard } from '~/types/PlayArea';
import type { ScryfallCard } from '~/types/Scryfall';

/** A card as it was when the event happened. Never a live board card. */
export interface LoggedCard {
  /** The board instance. Missing for cards that weren't on the board yet. */
  instanceId?: string;
  scryfallId: string;
  name: string;
  imageUri: string;
  /** The image is of a card printed sideways (battle, Room, split card). */
  landscape?: boolean;
  scryfallUri: string;
  /** What a text card shows, for when card images are off. */
  text?: LoggedCardText;
}

/** The parts of a card a text card shows, besides its name. */
export type LoggedCardText = Pick<
  ScryfallCard,
  | 'mana_cost'
  | 'type_line'
  | 'oracle_text'
  | 'power'
  | 'toughness'
  | 'card_faces'
  | 'layout'
  | 'keywords'
>;

/** Why a new game started. */
export type GameMarkerReason = 'newGame' | 'idlePrompt';

type AnyCard = BoardCard | ScryfallCard;

/**
 * What each event type records besides the common fields. Card fields are
 * live cards on the way in (`record`) and snapshots in the log.
 */
export interface EventPayloads<C = AnyCard> {
  /** Shown in On-deck (not prefetched). */
  fetched: { card: C };
  /**
   * Cast from On-deck: onto the board, or straight to the graveyard with no
   * stack (#175), say an instant or sorcery.
   */
  cast: {
    card: C;
    toGraveyard?: true;
    /** The spell half cast, when it wasn't the permanent (#271). */
    half?: string;
  };
  /** Added through Add Card. */
  added: { card: C };
  attached: { card: C; target: C };
  putUnder: { card: C; target: C };
  copied: { card: C; source: C; mode: CopyMode };
  removed: { card: C };
  /** Two halves (`source`, then `target`) melded into `card` (#143). */
  melded: { card: C; source: C; target: C };
  /** `card` split back into the halves it was melded from. */
  unmelded: { card: C; source: C; target: C };
  /** A token `card` that `source` made, put on the board (#203). */
  tokenCreated: { card: C; source: C };
  boardCleared: Record<string, never>;
  gameMarker: { reason: GameMarkerReason };
}

export type EventType = keyof EventPayloads;

interface EntryBase<T extends EventType> {
  id: string;
  /** Milliseconds since the epoch. */
  at: number;
  type: T;
  gameId: string;
  /**
   * Shared by the entries one action recorded together, such as removing
   * several selected cards (#221). The log window shows them as one row.
   */
  groupId?: string;
}

export type EventEntryOf<T extends EventType> = EntryBase<T> &
  EventPayloads<LoggedCard>[T];

/** One log entry. Narrow on `type` for its payload. */
export type EventEntry = { [T in EventType]: EventEntryOf<T> }[EventType];

export const EVENT_TYPES: readonly EventType[] = [
  'fetched',
  'cast',
  'added',
  'attached',
  'putUnder',
  'copied',
  'removed',
  'melded',
  'unmelded',
  'tokenCreated',
  'boardCleared',
  'gameMarker',
];
