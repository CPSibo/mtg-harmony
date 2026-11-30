import { afterEach, describe, expect, it } from 'vitest';
import { nextTick, shallowRef } from 'vue';
import BoardCard from '~/components/playArea/BoardCard.vue';
import { BADGES_HELD } from '~/components/playArea/badgesHeld';
import { forcedHover } from '~/components/playArea/forcedHover';
import { createBoardCard, useBattlefieldStore } from '~/features/battlefield';
import { useSettingsStore } from '~/stores/settings';
import { putOnBoard } from '../../fixtures/board';
import { makeScryfallCard } from '../../fixtures/cards';
import { mountInApp, unmountAll } from '../../fixtures/mount';
import type { BoardCard as Card } from '~/types/PlayArea';

/** A Room with both doors unlocked, on the board. */
function boardRoom() {
  const card = createBoardCard(
    makeScryfallCard({
      name: 'Bottomless Pool // Locker Room',
      layout: 'split',
      type_line: 'Enchantment — Room // Enchantment — Room',
      image_uris: { normal: 'https://cards.example/room.jpg' },
      card_faces: [
        { name: 'Bottomless Pool', type_line: 'Enchantment — Room' },
        { name: 'Locker Room', type_line: 'Enchantment — Room' },
      ],
    }),
  );
  card.lockedDoors = [];
  return putOnBoard(useBattlefieldStore(), card).primary;
}

// Transitions run for real here (test-utils stubs them by default), so each
// test can see whether one started.
function mountCard(card = boardRoom(), held = shallowRef<Card | null>(null)) {
  mountInApp(BoardCard, {
    props: { card },
    global: {
      stubs: { transition: false, 'transition-group': false },
      provide: { [BADGES_HELD]: held },
    },
  });
  return card;
}

/** Whether any element matching `selector` is animating in. */
const entering = (selector: string) =>
  [...document.querySelectorAll(selector)].some((e) =>
    e.className.includes('-enter-active'),
  );

describe('BoardCard: card change effects (#204)', () => {
  afterEach(unmountAll);

  it('drops a padlock in when a door is locked', async () => {
    const card = mountCard();

    useBattlefieldStore().setDoorLocked(card, 1, true);
    await nextTick();

    expect(document.querySelector('.door-lock')).not.toBeNull();
    expect(entering('.door-lock')).toBe(true);
  });

  it('pops a counter in when one is added, and bumps its count', async () => {
    const card = mountCard();
    const board = useBattlefieldStore();

    board.setModifierCount(card, 'plus-one', 1);
    await nextTick();
    expect(entering('.modifier-icon')).toBe(true);

    board.setModifierCount(card, 'plus-one', 2);
    await nextTick();
    board.setModifierCount(card, 'plus-one', 3);
    await nextTick();
    expect(entering('.modifier-icon-count')).toBe(true);
  });

  // The Modifiers window covers the board, so its changes would play unseen.
  it('holds badges while the Modifiers window is open, then plays them', async () => {
    const held = shallowRef<Card | null>(null);
    const card = mountCard(boardRoom(), held);
    const board = useBattlefieldStore();
    held.value = card;

    board.setModifierCount(card, 'plus-one', 1);
    await nextTick();
    expect(document.querySelector('.modifier-icon')).toBeNull();

    held.value = null;
    await nextTick();
    expect(entering('.modifier-icon')).toBe(true);
  });

  it('holds only the card whose Modifiers window is open', async () => {
    const held = shallowRef<Card | null>(boardRoom());
    const card = mountCard(boardRoom(), held);

    useBattlefieldStore().setModifierCount(card, 'plus-one', 1);
    await nextTick();
    expect(document.querySelector('.modifier-icon')).not.toBeNull();
  });

  it('plays nothing with the card action flourish off', async () => {
    useSettingsStore().attachFlareEnabled = false;
    const card = mountCard();
    const board = useBattlefieldStore();

    board.setDoorLocked(card, 1, true);
    board.setModifierCount(card, 'plus-one', 1);
    await nextTick();

    expect(document.querySelector('.door-lock')).not.toBeNull();
    expect(entering('.door-lock')).toBe(false);
    expect(entering('.modifier-icon')).toBe(false);
  });

  it('shows P/T counters as +N/+N or -N/-N, first (#263)', async () => {
    const card = mountCard();
    const board = useBattlefieldStore();

    board.setModifierCount(card, 'flying', 1);
    board.setModifierCount(card, 'plus-one', 4);
    await nextTick();
    const chips = () => [...document.querySelectorAll('.modifier-icon')];
    expect(chips()[0]!.textContent?.trim()).toBe('+4/+4');
    expect(chips()[0]!.getAttribute('aria-label')).toBe('4 +1/+1 counters');

    board.setModifierCount(card, 'plus-one', -2);
    await nextTick();
    // The old count may still be leaving, so look at the newest.
    const counts = chips()[0]!.querySelectorAll('.modifier-icon-count');
    expect(counts[counts.length - 1]!.textContent?.trim()).toBe('-2/-2');
    expect(chips()[0]!.getAttribute('aria-label')).toBe('2 -1/-1 counters');
    expect(chips()[0]!.querySelector('.ms')).toBeNull();
  });

  it('plays nothing for what the card already had when it appears', () => {
    const room = boardRoom();
    room.lockedDoors = [0];
    room.modifiers.set('plus-one', 2);
    mountCard(room);

    expect(entering('.door-lock')).toBe(false);
    expect(entering('.modifier-icon')).toBe(false);
  });
});

describe('BoardCard: on an adventure (#270)', () => {
  afterEach(unmountAll);

  it('marks a card on its adventure, in art and as text', async () => {
    const card = putOnBoard(
      useBattlefieldStore(),
      createBoardCard(makeScryfallCard({ name: 'Bonecrusher Giant' })),
    ).primary;
    card.presence = 'adventure';
    mountCard(card);
    await nextTick();

    const image = document.querySelector('[role="img"]')!;
    expect(image.getAttribute('aria-description')).toBe('On an adventure');
    expect(document.querySelector('.adventure-overlay')?.textContent).toContain(
      'On an adventure',
    );

    useSettingsStore().imagesEnabled = false;
    await nextTick();
    expect(document.querySelector('.adventure-overlay')).not.toBeNull();
  });
});

describe('BoardCard: loyalty and defense (#272)', () => {
  afterEach(unmountAll);

  const box = (name: string) =>
    document.querySelector<HTMLButtonElement>(`[aria-label^="${name} "]`);

  it('draws loyalty in its box instead of a badge, and steps it', async () => {
    const card = putOnBoard(
      useBattlefieldStore(),
      createBoardCard(
        makeScryfallCard({
          type_line: 'Legendary Planeswalker — Chandra',
          loyalty: '4',
        }),
      ),
    ).primary;
    mountCard(card);
    await nextTick();

    expect(box('Loyalty')?.getAttribute('aria-label')).toBe('Loyalty 4');
    expect(
      document.querySelector('.modifiers [aria-label*="Loyalty"]'),
    ).toBeNull();

    box('Loyalty')!.click();
    await nextTick();
    expect(card.modifiers.get('loyalty')).toBe(5);

    box('Loyalty')!.dispatchEvent(
      new MouseEvent('contextmenu', { bubbles: true }),
    );
    await nextTick();
    expect(card.modifiers.get('loyalty')).toBe(4);
  });

  it('draws defense in its box', async () => {
    const card = putOnBoard(
      useBattlefieldStore(),
      createBoardCard(
        makeScryfallCard({ type_line: 'Battle — Siege', defense: '5' }),
      ),
    ).primary;
    mountCard(card);
    await nextTick();

    expect(box('Defense')?.getAttribute('aria-label')).toBe('Defense 5');
  });
});

describe('BoardCard: progress badges (#273)', () => {
  afterEach(unmountAll);

  const badge = (label: string) =>
    document.querySelector<HTMLButtonElement>(
      `.modifiers [aria-label="${label}"]`,
    );

  it("shows a Saga's chapter out of its chapters", async () => {
    const card = putOnBoard(
      useBattlefieldStore(),
      createBoardCard(
        makeScryfallCard({
          type_line: 'Enchantment — Saga',
          oracle_text: 'I — Draw.\nII — Scry.\nIII — Win.',
        }),
      ),
    ).primary;
    card.modifiers.set('lore', 2);
    mountCard(card);
    await nextTick();

    expect(badge('Lore: chapter II of III')?.textContent?.trim()).toBe(
      'II / III',
    );
  });

  it("shows a Case's Solved marker without a count", async () => {
    const card = putOnBoard(
      useBattlefieldStore(),
      createBoardCard(makeScryfallCard({ type_line: 'Enchantment — Case' })),
    ).primary;
    card.modifiers.set('solved', 1);
    mountCard(card);
    await nextTick();

    expect(badge('Solved')?.textContent?.trim()).toBe('');
    expect(
      badge('Solved')?.querySelector('[class*="i-lucide-"]'),
    ).not.toBeNull();
  });
});

describe('BoardCard: forced hover for the tour (#110)', () => {
  afterEach(() => {
    unmountAll();
    forcedHover.value = null;
  });

  it('shows the attach overlay on a target the tour points at', async () => {
    const board = useBattlefieldStore();
    const sword = putOnBoard(
      board,
      createBoardCard(makeScryfallCard({ name: 'Sword' })),
    ).primary;
    const student = putOnBoard(
      board,
      createBoardCard(makeScryfallCard({ name: 'Student' })),
    ).primary;
    mountCard(student);
    board.startAttaching(sword);
    await nextTick();
    expect(document.querySelector('.attach-overlay')).toBeNull();

    forcedHover.value = student.id;
    await nextTick();
    expect(document.querySelector('.attach-overlay')).not.toBeNull();
  });
});
