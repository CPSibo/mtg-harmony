import { stringify } from 'devalue';
import { describe, expect, it, vi } from 'vitest';
import { isReactive, nextTick } from 'vue';
import { isToken, useBattlefieldStore } from '~/features/battlefield';
import { useEventLogStore, type EventEntry } from '~/features/eventLog';
import type { BoardCard, BoardCardStack } from '~/types/PlayArea';
import { makeCard, makeMeldCards, makeScryfallCard } from '../fixtures/cards';
import { putOnBoard } from '../fixtures/board';
import { stubStorage } from '../fixtures/storage';

const STORAGE_KEY = 'mtg-harmony_battlefield';

function names(stacks: BoardCardStack[]) {
  return stacks.map((s) => s.primary.scryfallInfo.name);
}

/** A board with a "Host" stack carrying `count` attachments named "Aura N". */
function boardWithAttachments(count: number) {
  const board = useBattlefieldStore();
  board.setCenter({ x: 1000, y: 1000 });
  putOnBoard(board, makeCard({ name: 'Host' }));
  for (let i = 0; i < count; i++) {
    putOnBoard(board, makeCard({ name: `Aura ${i}` }));
    board.startAttaching(board.stacks[1]!.primary);
    board.finishAttaching(board.stacks[0]!);
  }
  return board;
}

/** A board with a "Host" stack that has `count` unders named "Under N". */
function boardWithUnders(count: number) {
  const board = useBattlefieldStore();
  board.setCenter({ x: 1000, y: 1000 });
  putOnBoard(board, makeCard({ name: 'Host' }));
  const host = board.stacks[0]!;
  for (let i = 0; i < count; i++) {
    const under = makeCard({ name: `Under ${i}` });
    host.unders.add(under);
    under.stack = host;
  }
  return board;
}

describe('battlefield store', () => {
  describe('adding and removing stacks', () => {
    it('casts a card on the side it is given (#266)', () => {
      const board = useBattlefieldStore();
      const mdfc = makeScryfallCard({
        layout: 'modal_dfc',
        image_uris: undefined,
        card_faces: [
          { name: 'Front', image_uris: { border_crop: 'front.jpg' } },
          { name: 'Back', image_uris: { border_crop: 'back.jpg' } },
        ],
      });

      const { primary } = board.castCard(mdfc, 'cast', undefined, {
        flipped: true,
        turned: false,
      });

      expect(primary.flipped).toBe(true);
      expect(primary.turned).toBeFalsy();
      expect(useEventLogStore().entries.at(-1)).toMatchObject({
        type: 'cast',
        card: { imageUri: 'back.jpg' },
      });
    });

    // #23: adding the same token twice used to give both copies one ID.
    it('casts a fresh card each time, even from the same Scryfall card', () => {
      const board = useBattlefieldStore();
      const scryfallCard = makeScryfallCard({ name: 'Goblin' });

      const a = board.castCard(scryfallCard);
      const b = board.castCard(scryfallCard);

      expect(names(board.stacks)).toEqual(['Goblin', 'Goblin']);
      expect(a.primary).not.toBe(b.primary);
      expect(a.primary.id).not.toBe(b.primary.id);
      expect(a.primary.stack).toBe(a);
      expect(b.primary.stack).toBe(b);

      board.toggleTapped(a.primary);
      expect(b.primary.tapped).toBe(false);
    });

    it('removes a card’s stack and its z-order entry', () => {
      const board = useBattlefieldStore();
      putOnBoard(board, makeCard({ name: 'Keep' }));
      putOnBoard(board, makeCard({ name: 'Drop' }));
      const [keep, drop] = board.stacks as [BoardCardStack, BoardCardStack];

      board.removeCard(drop.primary);

      expect(names(board.stacks)).toEqual(['Keep']);
      expect(board.orderedStacks.map((s) => s.id)).toEqual([keep.id]);
      expect(board.removeCard(drop.primary)).toBe(false);
    });

    it('clears every stack on reset', () => {
      const board = useBattlefieldStore();
      putOnBoard(board, makeCard());
      putOnBoard(board, makeCard());

      board.reset();

      expect(board.stacks).toEqual([]);
      expect(board.orderedStacks).toEqual([]);
    });
  });

  // #172: helpers that change the board without logging stay inside the store.
  it('keeps its unlogged stack helpers private', () => {
    const board = useBattlefieldStore();

    for (const name of [
      'setStacks',
      'setSnapScale',
      'addStackByCard',
      'clearStacks',
      'removeStack',
      'removeCardFromStack',
      'cardIsInStack',
      'getStackByCard',
    ])
      expect(board).not.toHaveProperty(name);
  });

  describe('z-order', () => {
    it('orders stacks by when they were added', () => {
      const board = useBattlefieldStore();
      putOnBoard(board, makeCard({ name: 'A' }));
      putOnBoard(board, makeCard({ name: 'B' }));
      putOnBoard(board, makeCard({ name: 'C' }));

      expect(names(board.orderedStacks)).toEqual(['A', 'B', 'C']);
    });

    it('brings a stack to the front without reordering the stacks array', () => {
      const board = useBattlefieldStore();
      putOnBoard(board, makeCard({ name: 'A' }));
      putOnBoard(board, makeCard({ name: 'B' }));
      putOnBoard(board, makeCard({ name: 'C' }));

      board.bringToFront(board.stacks[0]!);

      expect(names(board.orderedStacks)).toEqual(['B', 'C', 'A']);
      expect(names(board.stacks)).toEqual(['A', 'B', 'C']);
    });

    it('leaves the order alone when the stack is already in front', () => {
      const board = useBattlefieldStore();
      putOnBoard(board, makeCard({ name: 'A' }));
      putOnBoard(board, makeCard({ name: 'B' }));

      board.bringToFront(board.stacks[1]!);

      expect(names(board.orderedStacks)).toEqual(['A', 'B']);
    });

    it('keeps an exploded stack in front, its cards just beneath it (#126)', () => {
      const board = boardWithAttachments(2);
      putOnBoard(board, makeCard({ name: 'Neighbor' }));
      board.bringToFront(
        board.stacks.find((s) => s.primary.scryfallInfo.name === 'Neighbor')!,
      );

      board.explodeStack(board.stacks[0]!);

      expect(names(board.orderedStacks)).toEqual([
        'Neighbor',
        'Aura 0',
        'Aura 1',
        'Host',
      ]);
    });

    it('keeps a stack in front of a card detached from it (#126)', () => {
      const board = boardWithUnders(1);
      putOnBoard(board, makeCard({ name: 'Neighbor' }));

      board.detach([...board.stacks[0]!.unders][0]!);

      expect(names(board.orderedStacks)).toEqual([
        'Neighbor',
        'Under 0',
        'Host',
      ]);
    });
  });

  describe('attaching', () => {
    it('moves a card from its own stack onto another stack', () => {
      const board = useBattlefieldStore();
      putOnBoard(board, makeCard({ name: 'Host' }));
      putOnBoard(board, makeCard({ name: 'Aura' }));
      const aura = board.stacks[1]!.primary;

      board.startAttaching(aura);
      expect(board.isAttaching).toBe(true);
      expect(board.cardToAttachId).toBe(aura.id);
      board.finishAttaching(board.stacks[0]!);
      expect(board.cardToAttachId).toBeNull();

      const host = board.stacks[0]!;
      expect(names(board.stacks)).toEqual(['Host']);
      expect([...host.attachments].map((c) => c.scryfallInfo.name)).toEqual([
        'Aura',
      ]);
      expect([...host.attachments][0]!.stack).toBe(host);
      expect(board.isAttaching).toBe(false);
    });

    describe('dropping onto a stack (#108)', () => {
      it('offers the drag menu only for a single-card stack onto another stack', () => {
        const board = useBattlefieldStore();
        putOnBoard(board, makeCard({ name: 'Host' }));
        putOnBoard(board, makeCard({ name: 'Solo' }));
        const [host, solo] = board.stacks as [BoardCardStack, BoardCardStack];

        expect(board.canOfferDragMenu(solo, host)).toBe(true);
        expect(board.canOfferDragMenu(solo, solo)).toBe(false);

        const under = makeCard({ name: 'Under' });
        solo.unders.add(under);
        under.stack = solo;
        expect(board.canOfferDragMenu(solo, host)).toBe(false);
        expect(board.canOfferDragMenu(host, solo)).toBe(true);
      });

      it('refuses a stack with attachments as the dragged stack', () => {
        const board = boardWithAttachments(1);
        putOnBoard(board, makeCard({ name: 'Other' }));
        const [host, other] = board.stacks as [BoardCardStack, BoardCardStack];
        expect(board.canOfferDragMenu(host, other)).toBe(false);
      });

      it('attaches or puts under through dropCardOn', () => {
        const board = useBattlefieldStore();
        putOnBoard(board, makeCard({ name: 'Host' }));
        putOnBoard(board, makeCard({ name: 'Aura' }));
        putOnBoard(board, makeCard({ name: 'Exiled' }));
        const [host, aura, exiled] = board.stacks as [
          BoardCardStack,
          BoardCardStack,
          BoardCardStack,
        ];

        board.dropCardOn(aura.primary, host, 'attach');
        board.dropCardOn(exiled.primary, host, 'under');

        expect(names(board.stacks)).toEqual(['Host']);
        expect([...host.attachments].map((c) => c.scryfallInfo.name)).toEqual([
          'Aura',
        ]);
        expect([...host.unders].map((c) => c.scryfallInfo.name)).toEqual([
          'Exiled',
        ]);
        expect(board.isAttaching).toBe(false);
      });
    });

    it('cancels attaching', () => {
      const board = useBattlefieldStore();
      board.startAttaching(makeCard());

      board.cancelAttaching();

      expect(board.isAttaching).toBe(false);
    });

    it('refuses to finish without a card, onto itself, or twice', () => {
      const board = useBattlefieldStore();
      putOnBoard(board, makeCard({ name: 'Host' }));
      putOnBoard(board, makeCard({ name: 'Aura' }));
      const host = board.stacks[0]!;
      const aura = board.stacks[1]!.primary;

      expect(() => board.finishAttaching(host)).toThrow('Source card not set.');

      board.startAttaching(host.primary);
      expect(() => board.finishAttaching(host)).toThrow(
        'Cannot attach a card to itself.',
      );

      board.startAttaching(aura);
      board.finishAttaching(host);
      board.startAttaching(aura);
      expect(() => board.finishAttaching(host)).toThrow(
        'already belongs to target stack as attachment',
      );
    });

    it('accepts only other stacks’ primary cards as targets', () => {
      const board = boardWithAttachments(1); // Host with Aura 0.
      putOnBoard(board, makeCard({ name: 'Other' }));
      putOnBoard(board, makeCard({ name: 'Equipment' }));
      const [host, other, equipment] = board.stacks as BoardCardStack[];
      const aura = [...host!.attachments][0]!;

      expect(board.isValidAttachmentTarget(other!.primary)).toBe(false); // Not attaching.

      board.startAttaching(equipment!.primary);
      expect(board.isValidAttachmentTarget(other!.primary)).toBe(true);
      expect(board.isValidAttachmentTarget(host!.primary)).toBe(true);
      expect(board.isValidAttachmentTarget(equipment!.primary)).toBe(false); // Itself.
      expect(board.isValidAttachmentTarget(aura)).toBe(false); // Not a primary.
    });

    it('detaches a card into a new stack of its own', () => {
      const board = boardWithAttachments(1);

      board.detach([...board.stacks[0]!.attachments][0]!);

      expect(names(board.stacks)).toEqual(['Host', 'Aura 0']);
      expect(board.stacks[0]!.attachments.size).toBe(0);
      expect(board.stacks[1]!.primary.stack).toBe(board.stacks[1]);
    });

    it('does not detach a primary card', () => {
      const board = useBattlefieldStore();
      putOnBoard(board, makeCard());

      board.detach(board.stacks[0]!.primary);

      expect(board.stacks).toHaveLength(1);
    });
  });

  describe('removing cards from stacks', () => {
    it('removes an attachment', () => {
      const board = boardWithAttachments(1);
      const aura = [...board.stacks[0]!.attachments][0]!;

      expect(board.removeCard(aura)).toBe(true);

      expect(board.stacks[0]!.attachments.size).toBe(0);
      expect(names(board.stacks)).toEqual(['Host']);
    });

    it('removes an under', () => {
      const board = boardWithUnders(1);
      const under = [...board.stacks[0]!.unders][0]!;

      expect(board.removeCard(under)).toBe(true);

      expect(board.stacks[0]!.unders.size).toBe(0);
    });

    it('splits attachments into new stacks when the primary card is removed', () => {
      const board = boardWithAttachments(2);

      const result = board.removeCard(board.stacks[0]!.primary);

      expect(names(board.stacks)).toEqual(['Aura 0', 'Aura 1']);
      expect(result).toEqual(board.stacks);
    });

    it('returns false for a card that is on no stack', () => {
      const board = useBattlefieldStore();

      expect(board.removeCard(makeCard())).toBe(false);
    });
  });

  describe('exploding a stack', () => {
    it('lays attachments out in a centered row below the stack', () => {
      const board = boardWithAttachments(3);
      const host = board.stacks[0]!;

      const { primaryStack, attachmentStacks } = board.explodeStack(host);

      expect(primaryStack).toBe(host);
      expect(host.attachments.size).toBe(0);
      expect(attachmentStacks.map((s) => s.position)).toEqual([
        { x: 800, y: 1240 },
        { x: 1000, y: 1240 },
        { x: 1200, y: 1240 },
      ]);
    });

    it('lays unders out in a second row', () => {
      const board = boardWithUnders(2);

      const { underStacks } = board.explodeStack(board.stacks[0]!);

      expect(names(underStacks)).toEqual(['Under 0', 'Under 1']);
      expect(underStacks.map((s) => s.position.y)).toEqual([1480, 1480]);
    });

    // #26: the unders row used to be centered using the attachment count.
    it('centers the unders row on the stack', () => {
      const board = boardWithUnders(2);

      const { underStacks } = board.explodeStack(board.stacks[0]!);

      expect(underStacks.map((s) => s.position.x)).toEqual([900, 1100]);
    });
  });

  describe('card state', () => {
    it('untaps every primary and attachment', () => {
      const board = boardWithAttachments(1);
      putOnBoard(board, makeCard({ name: 'Other' }));
      const cards = board.stacks.flatMap((s) => [s.primary, ...s.attachments]);
      for (const card of cards) card.tapped = true;

      board.untapAll();

      expect(cards.map((c) => c.tapped)).toEqual([false, false, false]);
    });

    it('toggles tapped', () => {
      const board = useBattlefieldStore();
      putOnBoard(board, makeCard());
      const card = board.stacks[0]!.primary;

      board.toggleTapped(card);
      expect(card.tapped).toBe(true);
      board.toggleTapped(card);
      expect(card.tapped).toBe(false);
    });

    it('pins a card to the opposite of what it shows', () => {
      const board = useBattlefieldStore();
      putOnBoard(board, makeCard());
      const card = board.stacks[0]!.primary;

      board.toggleShownAs(card, true);
      expect(card.shownAs).toBe('text');
      board.toggleShownAs(card, true);
      expect(card.shownAs).toBe('art');
      // Already art: the setting no longer matters.
      board.toggleShownAs(card, false);
      expect(card.shownAs).toBe('text');
    });

    it('flips a card over and back', () => {
      const board = useBattlefieldStore();
      putOnBoard(board, makeCard());
      const card = board.stacks[0]!.primary;

      board.toggleFlipped(card);
      expect(card.flipped).toBe(true);
      board.toggleFlipped(card);
      expect(card.flipped).toBe(false);
    });

    it('turns a card 180° and back', () => {
      const board = useBattlefieldStore();
      putOnBoard(board, makeCard());
      const card = board.stacks[0]!.primary;

      board.toggleTurned(card);
      expect(card.turned).toBe(true);
      board.toggleTurned(card);
      expect(card.turned).toBe(false);
    });

    it('sets the face number', () => {
      const board = useBattlefieldStore();
      putOnBoard(board, makeCard());
      const card = board.stacks[0]!.primary;

      board.setFaceNumber(card, 3);

      expect(card.faceNumber).toBe(3);
    });

    describe('custom P/T', () => {
      function creature(power?: string, toughness?: string) {
        const board = useBattlefieldStore();
        const card = makeCard();
        card.scryfallInfo = { ...card.scryfallInfo, power, toughness };
        putOnBoard(board, card);
        return { board, card: board.stacks[0]!.primary };
      }

      it('turns on at the printed power and toughness, and off again', () => {
        const { board, card } = creature('2', '3');

        board.toggleCustomPt(card);
        expect(card.customPt).toEqual({ power: 2, toughness: 3 });

        board.toggleCustomPt(card);
        expect(card.customPt).toBeUndefined();
      });

      it('starts at 1/1 on a card without power and toughness', () => {
        const { board, card } = creature();

        board.toggleCustomPt(card);

        expect(card.customPt).toEqual({ power: 1, toughness: 1 });
      });

      it('steps power, toughness or both', () => {
        const { board, card } = creature('2', '3');
        board.toggleCustomPt(card);

        board.stepCustomPt(card, 'power', 1);
        expect(card.customPt).toEqual({ power: 3, toughness: 3 });
        board.stepCustomPt(card, 'toughness', -4);
        expect(card.customPt).toEqual({ power: 3, toughness: -1 });
        board.stepCustomPt(card, 'both', -1);
        expect(card.customPt).toEqual({ power: 2, toughness: -2 });
      });

      it('steps only the numbers, leaving X and *', () => {
        const { board, card } = creature('*', '2');
        board.toggleCustomPt(card);

        board.stepCustomPt(card, 'power', 1);
        expect(card.customPt).toEqual({ power: '*', toughness: 2 });
        board.stepCustomPt(card, 'both', 1);
        expect(card.customPt).toEqual({ power: '*', toughness: 3 });
      });

      it('does nothing to a card without custom P/T', () => {
        const { board, card } = creature('2', '3');

        board.stepCustomPt(card, 'both', 1);

        expect(card.customPt).toBeUndefined();
      });

      it('sets either value', () => {
        const { board, card } = creature('2', '3');
        board.toggleCustomPt(card);

        board.setCustomPt(card, 'power', 'X');
        board.setCustomPt(card, 'toughness', -5);

        expect(card.customPt).toEqual({ power: 'X', toughness: -5 });
      });
    });

    it('swaps a card to another printing, keeping its state (#114)', async () => {
      const board = useBattlefieldStore();
      const log = useEventLogStore();
      putOnBoard(board, makeCard({ name: 'Bolt', tapped: true }));
      const card = board.stacks[0]!.primary;
      const id = card.id;
      card.faceNumber = 2;
      const entriesBefore = log.entries.length;
      const printing = makeScryfallCard({
        name: 'Bolt',
        image_uris: { border_crop: 'https://img.example/old-art.jpg' },
        scryfall_uri: 'https://scryfall.com/card/lea/161',
      });

      board.swapPrinting(card, printing);
      await nextTick();

      expect(card.id).toBe(id);
      expect(card.scryfallInfo.id).toBe(printing.id);
      expect(Object.isFrozen(card.scryfallInfo)).toBe(true);
      expect(card.scryfallInfo.image_uris!.border_crop).toBe(
        'https://img.example/old-art.jpg',
      );
      expect(card.scryfallInfo.scryfall_uri).toBe(
        'https://scryfall.com/card/lea/161',
      );
      expect(card.tapped).toBe(true);
      expect(card.faceNumber).toBe(2);
      expect(card.stack).toBe(board.stacks[0]);
      expect(log.entries.length).toBe(entriesBefore);
    });

    it('clears modifiers', () => {
      const board = useBattlefieldStore();
      putOnBoard(board, makeCard({ modifiers: new Map([['flying', 1]]) }));
      const card = board.stacks[0]!.primary;

      board.clearModifiers(card);

      expect(card.modifiers.size).toBe(0);
    });

    it('moves a stack', () => {
      const board = useBattlefieldStore();
      putOnBoard(board, makeCard());

      board.setStackPosition(board.stacks[0]!, { x: 12, y: 34 });

      expect(board.stacks[0]!.position).toEqual({ x: 12, y: 34 });
    });
  });

  describe('reset', () => {
    it('restores the default board', () => {
      const board = useBattlefieldStore();
      putOnBoard(board, makeCard());
      board.setCenter({ x: 5, y: 5 });
      board.snapScale = 25;
      board.startAttaching(makeCard());

      board.reset();

      expect(board.stacks).toEqual([]);
      expect(board.center).toEqual({ x: 0, y: 0 });
      expect(board.snapScale).toBe(10);
      expect(board.isAttaching).toBe(false);
    });
  });

  describe('persistence', () => {
    it('saves changes and loads them back', async () => {
      vi.useFakeTimers();
      const board = boardWithAttachments(1);
      board.setCenter({ x: 7, y: 8 });
      await nextTick();
      vi.runAllTimers();

      board.reset();
      board.setCenter({ x: 0, y: 0 });
      expect(board.load()).toBe(true);

      const host = board.stacks[0]!;
      expect(names(board.stacks)).toEqual(['Host']);
      expect([...host.attachments].map((c) => c.scryfallInfo.name)).toEqual([
        'Aura 0',
      ]);
      // devalue keeps the card <-> stack cycle intact.
      expect(host.primary.stack).toBe(host);
      expect(board.center).toEqual({ x: 7, y: 8 });
    });

    it('keeps loaded Scryfall data out of Vue reactivity', async () => {
      vi.useFakeTimers();
      const board = boardWithAttachments(1);
      await nextTick();
      vi.runAllTimers();

      board.reset();
      board.load();

      const host = board.stacks[0]!;
      for (const card of [host.primary, ...host.attachments])
        expect(isReactive(card.scryfallInfo)).toBe(false);
    });

    it('rebuilds a saved z-order that lost or gained IDs', () => {
      const stacks = ['A', 'B'].map((name, i) => {
        const card = makeCard({ name });
        const stack: BoardCardStack = {
          id: `stack-${i}`,
          primary: card,
          attachments: new Set(),
          unders: new Set(),
          position: { x: 0, y: 0 },
        };
        card.stack = stack;
        return stack;
      });
      localStorage.setItem(
        STORAGE_KEY,
        stringify({
          version: 1,
          stacks,
          zOrder: ['gone', 'stack-1'],
          center: { x: 0, y: 0 },
          snapScale: 10,
        }),
      );

      const board = useBattlefieldStore();

      expect(names(board.orderedStacks)).toEqual(['B', 'A']);
    });

    // #154: one bad stack or card used to throw in store setup, leaving a
    // blank page.
    describe('a save it can only partly read', () => {
      /** A one-card stack, saved as the store would. */
      function savedStack(name: string, i: number) {
        const card = makeCard({ name });
        const stack: BoardCardStack = {
          id: `stack-${i}`,
          primary: card,
          attachments: new Set(),
          unders: new Set(),
          position: { x: 0, y: 0 },
        };
        card.stack = stack;
        return stack;
      }

      function saveBoard(stacks: unknown[], version = 1) {
        localStorage.setItem(
          STORAGE_KEY,
          stringify({
            version,
            stacks,
            zOrder: [],
            center: { x: 0, y: 0 },
            snapScale: 10,
          }),
        );
      }

      function quietWarnings() {
        return vi.spyOn(console, 'warn').mockImplementation(() => {});
      }

      it('drops a stack without a primary card and keeps the rest', () => {
        const warn = quietWarnings();
        const broken = { ...savedStack('Broken', 0), primary: undefined };
        saveBoard([broken, savedStack('Fine', 1)]);

        const board = useBattlefieldStore();

        expect(names(board.stacks)).toEqual(['Fine']);
        expect(warn).toHaveBeenCalled();
      });

      it("drops a stack whose attachments aren't a Set", () => {
        quietWarnings();
        const broken = { ...savedStack('Broken', 0), attachments: [] };
        saveBoard([broken, savedStack('Fine', 1)]);

        expect(names(useBattlefieldStore().stacks)).toEqual(['Fine']);
      });

      it('drops a stack whose primary card is malformed', () => {
        quietWarnings();
        const broken = savedStack('Broken', 0);
        (broken.primary as unknown as Record<string, unknown>).scryfallInfo =
          null;
        saveBoard([broken, savedStack('Fine', 1)]);

        expect(names(useBattlefieldStore().stacks)).toEqual(['Fine']);
      });

      it("drops a stack whose card's Scryfall data is malformed", () => {
        quietWarnings();
        const broken = savedStack('Broken', 0);
        broken.primary.scryfallInfo = {
          ...broken.primary.scryfallInfo,
          card_faces: 5 as never,
        };
        saveBoard([broken, savedStack('Fine', 1)]);

        expect(names(useBattlefieldStore().stacks)).toEqual(['Fine']);
      });

      it('drops a malformed attachment and keeps the stack', () => {
        quietWarnings();
        const host = savedStack('Host', 0);
        const aura = makeCard({ name: 'Aura' });
        aura.stack = host;
        host.attachments.add(aura);
        host.attachments.add({ id: 7 } as unknown as BoardCard);
        saveBoard([host]);

        const board = useBattlefieldStore();

        const loaded = board.stacks[0]!;
        expect([...loaded.attachments].map((c) => c.scryfallInfo.name)).toEqual(
          ['Aura'],
        );
        expect([...loaded.attachments][0]!.stack).toBe(loaded);
      });

      it('keeps a valid custom P/T and drops a malformed one', () => {
        quietWarnings();
        const kept = savedStack('Kept', 0);
        kept.primary.customPt = { power: 'X', toughness: -2 };
        const dropped = savedStack('Dropped', 1);
        dropped.primary.customPt = { power: 1.5, toughness: 2 } as never;
        saveBoard([kept, dropped]);

        const [a, b] = useBattlefieldStore().stacks;
        expect(a!.primary.customPt).toEqual({ power: 'X', toughness: -2 });
        expect(b!.primary.customPt).toBeUndefined();
      });

      it("drops counters it doesn't know and keeps the card", () => {
        quietWarnings();
        const stack = savedStack('Host', 0);
        stack.primary.modifiers = new Map([
          ['flying', 2],
          ['retired', 1],
        ]) as BoardCard['modifiers'];
        saveBoard([stack]);

        const card = useBattlefieldStore().stacks[0]!.primary;

        expect([...card.modifiers]).toEqual([['flying', 2]]);
      });

      it('keeps negative P/T counters but no other negative count (#263)', () => {
        quietWarnings();
        const stack = savedStack('Host', 0);
        stack.primary.modifiers = new Map([
          ['plus-one', -2],
          ['loyalty', -1],
        ]) as BoardCard['modifiers'];
        saveBoard([stack]);

        const card = useBattlefieldStore().stacks[0]!.primary;

        expect([...card.modifiers]).toEqual([['plus-one', -2]]);
      });

      it('starts empty from a save of another version', () => {
        quietWarnings();
        saveBoard([savedStack('Old', 0)], 99);

        expect(useBattlefieldStore().stacks).toEqual([]);
      });
    });

    it('starts empty when nothing is saved', () => {
      const board = useBattlefieldStore();

      expect(board.load()).toBe(false);
      expect(board.stacks).toEqual([]);
    });

    // #25: each save() built a new debounced function, so nothing was
    // debounced and every change wrote the whole board.
    it('writes once for a burst of changes', async () => {
      vi.useFakeTimers();
      const setItem = stubStorage();
      const board = useBattlefieldStore();

      for (let i = 1; i <= 3; i++) {
        board.setCenter({ x: i, y: i });
        await nextTick();
        vi.advanceTimersByTime(50);
      }
      vi.runAllTimers();

      const writes = setItem.mock.calls.filter(([key]) => key === STORAGE_KEY);
      expect(writes).toHaveLength(1);
    });
  });
});

// #33
describe('copying cards', () => {
  /** A tapped Host with a +1 counter, face number 3, an attachment and an under. */
  function decoratedHost() {
    const board = boardWithAttachments(1);
    const host = board.stacks[0]!;
    host.position = { x: 500, y: 600 };
    host.primary.tapped = true;
    host.primary.faceNumber = 3;
    host.primary.flipped = true;
    host.primary.shownAs = 'text';
    host.primary.modifiers.set('flying', 2);
    const under = makeCard({ name: 'Under 0', tapped: true });
    host.unders.add(under);
    under.stack = host;
    return { board, host };
  }

  it('copies just the card with fresh state', () => {
    const { board, host } = decoratedHost();

    const copy = board.copyCard(host.primary, 'card');

    expect(copy.primary.id).not.toBe(host.primary.id);
    expect(copy.primary.scryfallInfo).toBe(host.primary.scryfallInfo);
    expect(copy.primary.scryfallInfo.name).toBe('Host');
    expect(copy.primary).toMatchObject({
      tapped: false,
      faceNumber: 0,
      stack: copy,
    });
    expect(copy.primary.modifiers.size).toBe(0);
    expect(copy.attachments.size).toBe(0);
    expect(copy.unders.size).toBe(0);
  });

  it('keeps custom P/T in every kind of copy', () => {
    const { board, host } = decoratedHost();
    host.primary.customPt = { power: 4, toughness: '*' };
    const aura = [...host.attachments][0]!;
    aura.customPt = { power: 1, toughness: 1 };

    for (const mode of ['card', 'counters', 'stack'] as const) {
      const copy = board.copyCard(host.primary, mode);
      expect(copy.primary.customPt).toEqual({ power: 4, toughness: '*' });
      // Its own, not shared with the source.
      expect(copy.primary.customPt).not.toBe(host.primary.customPt);
    }
    const whole = board.copyCard(host.primary, 'stack');
    expect([...whole.attachments][0]!.customPt).toEqual({
      power: 1,
      toughness: 1,
    });
  });

  it('copies the card with its own counters, face number and tapped state', () => {
    const { board, host } = decoratedHost();

    const copy = board.copyCard(host.primary, 'counters');

    expect(copy.primary).toMatchObject({
      tapped: true,
      faceNumber: 3,
      flipped: true,
      shownAs: 'text',
    });
    expect([...copy.primary.modifiers]).toEqual([['flying', 2]]);
    expect(copy.attachments.size).toBe(0);

    // The copy's counters are its own.
    copy.primary.modifiers.set('flying', 9);
    expect(host.primary.modifiers.get('flying')).toBe(2);
  });

  it('copies an attached card on its own', () => {
    const { board, host } = decoratedHost();
    const aura = [...host.attachments][0]!;

    const copy = board.copyCard(aura, 'card');

    expect(copy.primary.scryfallInfo.name).toBe('Aura 0');
    expect(host.attachments.size).toBe(1);
  });

  it('copies everything: the whole stack, each card with its state and a new ID', () => {
    const { board, host } = decoratedHost();

    const copy = board.copyCard(host.primary, 'stack');

    expect(copy.primary.scryfallInfo.name).toBe('Host');
    expect(copy.primary.tapped).toBe(true);
    expect([...copy.attachments].map((c) => c.scryfallInfo.name)).toEqual([
      'Aura 0',
    ]);
    expect([...copy.unders]).toMatchObject([
      { scryfallInfo: { name: 'Under 0' }, tapped: true },
    ]);
    const all = [copy.primary, ...copy.attachments, ...copy.unders];
    const originals = [host.primary, ...host.attachments, ...host.unders];
    for (const card of all) {
      expect(card.stack).toBe(copy);
      expect(originals.map((c) => c.id)).not.toContain(card.id);
    }
  });

  it('copies everything from an attachment as its whole stack', () => {
    const { board, host } = decoratedHost();

    const copy = board.copyCard([...host.attachments][0]!, 'stack');

    expect(copy.primary.scryfallInfo.name).toBe('Host');
    expect(copy.attachments.size).toBe(1);
  });

  it('places the copy offset from the source, in front', () => {
    const { board, host } = decoratedHost();

    const copy = board.copyCard(host.primary, 'card');

    expect(copy.position).not.toEqual(host.position);
    expect(Math.abs(copy.position.x - host.position.x)).toBeLessThan(100);
    expect(Math.abs(copy.position.y - host.position.y)).toBeLessThan(100);
    expect(board.orderedStacks.at(-1)).toBe(copy);
    expect(board.stacks).toHaveLength(2);
  });
});

// #34
describe('unders', () => {
  it('puts a board card under another stack', () => {
    const board = useBattlefieldStore();
    const host = putOnBoard(board, makeCard({ name: 'Host' }));
    const exiled = makeCard({ name: 'Exiled' });
    putOnBoard(board, exiled);

    board.startAttaching(exiled, 'under');
    expect(board.attachMode).toBe('under');
    board.finishAttaching(board.stacks[0]!);

    expect(names(board.stacks)).toEqual(['Host']);
    expect(
      [...board.stacks[0]!.unders].map((c) => c.scryfallInfo.name),
    ).toEqual(['Exiled']);
    expect(board.stacks[0]!.attachments.size).toBe(0);
    expect(exiled.stack).toStrictEqual(host);
    expect(board.isAttaching).toBe(false);
  });

  it('attaches by default', () => {
    const board = boardWithAttachments(1);

    expect(board.stacks[0]!.attachments.size).toBe(1);
    expect(board.stacks[0]!.unders.size).toBe(0);
  });

  it('can move an attachment under its own stack', () => {
    const board = boardWithAttachments(1);
    const aura = [...board.stacks[0]!.attachments][0]!;

    board.startAttaching(aura, 'under');
    expect(board.isValidAttachmentTarget(board.stacks[0]!.primary)).toBe(true);
    board.finishAttaching(board.stacks[0]!);

    expect(board.stacks[0]!.attachments.size).toBe(0);
    expect(board.stacks[0]!.unders.size).toBe(1);
  });

  it('does not put a card under a stack it is already under', () => {
    const board = boardWithUnders(1);
    const under = [...board.stacks[0]!.unders][0]!;

    board.startAttaching(under, 'under');

    expect(board.isValidAttachmentTarget(board.stacks[0]!.primary)).toBe(false);
  });

  it('takes an under out to its own stack below the host', () => {
    const board = boardWithUnders(2);
    const host = board.stacks[0]!;
    host.position = { x: 300, y: 300 };
    const under = [...host.unders][0]!;

    board.detach(under);

    expect(host.unders.size).toBe(1);
    expect(names(board.stacks)).toEqual(['Host', 'Under 0']);
    expect(under.stack).toStrictEqual(board.stacks[1]);
    expect(board.stacks[1]!.position.y).toBeGreaterThan(300);
  });

  it('removes an under from the board', () => {
    const board = boardWithUnders(1);
    const under = [...board.stacks[0]!.unders][0]!;

    board.removeCard(under);

    expect(board.stacks[0]!.unders.size).toBe(0);
    expect(board.stacks).toHaveLength(1);
  });
});

// #36
describe('event log', () => {
  /** Each entry as "type card [target|source]". */
  function logged() {
    return useEventLogStore().entries.map((e: EventEntry) =>
      [
        e.type,
        'card' in e ? e.card.name : '',
        'target' in e ? e.target.name : '',
        'source' in e ? e.source.name : '',
        'mode' in e ? e.mode : '',
      ]
        .filter(Boolean)
        .join(' '),
    );
  }

  it('logs casting from On-deck and adding through Add Card', () => {
    const board = useBattlefieldStore();

    board.castCard(makeScryfallCard({ name: 'Cast' }));
    board.castCard(makeScryfallCard({ name: 'Added' }), 'added');

    expect(logged()).toEqual(['cast Cast', 'added Added']);
    const [entry] = useEventLogStore().entries;
    expect(entry && 'card' in entry && entry.card.instanceId).toBe(
      board.stacks[0]!.primary.id,
    );
  });

  it('logs attaching and putting under, with the target', () => {
    const board = useBattlefieldStore();
    const host = putOnBoard(board, makeCard({ name: 'Host' }));
    putOnBoard(board, makeCard({ name: 'Aura' }));
    putOnBoard(board, makeCard({ name: 'Exiled' }));

    board.startAttaching(board.stacks[1]!.primary);
    board.finishAttaching(host);
    board.startAttaching(board.stacks[1]!.primary, 'under');
    board.finishAttaching(board.stacks[0]!);

    expect(logged()).toEqual(['attached Aura Host', 'putUnder Exiled Host']);
  });

  it('logs a copy with its source and mode', () => {
    const board = useBattlefieldStore();
    const host = putOnBoard(board, makeCard({ name: 'Host' }));

    const copy = board.copyCard(host.primary, 'counters');

    expect(logged()).toEqual(['copied Host Host counters']);
    const [entry] = useEventLogStore().entries;
    expect(entry && 'card' in entry && entry.card.instanceId).toBe(
      copy.primary.id,
    );
  });

  it('logs removing a card, but not the moves it causes', () => {
    const board = boardWithAttachments(1);

    board.removeCard(board.stacks[0]!.primary);

    expect(logged()).toEqual(['attached Aura 0 Host', 'removed Host']);
    expect(names(board.stacks)).toEqual(['Aura 0']);
  });

  it('does not log moving, tapping, detaching or counters', () => {
    const board = boardWithAttachments(1);
    const host = board.stacks[0]!;
    useEventLogStore().reset();

    board.setStackPosition(host, { x: 1, y: 2 });
    board.toggleTapped(host.primary);
    board.setFaceNumber(host.primary, 3);
    board.clearModifiers(host.primary);
    board.detach([...host.attachments][0]!);

    expect(logged()).toEqual([]);
  });

  it('logs clearing the board', () => {
    const board = useBattlefieldStore();
    board.castCard(makeScryfallCard({ name: 'Gone' }));

    board.clearBoard();

    expect(logged()).toEqual(['cast Gone', 'boardCleared']);
    expect(board.stacks).toEqual([]);
  });
});

// #78
describe('casting into the view', () => {
  const view = { x: 1000, y: 1000, width: 1200, height: 800 };
  const size = { width: 200, height: 250 };

  function rectOf(
    board: ReturnType<typeof useBattlefieldStore>,
    stack: BoardCardStack,
  ) {
    return { ...stack.position, ...board.stackSize(stack) };
  }

  it('casts cards side by side in the view, none overlapping', () => {
    const board = useBattlefieldStore();
    board.setView(view);

    const stacks = Array.from({ length: 6 }, () =>
      board.castCard(makeScryfallCard()),
    );

    const rects = stacks.map((s) => rectOf(board, s));
    for (const [i, a] of rects.entries()) {
      const shownW =
        Math.min(a.x + a.width, view.x + view.width) - Math.max(a.x, view.x);
      const shownH =
        Math.min(a.y + a.height, view.y + view.height) - Math.max(a.y, view.y);
      expect(shownW * shownH).toBeGreaterThanOrEqual((a.width * a.height) / 3);
      for (const b of rects.slice(i + 1)) {
        expect(
          a.x < b.x + b.width &&
            b.x < a.x + a.width &&
            a.y < b.y + b.height &&
            b.y < a.y + a.height,
        ).toBe(false);
      }
    }
  });

  it('uses the measured size of stacks on the board', () => {
    const board = useBattlefieldStore();
    board.setView(view);
    const first = board.castCard(makeScryfallCard());
    board.setStackSize(first.id, { width: 1200, height: 400 });
    board.setStackPosition(first, { x: view.x, y: view.y });

    const second = board.castCard(makeScryfallCard());

    expect(second.position.y).toBeGreaterThanOrEqual(view.y + 400);
  });

  it('with the view full, cards land offset from each other', () => {
    const board = useBattlefieldStore();
    board.setView(view);
    const filler = board.castCard(makeScryfallCard());
    board.setStackSize(filler.id, {
      width: view.width * 2,
      height: view.height * 2,
    });
    board.setStackPosition(filler, {
      x: view.x - view.width / 2,
      y: view.y - view.height / 2,
    });

    const a = board.castCard(makeScryfallCard());
    const b = board.castCard(makeScryfallCard());

    expect(b.position).not.toEqual(a.position);
    for (const s of [a, b]) {
      expect(s.position.x).toBeGreaterThan(view.x - size.width);
      expect(s.position.x).toBeLessThan(view.x + view.width);
    }
  });

  it('falls back to the saved center before the board reports a view', () => {
    const board = useBattlefieldStore();
    board.setCenter({ x: 42, y: 24 });

    expect(board.castCard(makeScryfallCard()).position).toEqual({
      x: 42,
      y: 24,
    });
  });
});

// #79
describe('casting at a drop point', () => {
  it('centers the card on the given board point', () => {
    const board = useBattlefieldStore();

    const stack = board.castCard(makeScryfallCard(), 'cast', {
      x: 1000,
      y: 800,
    });

    const size = board.stackSize(stack);
    // The card sits right of the action buttons column.
    const cardLeft = stack.position.x + board.stackActionsWidth;
    const cardWidth = size.width - board.stackActionsWidth;
    expect(cardLeft + cardWidth / 2).toBe(1000);
    expect(stack.position.y + size.height / 2).toBe(800);
  });

  it('turns a screen point into a board point with the pan and zoom', () => {
    const board = useBattlefieldStore();
    board.setTransform({ x: -2000, y: -1500, scale: 2 });

    expect(board.boardPointFromScreen({ x: 100, y: 50 })).toEqual({
      x: 1050,
      y: 775,
    });
  });

  it('has no board point before the board reports its transform', () => {
    expect(
      useBattlefieldStore().boardPointFromScreen({ x: 1, y: 1 }),
    ).toBeNull();
  });
});

// #269
describe('tokens and physical cards', () => {
  it('casts On-deck cards as tokens that stay tokens', () => {
    const board = useBattlefieldStore();
    const card = board.castCard(makeScryfallCard()).primary;

    board.setPhysical(card, true);

    expect(isToken(card)).toBe(true);
    expect(card.alwaysToken).toBe(true);
  });

  it('adds regular cards as physical cards, and token printings as tokens', () => {
    const board = useBattlefieldStore();
    const regular = board.castCard(makeScryfallCard(), 'added').primary;
    const token = board.castCard(
      makeScryfallCard({ type_line: 'Token Creature — Ooze' }),
      'added',
    ).primary;
    const dfcToken = board.castCard(
      makeScryfallCard({ layout: 'double_faced_token' }),
      'added',
    ).primary;

    expect(isToken(regular)).toBe(false);
    expect([token, dfcToken].map(isToken)).toEqual([true, true]);
    // Added by hand, so the player can still say otherwise.
    expect(token.alwaysToken || dfcToken.alwaysToken).toBeFalsy();
  });

  it('toggles a card added by hand between token and physical', () => {
    const board = useBattlefieldStore();
    const card = board.castCard(makeScryfallCard(), 'added').primary;

    board.setPhysical(card, false);
    expect(isToken(card)).toBe(true);
    board.setPhysical(card, true);
    expect(isToken(card)).toBe(false);
  });

  it('makes copies and created tokens of physical cards tokens', () => {
    const board = useBattlefieldStore();
    const card = board.castCard(makeScryfallCard(), 'added').primary;

    const copies = [
      board.copyCard(card, 'card').primary,
      board.copyCard(card, 'counters').primary,
      board.createToken(card, makeScryfallCard()).primary,
    ];

    expect(copies.map(isToken)).toEqual([true, true, true]);
    expect(copies.every((c) => c.alwaysToken)).toBe(true);
  });

  it('counts a card saved without the flags as a token', () => {
    expect(isToken(makeCard())).toBe(true);
  });

  it('keeps the flags through a save', async () => {
    vi.useFakeTimers();
    const board = useBattlefieldStore();
    board.castCard(makeScryfallCard(), 'added');
    board.castCard(makeScryfallCard());
    await nextTick();
    vi.runAllTimers();

    board.reset();
    expect(board.load()).toBe(true);

    expect(board.stacks.map((s) => s.primary.physical)).toEqual([
      true,
      undefined,
    ]);
    expect(board.stacks[1]!.primary.alwaysToken).toBe(true);
  });
});

// #143
describe('melding', () => {
  /** Bruna and Gisela on the board, each in its own stack. */
  function boardWithMeldPair() {
    const board = useBattlefieldStore();
    const cards = makeMeldCards();
    // Mirrored physical cards: tokens can't meld (#269).
    board.castCard(cards.bruna, 'added');
    board.castCard(cards.gisela, 'added');
    // The store's reactive cards, as components pass them.
    const [bruna, gisela] = board.stacks.map((s) => s.primary) as [
      BoardCard,
      BoardCard,
    ];
    useEventLogStore().reset();
    return { board, bruna, gisela, brisela: cards.brisela };
  }

  function logged() {
    return useEventLogStore().entries.map((e: EventEntry) =>
      'source' in e && 'target' in e
        ? `${e.type} ${e.card.name} from ${e.source.name} + ${e.target.name}`
        : e.type,
    );
  }

  it('offers the other half only while it is on the board', () => {
    const { board, bruna, gisela } = boardWithMeldPair();

    expect(board.meldPartner(bruna)?.id).toBe(gisela.id);
    expect(board.meldPartner(gisela)?.id).toBe(bruna.id);

    board.removeCard(gisela);

    expect(board.meldPartner(bruna)).toBeUndefined();
  });

  it('finds the other half as an attachment or under', () => {
    const { board, bruna, gisela } = boardWithMeldPair();
    board.dropCardOn(gisela, bruna.stack!, 'under');

    expect(board.meldPartner(bruna)?.id).toBe(gisela.id);
  });

  it('melds both halves into one card in place of the first', () => {
    const { board, bruna, gisela, brisela } = boardWithMeldPair();
    const stack = bruna.stack!;
    const position = { ...stack.position };

    const melded = board.meld(bruna, brisela)!;

    expect(names(board.stacks)).toEqual(['Brisela, Voice of Nightmares']);
    expect(board.stacks[0]!.id).toBe(stack.id);
    expect(board.stacks[0]!.position).toEqual(position);
    expect(melded.stack?.id).toBe(stack.id);
    expect(melded.meldedFrom?.map((c) => c.id)).toEqual([bruna.id, gisela.id]);
    expect(melded.meldedFrom?.every((c) => !c.stack)).toBe(true);
    expect(logged()).toEqual([
      'melded Brisela, Voice of Nightmares from Bruna, the Fading Light + Gisela, the Broken Blade',
    ]);
  });

  it('melds a half that is attached to the other', () => {
    const { board, bruna, gisela, brisela } = boardWithMeldPair();
    board.dropCardOn(bruna, gisela.stack!, 'attach');

    board.meld(bruna, brisela);

    expect(names(board.stacks)).toEqual(['Brisela, Voice of Nightmares']);
    expect(board.stacks[0]!.attachments.size).toBe(0);
  });

  it('does nothing when the other half has left the board', () => {
    const { board, bruna, gisela, brisela } = boardWithMeldPair();
    board.removeCard(gisela);
    useEventLogStore().reset();

    expect(board.meld(bruna, brisela)).toBeNull();
    expect(names(board.stacks)).toEqual(['Bruna, the Fading Light']);
    expect(logged()).toEqual([]);
  });

  it('unmelds back into the original halves, with their state', () => {
    const { board, bruna, gisela, brisela } = boardWithMeldPair();
    board.toggleTapped(gisela);
    const melded = board.meld(bruna, brisela)!;
    const stackId = melded.stack!.id;

    const halves = board.unmeld(melded)!;

    expect(halves.map((c) => c.id)).toEqual([bruna.id, gisela.id]);
    expect(names(board.stacks)).toEqual([
      'Bruna, the Fading Light',
      'Gisela, the Broken Blade',
    ]);
    expect(board.stacks[0]!.id).toBe(stackId);
    expect(board.stacks[1]!.primary.tapped).toBe(true);
    expect(board.stacks[1]!.position.x).toBeGreaterThan(
      board.stacks[0]!.position.x,
    );
    expect(logged()).toEqual([
      'melded Brisela, Voice of Nightmares from Bruna, the Fading Light + Gisela, the Broken Blade',
      'unmelded Brisela, Voice of Nightmares from Bruna, the Fading Light + Gisela, the Broken Blade',
    ]);
  });

  it('does not meld a token half (#269)', () => {
    const { board, bruna, gisela, brisela } = boardWithMeldPair();
    board.setPhysical(gisela, false);

    expect(board.meld(bruna, brisela)).toBeNull();
    expect(names(board.stacks)).toEqual([
      'Bruna, the Fading Light',
      'Gisela, the Broken Blade',
    ]);
    expect(logged()).toEqual([]);
  });

  it('melds physical halves into a physical card (#269)', () => {
    const { board, bruna, brisela } = boardWithMeldPair();

    expect(isToken(board.meld(bruna, brisela)!)).toBe(false);
  });

  it('cannot unmeld a card that was not melded on the board', () => {
    const board = useBattlefieldStore();
    const brisela = board.castCard(makeMeldCards().brisela).primary;

    expect(board.unmeld(brisela)).toBeNull();
    expect(names(board.stacks)).toEqual(['Brisela, Voice of Nightmares']);
  });

  it('keeps the halves through a save and load', async () => {
    vi.useFakeTimers();
    const { board, bruna, brisela } = boardWithMeldPair();
    board.meld(bruna, brisela);
    await nextTick();
    vi.runAllTimers();

    board.reset();
    board.load();

    const melded = board.stacks[0]!.primary;
    expect(melded.meldedFrom?.map((c) => c.scryfallInfo.name)).toEqual([
      'Bruna, the Fading Light',
      'Gisela, the Broken Blade',
    ]);
    expect(Object.isFrozen(melded.meldedFrom![0]!.scryfallInfo)).toBe(true);
    expect(board.unmeld(melded)).toHaveLength(2);
  });
});
