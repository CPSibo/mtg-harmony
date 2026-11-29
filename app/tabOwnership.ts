/**
 * One tab at a time owns the saved game (#285). Every store saves its whole
 * state, so two tabs saving would each write over the other's game.
 *
 * The owner holds a Web Lock. The newest tab takes over: it asks the owner
 * over a BroadcastChannel to save what's pending and stop, and starts once the
 * lock comes free, so it loads the game as the older tab left it. The older
 * tab covers itself with "open in another tab" and a **Use here** button,
 * which reloads it, so it takes the game back the same way.
 */
import { panelButton } from './startupRecovery';

export const TAB_LOCK = 'mtg-harmony';
const TAKE_OVER = 'take-over';
/** How long to wait for the owner to let go before taking the lock from it. */
const TAKEOVER_TIMEOUT_MS = 2000;

/** The part of `navigator.locks` used here. */
export interface TabLocks {
  request<T>(
    name: string,
    options: LockOptions,
    callback: (lock: Lock | null) => T | Promise<T>,
  ): Promise<unknown>;
}

export interface TabChannel {
  postMessage(data: unknown): void;
  onmessage: ((event: MessageEvent) => void) | null;
}

export interface ClaimSavesOptions {
  /** `navigator.locks`; undefined where the browser has none (or off HTTPS). */
  locks: TabLocks | undefined;
  channel: TabChannel | undefined;
  /** Writes pending saves now. */
  flush: () => void;
  /** Drops pending saves and ignores later ones. */
  stop: () => void;
  /** Called once this tab has handed the game to another tab. */
  onLost: () => void;
  takeoverTimeoutMs?: number;
}

/**
 * Resolves once this tab owns the saved game, taking it from the tab that
 * owns it now. Without Web Locks it resolves at once and saves as before.
 */
export async function claimSaves(options: ClaimSavesOptions): Promise<void> {
  const { locks, channel } = options;
  if (!locks) return;

  // Set while this tab holds the lock; calling it lets the lock go.
  let release: (() => void) | undefined;
  let lost = false;
  const lose = () => {
    if (lost) return;
    lost = true;
    options.stop();
    options.onLost();
  };

  if (channel)
    channel.onmessage = (event) => {
      if (event.data !== TAKE_OVER || !release) return;
      // Save before letting go: the newer tab loads once the lock is free.
      options.flush();
      lose();
      const letGo = release;
      release = undefined;
      letGo();
    };

  /** Requests the lock; true once held, false if `ifAvailable` found it taken. */
  const hold = (lockOptions: LockOptions) =>
    new Promise<boolean>((resolve, reject) => {
      locks
        .request(TAB_LOCK, lockOptions, (lock) => {
          if (!lock) return resolve(false);
          resolve(true);
          return new Promise<void>((letGo) => (release = letGo));
        })
        .catch((error: unknown) => {
          if (release) {
            // Taken by a tab that gave up waiting for this one. It owns the
            // save now, so don't write what's pending over it.
            release = undefined;
            lose();
          } else reject(error as Error);
        });
    });

  if (await hold({ ifAvailable: true })) return;

  channel?.postMessage(TAKE_OVER);
  const abort = new AbortController();
  const timer = setTimeout(
    () => abort.abort(),
    options.takeoverTimeoutMs ?? TAKEOVER_TIMEOUT_MS,
  );
  try {
    await hold({ signal: abort.signal });
  } catch {
    // The owner didn't answer (a frozen tab, or no BroadcastChannel).
    await hold({ steal: true });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Covers the page with "MTG Harmony is open in another tab" and a **Use
 * here** button that reloads it, which takes the game back. Plain DOM, like
 * the startup failure panel. Shown once.
 */
export function showOpenElsewhere(): void {
  if (document.querySelector('[data-open-elsewhere]')) return;
  document.getElementById('app')?.setAttribute('inert', '');

  const panel = document.createElement('div');
  panel.dataset.openElsewhere = '';
  panel.setAttribute('role', 'alertdialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-labelledby', 'open-elsewhere-title');
  panel.className =
    'fixed inset-0 z-[9999] flex items-center justify-center bg-zinc-950/95 p-6 text-zinc-100';

  const box = document.createElement('div');
  box.className = 'flex max-w-md flex-col gap-3';

  const title = document.createElement('h1');
  title.id = 'open-elsewhere-title';
  title.className = 'text-lg font-semibold';
  title.textContent = 'MTG Harmony is open in another tab';

  const text = document.createElement('p');
  text.className = 'text-sm text-zinc-300';
  text.textContent =
    'Only one tab can play at a time, so the two don’t save over each other. ' +
    'Your game moved to the newer tab. Use it here to move it back.';

  const use = panelButton('Use here', false, () => location.reload());
  const actions = document.createElement('div');
  actions.className = 'flex gap-2';
  actions.append(use);

  box.append(title, text, actions);
  panel.append(box);
  document.body.append(panel);
  use.focus();
}
