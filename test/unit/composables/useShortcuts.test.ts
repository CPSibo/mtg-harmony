import { afterEach, describe, expect, it, vi } from 'vitest';
import { pushLayer, removeLayer } from '~/components/shared/dialogLayers';
import { useShortcuts } from '~/composables/useShortcuts';

const stops: (() => void)[] = [];
function register(config: Parameters<typeof useShortcuts>[0]) {
  const stop = useShortcuts(config);
  stops.push(stop);
  return stop;
}

function press(
  key: string,
  init: KeyboardEventInit = {},
  target: EventTarget = document.activeElement ?? document.body,
) {
  const event = new KeyboardEvent('keydown', {
    key,
    bubbles: true,
    cancelable: true,
    ...init,
  });
  target.dispatchEvent(event);
  return event;
}

// #308: the app's own shortcuts, in place of Nuxt UI's defineShortcuts.
describe('useShortcuts', () => {
  afterEach(() => {
    for (const stop of stops.splice(0)) stop();
    document.body.innerHTML = '';
  });

  it('runs a single key, and keeps it from the browser', () => {
    const slash = vi.fn();
    register({ '/': slash });
    const event = press('/');
    expect(slash).toHaveBeenCalledOnce();
    expect(event.defaultPrevented).toBe(true);
  });

  it('runs a chord of two keys pressed one after the other', () => {
    const tap = vi.fn();
    register({ 't-t': tap });
    press('t');
    expect(tap).not.toHaveBeenCalled();
    press('t');
    expect(tap).toHaveBeenCalledOnce();
  });

  it('names Space "space" in a chord', () => {
    const fit = vi.fn();
    register({ 'space-space': fit });
    press(' ');
    press(' ');
    expect(fit).toHaveBeenCalledOnce();
  });

  it('forgets the first key of a chord after a pause', () => {
    vi.useFakeTimers();
    const tap = vi.fn();
    register({ 't-t': tap });
    press('t');
    vi.advanceTimersByTime(1000);
    press('t');
    expect(tap).not.toHaveBeenCalled();
  });

  it('honors modifiers: meta is Ctrl off a Mac', () => {
    const undo = vi.fn();
    const redo = vi.fn();
    register({ meta_z: undo, meta_shift_z: redo });

    press('z');
    expect(undo).not.toHaveBeenCalled();

    press('z', { ctrlKey: true });
    expect(undo).toHaveBeenCalledOnce();
    expect(redo).not.toHaveBeenCalled();

    press('Z', { ctrlKey: true, shiftKey: true });
    expect(redo).toHaveBeenCalledOnce();
    expect(undo).toHaveBeenCalledOnce();

    press('z', { ctrlKey: true, altKey: true });
    expect(undo).toHaveBeenCalledOnce();
  });

  it('wants no modifiers on a plain letter', () => {
    const tap = vi.fn();
    register({ 's-a': tap, x: tap });
    press('x', { ctrlKey: true });
    press('X', { shiftKey: true });
    press('s', { ctrlKey: true });
    press('a');
    expect(tap).not.toHaveBeenCalled();
  });

  it('ignores keys while typing in an input, a textarea or editable text', () => {
    const slash = vi.fn();
    register({ '/': slash, 't-t': slash });
    const fields = [
      document.createElement('input'),
      document.createElement('textarea'),
      Object.assign(document.createElement('div'), {
        contentEditable: 'true',
      }),
    ];
    for (const field of fields) {
      document.body.append(field);
      field.tabIndex = 0;
      field.focus();
      expect(press('/', {}, field).defaultPrevented).toBe(false);
      press('t', {}, field);
      press('t', {}, field);
    }
    expect(slash).not.toHaveBeenCalled();
  });

  // #341: they acted on the board hidden behind the dialog.
  it.each([
    [true, 0],
    [false, 1],
  ])('with a dialog open, modal %s, runs %i times', (modal, times) => {
    const tap = vi.fn();
    register({ 't-t': tap });
    const el = document.createElement('div');
    const entry = { modal, dialog: el, layer: el };
    pushLayer(entry);
    press('t');
    press('t');
    removeLayer(entry);
    expect(tap).toHaveBeenCalledTimes(times);
  });

  it('stops listening once unregistered', () => {
    const slash = vi.fn();
    const stop = register({ '/': slash });
    stop();
    press('/');
    expect(slash).not.toHaveBeenCalled();
  });
});
