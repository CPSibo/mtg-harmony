import { afterEach, describe, expect, it, vi } from 'vitest';
import { claimSaves, showOpenElsewhere, type TabChannel } from '~/tabOwnership';
import { FakeLocks } from './fixtures/locks';

/** Channels between fake tabs. Messages arrive on a later task, as in a browser. */
function channelHub() {
  const open = new Set<TabChannel & { deaf: boolean }>();
  return {
    channel(): TabChannel & { deaf: boolean } {
      const channel = {
        deaf: false,
        onmessage: null as TabChannel['onmessage'],
        postMessage(data: unknown) {
          for (const other of open)
            if (other !== channel)
              setTimeout(() => {
                if (!other.deaf) other.onmessage?.({ data } as MessageEvent);
              });
        },
      };
      open.add(channel);
      return channel;
    },
  };
}

function openTab(
  locks: FakeLocks | undefined,
  channel: TabChannel,
  log: string[] = [],
  name = 'tab',
) {
  const tab = {
    flush: vi.fn(() => log.push(`${name} flush`)),
    stop: vi.fn(() => log.push(`${name} stop`)),
    onLost: vi.fn(() => log.push(`${name} lost`)),
    claimed: undefined as unknown as Promise<void>,
  };
  tab.claimed = claimSaves({
    locks,
    channel,
    flush: tab.flush,
    stop: tab.stop,
    onLost: tab.onLost,
    takeoverTimeoutMs: 50,
  }).then(() => {
    log.push(`${name} owns`);
  });
  return tab;
}

afterEach(() => {
  document.body.innerHTML = '';
});

// #285: a second tab used to write its copy of the game over the first's.
describe('claimSaves', () => {
  it('lets a lone tab save straight away', async () => {
    const locks = new FakeLocks();
    const tab = openTab(locks, channelHub().channel());

    await tab.claimed;

    expect(locks.held).toBe(true);
    expect(tab.onLost).not.toHaveBeenCalled();
  });

  it('hands the save to a newer tab once the older one has saved and stopped', async () => {
    const locks = new FakeLocks();
    const hub = channelHub();
    const log: string[] = [];
    const older = openTab(locks, hub.channel(), log, 'older');
    await older.claimed;

    const newer = openTab(locks, hub.channel(), log, 'newer');
    await newer.claimed;

    expect(log).toEqual([
      'older owns',
      'older flush',
      'older stop',
      'older lost',
      'newer owns',
    ]);
    expect(locks.held).toBe(true);
  });

  it('lets the older tab take the save back', async () => {
    const locks = new FakeLocks();
    const hub = channelHub();
    const log: string[] = [];
    await openTab(locks, hub.channel(), log, 'first').claimed;
    const second = openTab(locks, hub.channel(), log, 'second');
    await second.claimed;

    // Use here reloads the first tab, which claims again as the newest.
    await openTab(locks, hub.channel(), log, 'first again').claimed;

    expect(second.flush).toHaveBeenCalled();
    expect(second.onLost).toHaveBeenCalled();
    expect(log.at(-1)).toBe('first again owns');
  });

  it("takes the save from a tab that doesn't answer, which then stops", async () => {
    const locks = new FakeLocks();
    const hub = channelHub();
    const frozenChannel = hub.channel();
    const frozen = openTab(locks, frozenChannel);
    await frozen.claimed;
    frozenChannel.deaf = true;

    const newer = openTab(locks, hub.channel());
    await newer.claimed;

    expect(locks.held).toBe(true);
    await vi.waitFor(() => expect(frozen.onLost).toHaveBeenCalled());
    expect(frozen.stop).toHaveBeenCalled();
    // Another tab owns the save now: writing it would undo that tab's.
    expect(frozen.flush).not.toHaveBeenCalled();
  });

  it('saves as before where the browser has no Web Locks', async () => {
    const tab = openTab(undefined, channelHub().channel());

    await expect(tab.claimed).resolves.toBeUndefined();
    expect(tab.onLost).not.toHaveBeenCalled();
  });
});

describe('showOpenElsewhere', () => {
  it('says the app is open in another tab and offers Use here', () => {
    showOpenElsewhere();

    const panel = document.querySelector('[role="alertdialog"]')!;
    expect(panel.textContent).toContain('open in another tab');
    const buttons = [...panel.querySelectorAll('button')].map(
      (b) => b.textContent,
    );
    expect(buttons).toEqual(['Use here']);
  });

  it('shows the screen once', () => {
    showOpenElsewhere();
    showOpenElsewhere();

    expect(document.querySelectorAll('[role="alertdialog"]')).toHaveLength(1);
  });
});
