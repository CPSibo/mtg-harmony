# MTG Harmony

A static web app for playing [Discord, Lord of Disharmony](https://scryfall.com/card/sld/798/discord-lord-of-disharmony)
at the table: fetch random cards from Scryfall, cast them as tokens onto a pan-and-zoom board, and track them there.
Client-only (Vite + Vue 3 + Tailwind + Pinia + VueUse), state saved to `localStorage`.

These instructions add to the shared `AGENTS.md` one folder up and win where they disagree.

**Entry document:** [docs/architecture.md](docs/architecture.md). Domain terms: [docs/domain.md](docs/domain.md).
Player-facing overview: [README.md](README.md).

## Work cycle

Follow these steps for every work item (a GitHub issue):

1. `git fetch origin --prune`, then create a branch from `origin/dev` (see [Branches](#branches-and-deploys)). If
   the branch you were on shows `[gone]` in `git branch -vv` and `gh pr view <branch> --json state` says `MERGED`,
   delete it locally with `git branch -D <branch>`. Squash merges mean `git branch -d` always refuses, so check
   the PR state instead of relying on it.
2. Read the issue and the relevant docs and code.
3. Plan the work.
4. Ask any clarifying questions before starting, and wait for the answers.
5. Write red-green unit tests for the work: failing first, then passing. Skip this step when the change has nothing
   unit-testable (docs, config, CI), and say so in the PR.
6. Implement the work, and bump the version (see [Versioning](#versioning)).
7. Run every check in the [Definition of Done](#definition-of-done) locally.
8. `git fetch origin` and merge `origin/dev` again in case anything landed meanwhile. If anything came in, re-bump
   the version from `dev`'s and re-run step 7.
9. Push the branch and open a **draft** PR against `dev`. Link the issue (`Closes #N`) and any other issues, docs or
   artifacts of note. Label the PR with its type (`enhancement`, `bug`, `documentation`, `chore`, `refactor` or
   `test`): release notes are grouped by it. Say in the PR which bump you made and why.
10. Before handing the task back, stop everything you started: dev and preview servers, background processes,
    containers, and browser tabs or panes. Check nothing still listens on the ports you used (`3000`, `4173`,
    `5173`), and delete temporary files outside the scratchpad. Stopping a background task can leave its child
    process running, so check the port rather than trusting the task's status.

## Definition of Done

```bash
npm run format        # then commit any changes it makes
npm run lint
npm run typecheck
npm test
npm run build         # production build into dist/
node scripts/version/check.mjs origin/dev   # after git fetch origin
```

The last line checks the version is one bump from `dev`'s (see [Versioning](#versioning)). The bump is once per
branch, not per commit: later commits on the branch keep it, and it's redone only when merging `dev` brings in
another bump.

`npm run test:e2e` runs the Playwright tests (CI runs them too). Run `npx playwright install chromium` once first.

## Versioning

Every PR to `dev` bumps the version in `package.json` exactly once, from `dev`'s version, with
`npm version <x.y.z> --no-git-tag-version` (it updates the lockfile too). CI's `version` job fails otherwise.

| Change                                                              | Bump  |
| ------------------------------------------------------------------- | ----- |
| No change to intended behavior (fixes, refactors, docs, tests, CI)  | patch |
| A behavior change or addition                                       | minor |
| A breaking change (e.g. saved data or settings that no longer load) | major |

mtg-harmony.com has had users since 1.0.0, so a change to a saved shape needs a migration (see Stores and persistence in
[docs/architecture.md](docs/architecture.md)).

Open branches can bump from the same version. Git merges the identical lines without a conflict, so the second PR
would land without a bump. Re-bump whenever you merge `dev` in. The `version` job only re-runs on a push, so update
a PR's branch from `dev` before merging it if another bump has landed since.

## Unit tests

- Vitest, in `test/unit/` mirroring `app/`. The config reuses `vite.config.ts`, so imports resolve as in the app.
- Tests run in happy-dom. `test/unit/setup.ts` gives each test empty `localStorage`, an empty IndexedDB
  (`fake-indexeddb`; happy-dom has none), real timers and a fresh Pinia, so a store created in a test starts from
  its defaults. Await the event log's `settled()` before checking its archive.
- Mock Scryfall at the module boundary (`vi.mock('~/composables/useScryfall', …)`). Tests never hit the network.
- Build cards with `test/unit/fixtures/cards.ts` and put them on the board with `putOnBoard` from
  `test/unit/fixtures/board.ts`. To watch or break storage writes, use `stubStorage()` from
  `test/unit/fixtures/storage.ts`; spying on `Storage.prototype` leaks between tests under happy-dom.
- Component tests mount with `mountInApp` from `test/unit/fixtures/mount.ts` (`@vue/test-utils` and the test's
  Pinia, attached to the document). Modals and slideovers teleport to
  `document.body`, so query the document (`buttonNamed`), not the wrapper, and call `unmountAll` in `afterEach`.
  Test a component where its logic lives in it; gestures and layout stay with the end-to-end tests.
- A test for a known, unfixed bug asserts the correct behavior and is marked `it.fails`, with the issue number
  in its name. When the fix lands it fails loudly; change it to `it`.

## End-to-end tests

- Playwright, in `test/e2e/`, Chromium only. It runs against `vite preview` of a fresh production build on port
  4173, not the dev server.
- Locally Playwright reuses whatever already listens on 4173, which may be a stale build. Stop old preview
  servers before running it.
- Mock Scryfall with `page.route` (see `mockScryfall` in `test/e2e/smoke.spec.ts`): API calls and card images.
  Tests never hit the network.
- Service workers are blocked (`serviceWorkers: 'block'`), since requests they make skip `page.route`. A test of
  offline behavior allows them with `test.use({ serviceWorkers: 'allow' })`.
- Every test starts as a returning visitor: `playwright.config.ts` seeds the tour's seen flag, so the first-visit
  intro (#110) stays closed. A test of the intro or tour clears it with `test.use({ storageState: { cookies: [],
origins: [] } })`.
- Prefer role-based locators (`getByRole`). Board cards expose `role="img"` named after the card.
- Tests run with `prefers-reduced-motion: reduce`, so the app skips its animations (#212). Measuring or focusing a
  card mid-animation flakes: a cast card is hidden while its copy flies in, and boxes move while attaching or
  tapping. A test of an animation itself opts back in with `test.use({ reducedMotion: 'no-preference' })`.
- A test blocked by a known bug uses `test.fixme(true, '…: #N')`.

## Node version

- `.node-version` is the single source of the Node version. CI reads it (`node-version-file`), Cloudflare Pages
  reads it, and fnm uses it locally. Don't set a `NODE_VERSION` variable in the Pages project: it overrides the
  file. `package.json` `engines` mirrors it but nothing reads it for version selection.
- A major-only value works everywhere: Cloudflare's build image (asdf/node-build) installs the newest release of
  that major, and brings its own npm 10 rather than the npm bundled with Node.
- Check `node -v` before running the Definition of Done; it must be 26.x.
- npm 12 (bundled with Node 26) refuses to re-resolve one optional Tailwind package (`EALLOWREMOTE` on
  `@tailwindcss/oxide-wasm32-wasi`). `npm ci` is unaffected. When changing dependencies, run
  `npm install --allow-remote=all`.

## Dependencies

Renovate (`renovate.json`) opens dependency PRs against `dev` on Monday mornings (UTC), at most five at a time, for
releases at least 3 days old. Dev tooling minors, GitHub Actions, Vue, and Vite with Vitest are grouped; a Node
major moves `.node-version`, `engines` and `@types/node` together. Lockfile maintenance runs monthly. It updates the
lockfile with npm 10, as Cloudflare does, which avoids npm 12's `EALLOWREMOTE`.

Treat a Renovate PR like any other: run the [Definition of Done](#definition-of-done) on its branch. Some updates
need a generated file refreshed, and their PR says which: `npm run icons:lucide` for Lucide,
`npm run fonts:mana` for mana-font.

## Reactivity

Start non-reactive, and make something reactive only when something needs to react to it. Each step up costs
more, so pick the lowest that works and say in a comment why when it isn't obvious:

1. A `const` or plain `let`, or frozen data (`Object.freeze`, `markRaw` for objects that end up inside reactive
   state). For data set often but only read on demand, like the board's view and stack sizes.
2. `shallowRef`, with `triggerRef` after changes in place. For large or append-only data, like the event log.
3. `ref` or `computed`. For values the template or a watcher reads.
4. A `deep` watch. Only over small state that changes in place, never over Scryfall data or anything that
   changes every frame.

Write to the store at the end of a gesture (drag, pan, zoom), not on every frame. Measure on the production
build before and after a reactivity change, and put the numbers in the PR.

## Imports

There are no auto-imports. Import every component, composable and Vue API explicitly; `~` points to `app/`.

- Buttons and icons are the app's own (#304): `AppButton` (`~/components/shared/AppButton.vue`) and `AppIcon`
  (`~/components/shared/AppIcon`, or a `<span class="i-lucide-…">`).
- So are dialogs (`AppDialog`, on `<dialog>`), menus (`AppMenu`, on the Popover API), the palette's combobox
  (`AppCombobox`), toasts (`useToast`) and shortcuts (`useShortcuts`), all in `~/components/shared/` or
  `~/composables/` (#305–#308).
- Form controls are the app's own too (#309), in `~/components/shared/`: `AppInput`, `AppInputNumber`,
  `AppSwitch`, `AppSlider`, `AppSelect` (a native `<select>`), `AppTabs`, `AppPagination` and `AppKbd`. Wrap a
  setting in `AppFormField`, which labels and describes the control inside it. A multiple choice is an `AppMenu`
  with `checked` items.
- There is no UI kit (#310). Style with Tailwind and the semantic colors in `app/assets/css/main.css`
  (`text-muted`, `bg-elevated`, `ring-accented`, `primary` and so on).

## Branches and deploys

- `dev` is the trunk. PRs target `dev` and are squash-merged by the owner. Never push to `dev` or `main`.
- Branch names: `<type>/<issue>-<slug>`, e.g. `feat/33-copy-variants`, `bug/24-duplicate-card-ids`. Types: `feat`,
  `bug`, `docs`, `chore`, `refactor`, `test`.
- GitHub deletes a PR's remote branch when it merges. Local branches are cleaned up in step 1 of the work cycle.
- Cloudflare Pages builds through its git integration: `main` deploys to mtg-harmony.com, `dev` to
  dev.mtg-harmony.com. Work targets `dev` only; the owner releases to `main`, which has users.
- Work items are GitHub issues, grouped by milestone and labeled by type and `area:*`.

## Owner decisions (don't relitigate)

- A board card is a token unless it mirrors a physical card on the table (`isToken`). There is no library, hand,
  graveyard or exile, so don't add zones.
- The app is plain Vite + Vue 3, not Nuxt. Don't bring back Nuxt-only features (Nuxt modules, auto-imports,
  `#app`/`#imports` APIs, file-based routing).

## Generated assets

- Icons are CSS classes in `app/assets/css/icons.css`, one per Lucide icon used, drawn as a mask in the text
  color. After using a new `i-lucide-*` icon (or upgrading Lucide), run `npm run icons:lucide`. A unit
  test fails until you do. Don't edit the file by hand.
- `app/assets/css/mana.css` and `app/assets/fonts/mana.woff2` are a mana-font subset. Run `npm run fonts:mana`
  after upgrading mana-font or naming a new `ms-ability-*`/`ms-counter-*` class. Of the loyalty and defense
  families it keeps only the frames the board draws (`ms-loyalty-start`, `ms-defense`, `ms-defense-border`). Don't edit them by hand.
- The Add Card and Event log windows, the intro and tour, and the IndexedDB archive load on first use. Import them with a dynamic
  `import()` of the component file itself (e.g. `~/features/addCard/components/AddCardWindow.vue`), not through
  the feature's `index.ts`, or they land back in the startup bundle.
