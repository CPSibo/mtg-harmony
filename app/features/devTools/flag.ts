/**
 * Whether a build carries the dev toolbox (#268): every build but `main`'s,
 * so local dev and preview, dev.mtg-harmony.com and Cloudflare's branch
 * previews. Cloudflare Pages names the branch in `CF_PAGES_BRANCH`;
 * `vite.config.ts` passes it in and sets `__DEV_TOOLS__` from the answer.
 * A production build from `main` then drops the toolbox from the bundle.
 */
export function devToolsEnabled(branch: string | undefined): boolean {
  return branch !== 'main';
}
