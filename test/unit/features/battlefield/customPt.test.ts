import { describe, expect, it } from 'vitest';
import {
  isPtValue,
  parsePt,
  parsePtInput,
  printedNumber,
  startingPt,
  stepPt,
} from '~/features/battlefield/customPt';
import { makeCard } from '../../fixtures/cards';
import { cardData } from '~/features/battlefield/boardCard';
import { makeScryfallCard } from '../../fixtures/cards';
import type { ScryfallCard } from '~/types/Scryfall';

/** A board card with the given Scryfall fields. */
const withInfo = (info: Partial<ScryfallCard>, flipped = false) => ({
  ...makeCard(),
  scryfallInfo: cardData(makeScryfallCard(info)),
  flipped,
});

describe('parsePt', () => {
  it('reads whole numbers, signed or not', () => {
    expect(parsePt('3')).toBe(3);
    expect(parsePt('0')).toBe(0);
    expect(parsePt('-1')).toBe(-1);
    expect(parsePt('+2')).toBe(2);
  });

  it('rounds fractions to whole numbers', () => {
    expect(parsePt('2.5')).toBe(3);
    expect(parsePt('½')).toBe(1);
    expect(parsePt('3½')).toBe(4);
    expect(parsePt('-0.4')).toBe(0);
    expect(Object.is(parsePt('-0.4'), -0)).toBe(false);
  });

  it('keeps X, x and * as they are', () => {
    expect(parsePt('X')).toBe('X');
    expect(parsePt('x')).toBe('x');
    expect(parsePt('*')).toBe('*');
  });

  it('reads values built on * or X as that letter', () => {
    expect(parsePt('1+*')).toBe('*');
    expect(parsePt('*²')).toBe('*');
    expect(parsePt('X+1')).toBe('X');
  });

  it('reads nothing from a missing or unknown value', () => {
    expect(parsePt(undefined)).toBeUndefined();
    expect(parsePt('?')).toBeUndefined();
    expect(parsePt('∞')).toBeUndefined();
  });
});

describe('parsePtInput', () => {
  it('takes whole numbers and X, x or *', () => {
    expect(parsePtInput(' 4 ')).toBe(4);
    expect(parsePtInput('-12')).toBe(-12);
    expect(parsePtInput('−3')).toBe(-3); // A typographic minus.
    expect(parsePtInput('X')).toBe('X');
    expect(parsePtInput('x')).toBe('x');
    expect(parsePtInput('*')).toBe('*');
  });

  it('refuses anything else', () => {
    expect(parsePtInput('')).toBeUndefined();
    expect(parsePtInput('-')).toBeUndefined();
    expect(parsePtInput('1.5')).toBeUndefined();
    expect(parsePtInput('1+*')).toBeUndefined();
    expect(parsePtInput('abc')).toBeUndefined();
  });
});

describe('stepPt', () => {
  it('adds to a number', () => {
    expect(stepPt(2, 1)).toBe(3);
    expect(stepPt(0, -1)).toBe(-1);
  });

  it('leaves X and * as they are', () => {
    expect(stepPt('X', 1)).toBe('X');
    expect(stepPt('x', -1)).toBe('x');
    expect(stepPt('*', 1)).toBe('*');
  });
});

describe('isPtValue', () => {
  it('accepts whole numbers and the three letters', () => {
    for (const v of [0, -3, 7, 'X', 'x', '*']) expect(isPtValue(v)).toBe(true);
  });

  it('refuses everything else', () => {
    for (const v of [1.5, NaN, Infinity, '1', '?', null, undefined, {}])
      expect(isPtValue(v)).toBe(false);
  });
});

describe('printedNumber', () => {
  it("is the card's printed number, else 1", () => {
    const card = withInfo({ power: '*', toughness: '4' });
    expect(printedNumber(card, 'toughness')).toBe(4);
    expect(printedNumber(card, 'power')).toBe(1);
    expect(printedNumber(withInfo({}), 'power')).toBe(1);
  });
});

describe('startingPt', () => {
  it("is the card's printed power and toughness", () => {
    expect(startingPt(withInfo({ power: '2', toughness: '3' }))).toEqual({
      power: 2,
      toughness: 3,
    });
  });

  it('keeps * and X, and rounds fractions', () => {
    expect(startingPt(withInfo({ power: '*', toughness: '1+*' }))).toEqual({
      power: '*',
      toughness: '*',
    });
    expect(startingPt(withInfo({ power: '½', toughness: '2.5' }))).toEqual({
      power: 1,
      toughness: 3,
    });
  });

  it('is 1/1 for a card with no power and toughness', () => {
    expect(startingPt(withInfo({}))).toEqual({ power: 1, toughness: 1 });
  });

  it("uses the face that's up on a double-faced card", () => {
    const info = {
      layout: 'transform',
      card_faces: [
        { name: 'Front', power: '1', toughness: '1', image_uris: {} },
        { name: 'Back', power: '4', toughness: '5', image_uris: {} },
      ],
    } as Partial<ScryfallCard>;
    expect(startingPt(withInfo(info))).toEqual({ power: 1, toughness: 1 });
    expect(startingPt(withInfo(info, true))).toEqual({
      power: 4,
      toughness: 5,
    });
  });

  it('uses the half with power and toughness on an adventure card', () => {
    const info = {
      layout: 'adventure',
      card_faces: [
        { name: 'Giant', power: '7', toughness: '7' },
        { name: 'Stomp' },
      ],
    } as Partial<ScryfallCard>;
    expect(startingPt(withInfo(info))).toEqual({ power: 7, toughness: 7 });
  });
});
