import { describe, expect, it } from 'vitest';
import { BOARD_SIZE, useBattlefieldStore } from '~/features/battlefield';
import type { Position } from '@vueuse/core';
import { putOnBoard } from '../../fixtures/board';
import {
  makeCard,
  makeMeldCards,
  makeScryfallCard,
} from '../../fixtures/cards';

const SIZE = { width: 210, height: 250 };
const MAX = {
  x: BOARD_SIZE.width - SIZE.width,
  y: BOARD_SIZE.height - SIZE.height,
};
const CORNERS: [string, Position][] = [
  ['top left', { x: 0, y: 0 }],
  ['top right', { x: MAX.x, y: 0 }],
  ['bottom left', { x: 0, y: MAX.y }],
  ['bottom right', { x: MAX.x, y: MAX.y }],
];

/** Every stack is whole on the board, and none hides another's card. */
function expectAllReachable() {
  const at = useBattlefieldStore().stacks.map((s) => s.position);
  for (const p of at) {
    expect(p.x).toBeGreaterThanOrEqual(0);
    expect(p.y).toBeGreaterThanOrEqual(0);
    expect(p.x).toBeLessThanOrEqual(MAX.x);
    expect(p.y).toBeLessThanOrEqual(MAX.y);
  }
  expect(new Set(at.map((p) => `${p.x},${p.y}`)).size).toBe(at.length);
}

// The pan stops at the board's edge, so a card past it can't be reached.
describe.each(CORNERS)('new stacks from one at the %s (#340)', (_, corner) => {
  function hostWith(attachments: number, unders: number) {
    const board = useBattlefieldStore();
    const host = putOnBoard(board, makeCard(), corner);
    for (let i = 0; i < attachments + unders; i++)
      board.dropCardOn(
        putOnBoard(board, makeCard()).primary,
        host,
        i < attachments ? 'attach' : 'under',
      );
    return { board, host };
  }

  it('keeps exploded cards on the board', () => {
    const { board, host } = hostWith(5, 2);
    board.explodeStack(host);
    expect(board.stacks).toHaveLength(8);
    expectAllReachable();
  });

  it('keeps cards freed by removing their primary on the board', () => {
    const { board, host } = hostWith(3, 1);
    board.removeCard(host.primary);
    expect(board.stacks).toHaveLength(4);
    expectAllReachable();
  });

  it('keeps a copy, and an under taken out, on the board', () => {
    const { board, host } = hostWith(0, 1);
    board.copyCard(host.primary, 'card');
    board.detach([...host.unders][0]!);
    expect(board.stacks).toHaveLength(3);
    expectAllReachable();
  });

  it('keeps an unmelded half on the board', () => {
    const board = useBattlefieldStore();
    const { bruna, gisela, brisela } = makeMeldCards();
    const first = putOnBoard(
      board,
      makeCard({ scryfallInfo: bruna, physical: true }),
      corner,
    );
    putOnBoard(board, makeCard({ scryfallInfo: gisela, physical: true }));
    board.meld(first.primary, brisela);
    board.unmeld(board.stacks[0]!.primary);
    expect(board.stacks).toHaveLength(2);
    expectAllReachable();
  });

  it('keeps a card dropped there on the board', () => {
    const board = useBattlefieldStore();
    board.castCard(makeScryfallCard(), 'cast', {
      x: corner.x ? BOARD_SIZE.width : 0,
      y: corner.y ? BOARD_SIZE.height : 0,
    });
    expectAllReachable();
  });
});
