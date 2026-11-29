import { describe, expect, it } from 'vitest';
import { devToolsEnabled } from '~/features/devTools/flag';

describe('devToolsEnabled (#268)', () => {
  it('leaves the toolbox out of builds from main', () => {
    expect(devToolsEnabled('main')).toBe(false);
  });

  it('builds it into dev, branch previews and local builds', () => {
    expect(devToolsEnabled('dev')).toBe(true);
    expect(devToolsEnabled('feat/266-on-deck-card-aspects')).toBe(true);
    expect(devToolsEnabled(undefined)).toBe(true);
  });
});
