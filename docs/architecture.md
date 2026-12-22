# Architecture

How MTG Harmony is put together. Start here before changing code. The words the code uses for game concepts are
defined in [domain.md](domain.md).

## Shape of the app

A single-page, client-only Vue 3 app built with Vite. There is no server and no router. All state lives in Pinia
stores and is saved to `localStorage`. Cloudflare Pages serves the static build from `dist/`.

| Piece       | Choice                                                                                                                                                       |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Framework   | Vue 3 (`<script setup>`, TypeScript), mounted from `app/main.ts` into `index.html`                                                                           |
| UI          | The app's own components in `components/shared/` (dialogs, menus, combobox, toasts, form controls), on the platform's `<dialog>` and Popover API (#300)      |
| State       | Pinia setup stores                                                                                                                                           |
| Utilities   | VueUse                                                                                                                                                       |
| Styling     | Tailwind v4 (`app/assets/css/main.css`), dark only (#303), Lucide icons as CSS classes (`npm run icons:lucide`), a `mana-font` subset (`npm run fonts:mana`) |
| Card data   | The [Scryfall API](https://scryfall.com/docs/api), called directly from the browser                                                                          |
| Persistence | `localStorage`, serialized with [devalue](https://github.com/Rich-Harris/devalue); past games in IndexedDB via [idb](https://github.com/jakearchibald/idb)   |

Every component, composable and Vue API is imported explicitly. `~` points to `app/`.

`App.vue` is the whole page: the board, the corner buttons, the command palette, the Add Card window, and the
confirmation dialogs. Settings, About and the confirmation dialogs are loaded lazily with `defineAsyncComponent`;
Settings and About mount the first time they open.

`App.vue` also runs `useKeepScreenAwake`, which holds a screen wake lock while **Keep screen awake** is on. Browsers
drop the lock when the page is hidden or on battery saver, and may refuse a request made without a recent tap. So it
asks again when the page comes back into view or gets focus, and when the lock drops while the page is shown. After a
refusal it asks again on the next tap or key press. It doesn't use VueUse's `useWakeLock`, which counted a dropped
lock as active after one failed request (#174). `wakeLockStatus` tells Settings whether the lock is held. The Wake Lock
API needs HTTPS; without it the switch is disabled.

With **Show card images** off, cards render as text (`components/shared/CardText.vue`: name, mana cost as mana-font
symbols via `utils/manaSymbols.ts`, type line, P/T) on the board, in On-deck and in card details. Add Card results
and the event log drop their thumbnails, and the fetcher preloads no images. Cards cast again from the log have no
mana cost or P/T to show: the log keeps only the name, image and links.

**Show card images** and **Preload card image** start off when the browser asks to save data (`utils/saveData.ts`,
#242): the `prefers-reduced-data: reduce` media feature, which no browser ships unflagged yet, or Chromium's
`navigator.connection.saveData`. They follow the browser until settings are first saved, and **Reset app** asks again.

## Folder layout

```text
app/
  features/        Vertical slices: each owns its store, components and widget
    addCard/       Manual card search (store, window, widget)
    battlefield/   The board's state: stacks, z-order, attaching, save/load
    devTools/      The dev toolbox, left out of builds from main
    discordFetcher/ Random-card fetching and the On-deck panel
    eventLog/      The event log: entry types, card snapshots, the store
    palette/       The command palette
    tour/          The first-visit intro and the tour
    widgets/       The widget registry that feeds the palette and keyboard shortcuts
  components/      Shared and layout components: the board, cards, corner buttons, dialogs
  composables/     useScryfall, useLocalStorage, usePanAndZoom, useScaledDraggable, useReset
  stores/          App-wide stores: settings, inputMode
  types/           PlayArea (the board model), Scryfall, MtgConcepts (the modifier list)
public/            Served as-is: favicon, og-image.png (the social preview), manifest.webmanifest, icons/
scripts/og-image/  Source of og-image.png. Edit og-image.html, then `npm run og-image`
scripts/icons/     Source of public/icons/ and favicon.ico (`npm run icons`), and the Lucide icon classes (`npm run icons:lucide`)
scripts/fonts/     Builds the mana-font subset in app/assets/ (`npm run fonts:mana`)
```

A feature exports its public surface from its `index.ts`. Import from the feature (`~/features/battlefield`), not
from files inside it.

## Widgets, commands and the palette

A **widget** is how a feature contributes to the shared UI. It is a plain object (`WidgetDefinition` in
`features/widgets/types.ts`) with commands and, optionally, settings:

```ts
{
  id: 'addCard',
  label: 'Add Card',
  icon: 'i-lucide-plus',
  commands: [
    { id: 'addCard.open', label: 'Add card to battlefield', icon: 'i-lucide-plus', kbds: 'b-a', execute: … },
  ],
}
```

The flow:

1. A feature builds its widget from its store (`createAddCardWidget(store)`).
2. A small component (`AddCardWidgetComponent.vue`) registers it with `useWidgetRegistry()` on mount and
   unregisters it on unmount.
3. `register()` binds each command's `kbds` with `useShortcuts` (`composables/useShortcuts.ts`, #308), in the syntax
   of Nuxt UI's `defineShortcuts`, which it replaced. Chords use a dash: `b-a` means "b, then a" within 800 ms.
   Modifiers use an underscore: `meta_shift_z` (`meta` is Ctrl off a Mac). Space is `space`. Keys typed into a text
   field or editable text are ignored, and so is every key while a modal dialog is open (#341). It returns the
   function that unregisters them.
4. The registry's `paletteGroups` turns every widget into a group of `AppCombobox` items. The palette
   (`features/palette/components/FloatingBar.vue`) opens with `/` or the search button at the top of the screen.

`AppCombobox` (`components/shared/AppCombobox.vue`, #307) is the palette's search, and Add Card's. It follows the
ARIA combobox-with-listbox pattern. Focus stays in the text box, and `aria-activedescendant` names the active option.
The arrow keys move it, Enter runs it, and Escape clears the box, then backs out of a page of choices, then closes the
window. Its matcher (`comboboxMatch.ts`) is case-insensitive and ranks an exact label first, then a label prefix, then
a word prefix, then any substring, then matches in the description. A query of several words matches when each word
does. The best match comes first, and so does its group. Every match is listed: the palette is a few dozen commands,
so there's no limit and no virtualizing. A command's `choices` open as a page of their own. Add Card's group is marked
`ignoreFilter`, as Scryfall has already searched it.

A command that needs a component (its window, its confirm modal, its pan and zoom) registers from that component
with `useWidget(definition)`, which does steps 2 and the unregister for it. The board (`Board.vue`), On-deck
(`SidePanel.vue`) and the app menu's actions (`App.vue`) register this way.

Widgets with commands: Add Card, the event log, Board, Find, Select, Arrange, On-deck and App. Widgets have no settings of their own: the
settings dialog binds to the stores directly.

| Shortcut              | Command                                                   |
| --------------------- | --------------------------------------------------------- |
| `/`                   | Open the palette                                          |
| `b-a`                 | Add card                                                  |
| `e-l`                 | Event log                                                 |
| `Ctrl+Z` / `Cmd+Z`    | Undo the last structural change (#215)                    |
| `Ctrl+Shift+Z`        | Redo it (`Cmd+Shift+Z` on a Mac)                          |
| `u-u`                 | Untap all                                                 |
| `z-f` / `z-s` / `z-r` | Zoom to fit all cards / to the selection / reset the view |
| `s-m`                 | Selection mode on or off                                  |
| `o-o`                 | Show or hide On-deck                                      |
| `o-n` / `o-p`         | Next / previous On-deck card                              |
| `o-c` / `o-g`         | Cast the On-deck card to the board / to the graveyard     |
| `o-t`                 | Show the On-deck card's next side or turn                 |
| `f-b`                 | Find on board                                             |
| `a-a`                 | Smart arrange every card, then zoom to fit                |
| `Space Space`         | The same as `a-a` (a setting, on by default)              |
| `s-a` / `s-i`         | Select all / invert the selection                         |
| `s-t` / `s-u`         | Select tapped / untapped                                  |
| `s-n`                 | Select every card with the same name as the selection     |
| `s-y`                 | Select by type                                            |
| `t-t`                 | Tap or untap the selection                                |
| `c-c`                 | Counters and keywords on the selection                    |
| `r-r`                 | Remove the selection (asks first)                         |
| `p-p`                 | Proliferate the selection                                 |

### Commands that depend on the selection

A command may have:

- `enabled()`: whether it applies now. The palette hides it, and its shortcut does nothing, while this is false. It's
  read reactively, so it should read reactive state (usually the selection store).
- `scope: 'selection'`: it acts on the selected stacks (`useSelectionStore().stacks()`). The palette lists these in
  one **Selection** group at the top, whichever widget they come from.
- `bar: 'button' | 'menu'`: where the selection bar shows it, as a button or in its "More…" menu. Without it, a
  selection command is in the palette only.
- `keepsSelectionMode`: running it leaves selection mode on. Any other command that isn't `scope: 'selection'`
  turns selection mode off when it runs, from the palette or its shortcut (#235). The commands that build a
  selection (Select all, tapped, by type…) keep it.
- `shortcutGuard()`: a check made only for the shortcut. `Space Space` uses it to stay out of the way of a focused
  button or field, which Space presses. The board blurs a focused element outside it on a press, so a click on the
  board is enough to use it.
- `label` may be a function, for a label that follows the state (Tap or Untap).
- `toast()`: an info toast saying what it did ("Tapped 3 cards"), read just before it runs so it can count or name
  what it acts on. A choice can have its own. Commands that ask for more (Add card, Find, Select by type, Attach
  all to…) or open something (On-deck, the event log, a window or a confirm) have none. The toast's id is the
  command's, so running it again bumps the one showing rather than stacking another. All runs go through the
  registry's `run`, from the palette, a shortcut or the selection bar. The same action done another way (a stack's
  own buttons, card details, the remove confirms, the top bar's tap button, creating a token) shows the same toast
  under the same id, through `useActionToast`. `cardsLabel` names one card and counts more. Tapping or untapping
  toasts only for several cards: one card turning says enough.
- `undoable`: a structural board change undo can take back (#215), such as Copy and Explode. Its toast gets an
  Undo button. `useActionToast`'s fourth argument does the same for the same actions done another way.
- `icon` is a Lucide class name (`i-lucide-…`) or a component. `manaIcon('ms-tap')` makes a mana-font symbol one,
  so Tap and Counters show the symbols card details uses; it takes a getter for one that follows the state.

A widget may have:

- `order`: where its group sits in the palette, lowest first: Add card, On-deck, Board, Select, Find, Arrange,
  Event log, App. Groups without one come last, in the order they registered.
- `hideWithSelection`: its group leaves the palette while anything is selected (Add card, On-deck, Find, Event log
  and App). Its shortcuts still work.

Selection mode also turns off when On-deck opens, when a stack's own actions are used, when a stack outside the
selection is dragged, when a box drawn on the board ends (whether it caught anything or not), and when the board is
left empty (#237). The top bar's tap button taps or untaps the selection while there is one, and untaps every
card otherwise. On-deck's Next and Previous open the panel to show the card; its other commands work with it shut.

The selection bar (`SelectionBar.vue`) sits in the top row of buttons, at their size, and holds the selection mode
button, which shows the count: "Selecting (3)". Off with nothing selected, it's only that button. Its menus have
bigger entries on touch and small screens. Below 1400px the row has no room for it beside the
search button, so it opens as a tray under the row.

The top row (`GlobalButtons.vue`) holds On-deck, the palette's search button (`FloatingBar.vue`), the selection
bar, Undo, Tap and the menu. From 640px up, the search button sits in the middle of the screen. Below that it
joins the row after On-deck, without its `/` hint, On-deck shows only its icon and the gaps shrink, so the row
fits a 360px phone with a selection count showing (#240).

There's no separate "active card": a plain tap or click on a stack, or Tab onto its card, selects just that stack,
and selection commands act on it. A drag, a double tap (which opens the card), and mouse focus left over from a click
don't select. The selection bar opens for any selection, a single tapped stack included, whether or not selection
mode is on (#237). Board selection commands (Show card details, Clear selection) register from `Board.vue`.

## Stores and persistence

Each persisted store follows the same pattern:

```ts
const STORAGE_KEY = 'mtg-harmony_<name>';

function save() { useLocalStorage().save(STORAGE_KEY, { …state }); }
function load(): boolean { const data = useLocalStorage().load(STORAGE_KEY); … validate each field … }

load();                 // On creation
watch([…state], save);  // On every change; deep only where data changes in place
```

- Only the battlefield's `stacks` and `zOrder` are deep-watched, because board cards change in place. On-deck's
  queue and shown card are only ever replaced, so they're shallow refs (the queue is triggered after a push or
  shift). The board center is watched shallowly, so a pan doesn't walk every card.

- **Versions (#154).** Every save is stamped with its store's `SAVE_VERSION` (`useLocalStorage().save(key,
value, version)`), and `load(key, version)` ignores, with a warning, a save of any other version or none. A
  store that changes its saved shape bumps its version, and either lets old saves go or migrates them before
  loading. Archived games carry `RECORD_VERSION` the same way; `loadArchive()` skips other versions.
- **What `load()` checks.** Each top-level field's type, and every board card and stack: a stack needs an ID,
  a position, a valid primary card and `Set`s of attachments and unders; a card needs an ID, Scryfall data with
  an ID and name that `cardData()` can trim, `tapped`, `faceNumber` and a `Map` of modifiers. A malformed stack
  or primary card drops the stack; a malformed attachment, under or On-deck card drops just that card; an unknown
  modifier key drops just that modifier, and a malformed custom P/T just itself. Each drop is logged with `console.warn`. Event log entries need an ID,
  time, game ID and known type. Settings are checked value by value.
- **If the app still can't start**, `main.ts`'s `errorHandler` catches the error and `startupRecovery.ts` covers
  the page with what went wrong, **Reload** and **Reset app data** (deletes every `mtg-harmony_*` key and the
  archive, then reloads). Errors after startup are only logged.
- Stores build their defaults from a `createDefaults()` factory where the defaults hold objects or arrays, so no
  two store instances share them.
- `reset()` returns a store to its defaults, but for the battlefield's `center`, which follows the view. `useReset()` builds the menu's three levels from these: **Clear
  board** (the cards on the battlefield, for board wipes; grid snapping stays on, #340), **New game** (plus On-deck's queue and shown card, and a new game in the
  event log) and **Reset app** (plus settings, the input mode, the tour's seen flag and the whole event log). Each shows one toast. Every setting,
  On-deck's batch size, minimum queue and image preload included, lives in `useSettingsStore`, so Reset app
  restores them all (#159); the input mode goes back to its guess from the device.

| Key                          | Store                    | Holds                                                                        |
| ---------------------------- | ------------------------ | ---------------------------------------------------------------------------- |
| `mtg-harmony_battlefield`    | `useBattlefieldStore`    | Stacks, z-order, board center, snap size                                     |
| `mtg-harmony_discordFetcher` | `useDiscordFetcherStore` | Queued cards, the shown card, the place in history                           |
| `mtg-harmony_settings`       | `useSettingsStore`       | App settings, On-deck's included                                             |
| `mtg-harmony_inputMode`      | `useInputModeStore`      | Last input mode (touch or cursor)                                            |
| `mtg-harmony_eventLog`       | `useEventLogStore`       | The current game's log entries, finished games not yet archived, the game ID |
| `mtg-harmony_tour`           | `useTourStore`           | Whether the intro and tour have been seen                                    |

`useLocalStorage` serializes with **devalue**, not JSON, because the board model has `Set`s and cycles: a card
points to its stack (`BoardCard.stack`), and the stack points back to the card. devalue keeps both, so a loaded
board has the same object graph it was saved with.

Retired keys are listed in `RETIRED_STORAGE_KEYS` and deleted on startup (`removeRetiredStorage()` in `App.vue`).
Until v1 there are no users to protect, so a key or stored shape can change without migrating old saves.

Saves are debounced per key: a burst of changes writes once, 200 ms after the last one, with the latest state.
`App.vue` writes any pending saves straight away when the page is hidden (`pagehide`, `visibilitychange`), so the
last change isn't lost when a phone kills the tab. If a write fails, the error is logged and the first failure in
a session shows a toast.

### One tab at a time

Each store saves its whole state, so two tabs saving would write over each other's game (#285). One tab owns the save
(`app/tabOwnership.ts`), and the newest tab wins:

1. `main.ts` mounts the app only once `claimSaves()` resolves. A lone tab gets the `mtg-harmony` Web Lock straight
   away (`ifAvailable`).
2. If another tab holds it, the new tab posts `take-over` on the `mtg-harmony` BroadcastChannel and waits for the
   lock.
3. The owner writes its pending saves (`flushSaves`), stops saving (`stopSaving`: later saves and removes are
   dropped), covers itself with **MTG Harmony is open in another tab**, and lets the lock go. The new tab then loads
   the game as the older tab left it.
4. **Use here** on the cover reloads that tab, which takes the game back the same way.

If the owner doesn't answer within 2 s (a frozen tab), the new tab steals the lock. The old tab then stops saving
without flushing, since its pending saves would undo the new owner's. A background tab still gets the message (Chrome
doesn't freeze a tab that holds a Web Lock), so it's already covered when it comes back into view. A tab the browser
discarded reloads when it's shown again, and so takes the game over as the newest tab. Without Web Locks (an old
browser, or off HTTPS away from `localhost`), tabs save as they did before.

## The board

`components/playArea/Board.vue` renders a fixed 5000 × 5000 px canvas inside a full-screen wrapper. The canvas is
moved and scaled with a single CSS `transform`. The grid and vignette behind it are viewport-sized CSS backgrounds
(`.board-layer`s) that follow the pan and zoom through CSS variables, so a pan or zoom never repaints a
5000 px layer. While panning, the board is its own GPU layer (`will-change: transform`); not otherwise, because a
layer kept through a zoom stays rastered at the old scale and blurs. The wrapper is `overflow: clip`, not `hidden`: a hidden box can
still be scrolled, and focusing a card partly off-screen scrolled it, shifting every card behind the pan's back
(#212).

### Board background (`features/boardBackground`)

The themed background (#246, on by default) replaces the grid lines in the same backdrop. It's built from the
`boardColors` setting (W, U, B, R, G and C; none is a neutral board), or, with **Match the board**
(`boardColorsAuto`, on by default) on, from the sum of the color identities of every card on the board, a colorless card adding C
(`useBoardColors`). That follows cards entering and leaving, and only rebuilds the tiles when the colors change.
`cardData()` keeps Scryfall's `color_identity` for it; cards saved before then add nothing.

- **Lattice tile**: one SVG, a diagonal lattice with a medallion per cell holding the color's emblem. Each emblem is
  drawn once in `<defs>` and placed with `<use>`. The **Emblem style** setting (`boardEmblemStyle`, #250) picks how
  they're drawn (`emblems/`, one module per style, listed in picker order in `emblems/index.ts`): art deco,
  constellations, knotwork, carved stone, brushed line art, or the mana-font symbols in four treatments (colored
  outlines are the default).
  Every style draws fills only, in a 200 × 200 box, which the tile colors with a radial gradient (the outlined mana
  symbols use the gradient as a stroke too); none draws its own outer circle, since the lattice rings each one. The
  shapes are computed from paths (`geometry.ts`), woven or brushed where the style needs it, and each emblem is kept
  once drawn. The mana symbols are read from `mana-font/svg/*.svg` at build time and scaled into their path data,
  so the gradient, set in tile units, still lines up. Each style's module loads on demand (#325): the background
  build calls `loadEmblemStyles([style])` before drawing, and `emblemBody` throws for a style not loaded yet. The
  style picker loads them all as it opens and previews each style with `emblemPreview`. With 3 or more colors, `shuffleLayout` lays them over an
  8 × 8-cell block so no neighbors match, from a fixed seed; 2 make a checkerboard. The SVG is rendered into a
  PNG (`rasterUrl`) and that's what's set: panning moves the background every frame, and a browser may draw a large
  SVG with clips and masks from scratch each time, where a bitmap is only a texture. It's rasterized through
  `createImageBitmap`, which Chrome does off the main thread (drawn onto a canvas, a 3200 px tile held it for
  about 50 ms), and encoded from there. It's rendered for the zoom
  times the pixel ratio, rounded up to a power of √2 and capped at 4096 px, and rendered again once the zoom
  rests (300 ms) at a value that needs another step. The new level crossfades in over 300 ms: the old and new
  tiles sit in an isolated group, the old one blended with `plus-lighter`, so the semi-transparent lines neither
  double nor dim midway. The last 6 levels for the selection are kept (a few MB of PNG each at most), so zooming
  back to one swaps it in at once: no rendering, no crossfade, and no wait for the zoom to rest. Where rendering fails, the SVG is set.
- **Spotlights**: soft radial glows, one color each, repeating to the board's edges. They're computed as pixels
  into a small PNG (one pixel per 16 board px) that the browser scales up, not drawn as SVG or canvas gradients:
  the browser dithers those, and once the image is scaled the noise smears into faint stripes.
  The **Color wash** setting (`boardSpotlightsEnabled`, off by default) leaves them out.
- **Palette**: one set of colors (`DARK_PALETTE` in `colors.ts`, `DARK_SPOTLIGHTS` in `spotlights.ts`), since the
  app is dark only (#303).

`useBoardBackground` sets the tiles as CSS variables on a wrapper around the backdrop, not through `:style`: Vue
re-sets every property of a bound style each render, and the board renders on every frame of a pan. Pan and zoom
only change `--x`, `--y` and `--s`, set once on a wrapper the layers inherit them from; the tiles are rebuilt only
when the selection changes.

The backdrop fades out while a new background is built and its images decoded, then fades back in once they're
set (`shown`), so a build never shows half-done; that covers the first load too. Spotlight images are blob URLs,
revoked once replaced. With reduced motion there's no fade, only the wait.

### Pan and zoom (`usePanAndZoom`)

- Mouse: drag to pan, wheel to zoom around the cursor. Trackpad pinch arrives as a wheel event with `ctrlKey`.
- Touch: one finger pans, two fingers pinch-zoom around their midpoint. Lifting one finger mid-pinch resumes the
  pan with the other.
- Position and scale are clamped so the canvas always fills the window, again when the window is resized or turned
  (#341). Scale is capped at 3.
- When a pan or zoom ends, the visible center is written to the battlefield store, and new stacks appear there.
  It isn't written on every frame: that was too slow.
- The board's size, the gesture state and the speeds are plain variables; only `position`, `scale` and
  `isDragging` are reactive, because the board renders them.
- Pan and zoom are disabled while attaching, and so is stack dragging.

### Dragging stacks (`useScaledDraggable`)

Each stack (`BoardCardStack.vue`) uses `useBoardDraggable`. A capture-phase `pointerdown` on the stack starts a
drag; window listeners exist only while it lasts, so idle stacks cost nothing per pointer move. It follows the board
point under the pointer (`boardPoint`), so a wheel zoom mid-drag keeps the card there (#341), snaps to `snapScale` (0, off, by default; turning it on uses 10) and clamps the stack inside the canvas. Stacks are placed with
`transform: translate()`, not `left`/`top`, so a move skips layout; the clamp bounds are measured once when a drag
starts; and a dragged stack is its own GPU layer. On drop it calls
`battlefield.setStackPosition()`. It reads the board's scale from the store (`boardScale()`) as the drag moves,
so a zoom doesn't re-render every stack. Drags and pans follow the **Pointer smoothing** setting
(`pointerSmoothing.ts`): 0 jumps to each pointer update; otherwise they ease towards it with that time
constant in ms. It starts at 0, and on a first visit the first press or key in the intro sets it (#111,
`settings.chooseEasingFor`): 10 ms for a mouse or keyboard, 0 for touch or a pen. A saved `easingChosen` flag
stops it overwriting a choice; Reset app clears it, and setting the easing by hand sets it. While a stack is dragged, the board's own touch handling stands down
(`anyCardIsDragging`). A stack removed mid-drag (another finger, a board wipe) gets no `pointerup`, so the
composable ends the drag when it's disposed and calls `onCancel`, which hands the board back its touches and lets
the group drag and radial menu go (#160).

### Z-order

`battlefield.zOrder` is a list of stack IDs, front last. `orderedStacks` sorts a copy of `stacks` by it, so
rendering order changes without reordering the stacks themselves. Dragging a stack calls `bringToFront()`.
`load()` reconciles the saved order with the saved stacks: unknown IDs are dropped, and missing stacks are added
at the front.

### Selection

`useSelectionStore` (`features/battlefield/selection.ts`) holds the selected stack IDs, whether selection mode is
on, and a group drag's offset. It isn't saved. IDs of stacks that leave the board drop out of `size` and `ids()`.

- Ctrl/Cmd/Shift-click a stack toggles it. In selection mode (the corner button, or a 500 ms long press on a stack
  with a finger) a plain tap toggles it; the stack's own buttons still work.
- A press on the empty board draws a box instead of panning with Shift held (mouse) or in selection mode. The box
  selects every stack it touches, by the stack sizes the board reports; it adds to the selection with a modifier
  or in selection mode, and replaces it otherwise.
- A click on the empty board that doesn't move clears the selection. Esc clears it, then leaves selection mode.
  The bar at the bottom shows the count, and its X does both.
- Dragging one of several selected stacks moves them all. The dragged stack leads; the others render
  `groupOffset` on top of their own position and write their final positions, clamped to the board, on drop.
  A group drag doesn't open the radial menu.

### Keyboard and screen readers

- Every board card (`.card-image`, `role="img"` named after the card) is in the tab order. Enter or Space opens
  its details, or picks it as the target while attaching. Esc stops attaching before it clears a selection.
- A primary card comes before its stack's actions in the DOM, so Tab goes card, Tap, Card details, Copy, Remove.
  CSS `order` keeps the actions on the left. They hide with `opacity`, not `display: none`, so Tab can still
  reach them, and show on hover or `:has(:focus-visible)` (not plain focus, so they don't stay up after a click).
- Tab to a card off screen makes the browser scroll `.board-wrapper`. `Board.vue` undoes the scroll and pans
  the board by the same distance (`panBy`), so the pan and the pointer maths stay in step.
- Icon-only buttons carry an `aria-label`, and counters are buttons named after the counter and its count.
- Card outlines are `slate-500`, at least 3:1 against the board. The grid is decorative (`aria-hidden`) and
  stays faint.

### Input mode

`useInputModeStore` tracks whether the last pointer was a finger or a mouse, from `pointerdown` and `pointermove`
on `window`. Components use `isTouch` / `isCursor` to adapt, such as showing stack actions without hover. With no
saved mode, it guesses from `(pointer: coarse)`.

## Data model

The model is in `types/PlayArea.ts`; the terms are defined in [domain.md](domain.md).

- `Battlefield` holds `stacks`, `zOrder`, `center` and `snapScale`.
- A `BoardCardStack` has an `id`, a `position`, one `primary` card, and two `Set`s: `attachments` and `unders`.
- A `BoardCard` holds its Scryfall data (`scryfallInfo`), `tapped`, `faceNumber` (a big number shown on the card; 0 hides it), a
  `Map` of `modifiers`, and a back-reference to its `stack`. Its name, mana cost, image (`cardImage()`) and
  Scryfall link come from `scryfallInfo`; the card keeps no copies of them (#155), so `swapPrinting` only
  replaces `scryfallInfo`.
- `scryfallInfo` keeps only the fields in `ScryfallCard` (`types/Scryfall.ts`), not the whole API response.
  `cardData()` trims it, freezes it and marks it raw, so Vue never tracks it and deep watchers and saves skip it.
  `createBoardCard` and the stores' `load()` run every card's data through it. To use another Scryfall field, add
  it to `ScryfallCard` and `cardData()`.
- `modifiers` maps a modifier's `key` to its count (above 0). Names and mana-font classes are looked up in
  `MODIFIERS` (`types/MtgConcepts.ts`), so they can change without touching saved cards; keys never change once
  shipped. `setModifierCount` and `clearModifiers` change them.
- +1/+1 and -1/-1 counters cancel out, so `PT_COUNTERS` (key `plus-one`) holds both as one signed count, negative
  for -1/-1 counters (#263). Changing it past zero swaps the kind, and proliferate adds one of whichever kind is
  there. The board badge reads `+4/+4` (`formatPtCounters`), and both Modifiers windows give it a row above the
  grid of `OTHER_MODIFIERS`.
- `customPt` is power and toughness set by hand (`features/battlefield/customPt.ts`), unset for none. Each is a
  whole number or `X`, `x` or `*`. **Custom P/T** in card details turns it on at the shown face's printed P/T
  (fractions rounded, values like `1+*` read as `*`), or 1/1 for a card without one, and goes straight to
  `CustomPtModal.vue` (loaded on first use) to set them. `CustomPtBox.vue` draws it as a pill over the card's
  printed P/T box, turning with the card. With a mouse, a pencil to its left opens the window, and a click
  on either number adds one and a right-click takes one away; the slash changes both; X and * don't step. On
  touch there's no pencil: the pill is one button that opens the window. The window has −/+, X and * for each value (X or * again
  goes back to the printed number, else 1), −1/−1 and +1/+1, and turns custom P/T off. The board hosts it and hands out `EDIT_CUSTOM_PT` to open it.

Rules the battlefield store enforces:

- Every card on the board is in exactly one stack. Attaching moves the card out of its old stack first. A stack
  left without its primary explodes, and each remaining card becomes its own stack.
- A card can't be attached to itself, or to a stack it's already in.
- Only a stack's primary card is a valid attachment target.
- Attaching and putting under share one flow: `startAttaching(card, 'attach' | 'under')`, then tapping the target
  stack's primary calls `finishAttaching`. A card can move between a stack's attachments and its unders.
  `detach` takes either out into its own stack; a taken-out under lands below its old stack.
- Dragging a one-card stack and holding it over another stack's primary opens a radial menu around that card
  (`dragMenu.ts`, `DragRadialMenu.vue`, #108): solid arc segments centered on the card's top-right corner,
  **Attach to** from 12 to 1:30 and **Put under** from 1:30 to 3. The wait is the **Attach menu delay** setting
  (`dragMenuDelay`, 1 s by default, 0.25 to 3 s). Staying outside the bounding box of the stack and the menu for
  that long closes it, and the card under the pointer then starts its own wait. Dropping on a segment calls `dropCardOn`; dropping anywhere else is a normal move. A
  stack with attachments or unders never opens it (`canOfferDragMenu`). The dragged stack finds what is under
  the pointer with `elementsFromPoint`, so the segments keep `pointer-events`.
- Every card is its own instance. `createBoardCard` builds one from Scryfall data with a fresh ID, and the
  Scryfall ID stays on `scryfallInfo.id`. Casting from On-deck or Add Card goes through `castCard`, which puts a
  new instance on the board, so casting the same card twice gives two independent cards. The On-deck card never
  goes on the board itself. `castCard` takes an optional aspect, so On-deck can cast a modal double-faced card on
  its back (#266). A card cast on another aspect than previewed lands as previewed, then flips over
  (`playCastAnimation`'s `landAs`).
- A cast card goes in a free spot in view (`findFreeSpot`, `placement.ts`): card-sized slots (16 px apart) spiral
  out from the middle of the view, and it takes the first one with at least 75% of the card (not its action buttons) in view and clear of other stacks. With none
  left, the spiral starts again 40 px down and right, so cards land offset from the layer below. Only stacks that
  touch the view count. Players rearrange cards anyway; this just keeps a few cast in a row from hiding each other.
  The board reports what it shows
  (`setView`, in board pixels, minus a 64 px strip at the top for the corner buttons) and each stack reports its rendered size
  (`setStackSize`); neither is saved, and neither is reactive, since they're only read when placing a card. Before the board reports a view, a cast card goes to `center`.
- The On-deck card can also be dragged onto the board (pointer events, so mouse and touch). The board reports its
  pan and zoom (`setTransform`); the drop point becomes a board point (`boardPointFromScreen`) and `castCard(card,
'cast', at)` centers the card on it. A drop on the panel or off the board cancels. Where the panel is a side pane,
  it hides once the dragged card has been outside it for 800 ms (#256), uncovering the board behind it. On a phone
  the panel covers the board, so there the button is the way to cast.
- Casting the On-deck card, to the board or the graveyard, shows the next card, as Discord reveals one
  (`castToBoard`, `castToGraveyard`). It's Next card itself, so a card cast after Prev steps forward one rather
  than to an unseen card. If the next card can't come (offline, nothing queued), On-deck shows nothing.
- A new card from Next or a cast shows face down (a plain back, not Magic's) and flips over in 500 ms
  (`playRevealAnimation`): at once while the panel is open, otherwise once it has finished opening. Prev shows its
  card face up. After a cast from an open side pane, the pane stays open for 750 ms so the flip shows, then closes;
  a press in it keeps it open. A full-screen panel closes at once to uncover the cast, and the flip waits for it to
  open again. Reduced motion skips the flip and closes at once.
- New stacks stay whole on the board (#340), since the pan stops at its edge: `keepOnBoard` clamps them, and copies,
  exploded rows, taken-out unders and unmelded halves go the other way where they'd run off (`stepOnBoard`).
- `copyCard(card, mode)` puts a copy in a new stack, 80 px down and right of the source, in front. `card` copies
  the card fresh, `counters` keeps its counters, face number and tapped state, and `stack` copies its whole stack
  (primary, attachments and unders, each with its state). Every copied card gets a new ID. Custom P/T is kept in
  all three.
- **Swap art** in card details (#114, `features/swapArt`, loaded on first use) lists the card's printings newest
  first (`order=released&dir=desc`), 24 per page; `unique=prints` already folds foil and non-foil into one entry.
  The set box filters on Scryfall (`e:<code>`, debounced 500 ms). Scryfall sends 175 per request, and the next
  request is made only when the grid pages past what's loaded. The pager is disabled while a request is
  pending, so it can't skip past a page that's still loading (#163). Picking one calls `swapPrinting`, which replaces
  the card's `scryfallInfo`, image and link and keeps its ID, stack and state. It isn't logged, and the log
  keeps showing the art the card was first logged with (#286).
- **Meld** in card details (#143, `meld.ts`) shows on a meld half while its other half is on the board,
  attached, under or on its own (`meldPartner`, matched by name, so any printing counts). `cardData()` keeps only
  the meld parts and tokens of Scryfall's `all_parts`. It fetches the melded card by ID (`fetchCardById`, through the shared
  rate limit; disabled offline), then `meld` puts it in the first half's place in its stack and takes the other
  half off the board as if removed (its stack-mates explode out as usual). The melded card keeps both halves, in
  no stack and as they were, on `meldedFrom`, saved with it. **Unmeld** (`unmeld`) puts the first half back in
  its place and the second in a stack of its own beside it. A melded card cast or added directly, or a copy of
  one, has no halves and can't unmeld.
- **Create token** in card details (#203, `tokens.ts`) shows on a card whose `all_parts` lists tokens it makes
  (`tokenParts`: once each by ID, so Wurmcoil Engine's two Wurms both show, leaving out a token's own entry). With one token the button names it and
  creates it at once; with several, **Create token…** closes the details and opens `TokenPickerModal.vue`
  (loaded on first use). The picker lists each token's name and type line from `all_parts` straight away, then
  fetches each token in turn (`fetchCardById`, the shared rate limit) to fill in its power, toughness and rules text, and
  stops when it closes. Picking a token uses the fetched card, or fetches it then. `createToken` puts it in its
  own stack in a free spot in view and logs `tokenCreated`. Both need a connection for a token not yet fetched.
  Cards saved before #203 kept no tokens, so they show no button until cast again.
- Card and stack IDs come from `randomUUID` (`utils/randomUUID.ts`). It falls back to `crypto.getRandomValues`
  where `crypto.randomUUID` is missing, as on a plain-HTTP dev server opened from a phone.

## Undo

Undo (#215) takes back **structural** changes only: cards arriving, leaving or changing stacks. Cast and added
cards, tokens, copies, removals, attaching and putting under, detaching, exploding, melding and unmelding, going on
an adventure and casting its creature (#340), and Clear board. Taps, counters, flips, moves and arranging aren't steps.

- Each public battlefield action that makes one is wrapped in `step` (`undoable(…)` in the store's return), so
  one user action is one step, bulk actions included; actions it calls aren't steps of their own. An action that
  changed no stack leaves no step.
- A step keeps the board's layout from before it (`captureLayout`, `undo.ts`): each stack's ID, position and
  cards, the z-order, and each melded card's halves. It holds the card objects themselves, not copies, so
  restoring a layout (`restoreLayout`) keeps whatever happened to those cards since: a card tapped or given
  counters after a removal stays so after the removal is undone. Stacks still on the board keep their current
  position and z-order; stacks that left come back where they were. Undo cancels placing cards and drops a
  Room's door choice whose card left.
- Going on an adventure costs a card its tapped state, counters and custom P/T, so a layout also notes those for
  adventure cards, and undoing the step gives them back.
- A step also keeps the log entries its action recorded (`log.capture`). Undo takes them out of the log
  (`log.drop`), so an undone cast isn't counted as cast; redo puts them back in time order (`log.restore`).
- Redo goes until a new step is taken. Undo keeps the newest 50 steps (`UNDO_LIMIT`), in memory only: a reload
  forgets them, and so do New game and Reset app (`clearHistory()`), so undo stays within a game.
- Undo and Redo are in the palette (Board group) with `Ctrl+Z` and `Ctrl+Shift+Z` (`Cmd` on a Mac), on the top
  row's Undo button (`UndoButton.vue`), and as an Undo button on the toast of each undoable action and of Clear
  board. Each undoes the newest step, whichever action it was. The remove and clear confirms stay.

## Event log

`features/eventLog` keeps one list of meaningful changes, newest last: fetched, cast, added, attached, put under,
copied, removed, melded, unmelded, tokens created, board cleared and game markers. Moving, tapping and counters aren't logged.

One action on several cards, such as removing or copying the selection, records each card's entry inside
`log.group()`, which gives them a shared `groupId` (#221). The log window folds a run of them into one row
(`groupRows`, `describeGroup`) that opens to list each card. Filters and export still see each entry.

The log is split in two (#81):

- **The current game** is `entries`, saved to `localStorage` and read synchronously. On-deck history, the idle
  prompt and anything else in play only ever need this game. `entries` is a `shallowRef`: entries never change
  once recorded, and deep reactivity over thousands of them cost tens of milliseconds per event.
- **Finished games** move to an IndexedDB archive (`archive.ts`, database `mtg-harmony`) when a new game starts.
  Each game is one record, so a card is stored once per game. Only the log window and export read it. The window
  calls `loadHistory()` when it opens (archiving and clearing then keep it up to date) and `unloadHistory()` when
  it closes, so past games aren't held in memory otherwise. It filters `pastEntries` (archive and `pending`) and
  `entries` apart, so a new event refilters only the current game. Export reads `history`, which joins all three
  (#173).
- Archive work runs one task at a time (`settled()` resolves when it's done). A finished game waits in `pending`,
  saved with the current game, until its archive write lands, so a tab closed mid-write archives it on the next
  start. Archiving a game again replaces it.
- Without IndexedDB (some private windows), finished games are dropped, `archiveAvailable` is false, and the log
  window says it shows this game only.
- A write that fails where IndexedDB exists (storage full, a transient error) keeps the game in `pending` and
  leaves `archiveAvailable` alone; the next start or New game retries it (#156). `archiveEntries` returns
  `archived`, `unavailable` or `failed` so the store can tell these apart.

- `record(type, payload)` adds an entry with an ID, timestamp and the current game ID. Cards in the payload are
  stored as snapshots (`snapshotCard`: instance ID, Scryfall ID, name, image and Scryfall URI), so later changes
  on the board don't rewrite history. A card fetched but not yet on the board has no instance ID.
- Every entry about the same card shares one snapshot object, keyed by instance ID (or Scryfall ID for a card not
  on the board). devalue writes a shared object once, so the saved log stores each card once. The first snapshot
  wins: an entry after an art swap or a flip shows the card as first logged (#286). 2,000 typical
  entries, card text included, come to about 0.8 MB.
- Events are recorded in the store actions, not in components:

  | Event          | Recorded by                                                        |
  | -------------- | ------------------------------------------------------------------ |
  | `fetched`      | `discordFetcher.next()`, the first time On-deck shows a card       |
  | `cast`/`added` | `battlefield.castCard(card, how)`; Add Card passes `'added'`       |
  | `attached`     | `battlefield.finishAttaching` in attach mode                       |
  | `putUnder`     | `battlefield.finishAttaching` in under mode                        |
  | `copied`       | `battlefield.copyCard`, with the new card, its source and the mode |
  | `removed`      | `battlefield.removeCard`, not the moves it causes                  |
  | `melded`       | `battlefield.meld`: the melded card and both halves                |
  | `unmelded`     | `battlefield.unmeld`: the melded card and both halves              |
  | `tokenCreated` | `battlefield.createToken`: the token and the card that made it     |
  | `boardCleared` | `battlefield.clearBoard`, which the menu's clear actions call      |

  Moves within the board (`explodeStack`, `detach`) aren't logged. The store keeps its low-level helpers that
  change stacks without logging (`addStackByCard`, `removeStack`, `removeCardFromStack`, `clearStacks`)
  private, so the app can only change the board through actions that log what they should (#172). Tests put
  cards on the board with `putOnBoard` (`test/unit/fixtures/board.ts`).

- `startNewGame(reason)` moves the current game's entries to the archive, switches to a new game ID and records a
  `gameMarker`. A refresh never ends a game; neither does Clear board.
- The menu's **New game** (`useReset().newGame`) starts a new game. **Reset app** empties the log and the
  archive (`reset()`), back to a fresh install. **Clear past games** in the log window empties the archive only
  (`clearHistory()`), after a second click.
- After 2 hours without events (`IDLE_PROMPT_AFTER_MS`), `NewGamePrompt` offers a new game when the app opens or
  its tab comes back into view (`shouldOfferNewGame`). Only with cards on the board, and not when the last event
  is already a new game, so a player who cleared up or never played isn't asked. **New game** does what the menu's
  New game does, with the reason `idlePrompt`. Once the current game has 1,000 entries (`NEARLY_FULL_ENTRIES`),
  the prompt has a warning header and asks the player to start a new game at the start of each game. Closing it any other way dismisses the offer until there's new activity; the dismissal is saved.
- The **Event log** window (`EventLogWindow.vue`) opens from the palette (`e`, then `l`) or the menu. It lists
  entries newest first (`filterEntries`), filtered by event type and part of a card name, and shows the newest 200
  matches. A fetched entry has **Cast**, which casts the card again from its snapshot
  (`scryfallCardFromSnapshot`), for example after an accidental refetch.
- **Export** (in the log window, `ExportLogModal.vue`) copies or downloads events from the log: **cards cast**
  (`cast` and `added`), **all cards fetched** or **all** events, for this game, today or everything
  (`selectForExport`). Plain text is one line per event with local times; CSV has
  `time,event,card,details,scryfall_url,game` with UTC ISO times (`exportEntries`). `details` (`entryDetails`)
  covers what a card name doesn't: an attachment's target, a copy's mode, a new game's reason. A CSV field
  starting with `=`, `+`, `-` or `@` gets a leading `'` so spreadsheets keep it as text (**+2 Mace**).
- **Limits.** The current game keeps at most 2,000 entries (`MAX_ENTRIES`); a realistic long game, six players
  over two sittings, logs about 1,000. Past that, it keeps whichever is smaller: the last 24 hours or the newest
  250 entries. The archive keeps a year and at most 100,000 entries (`ARCHIVE_MAX_AGE_MS`,
  `ARCHIVE_MAX_ENTRIES`), dropping whole games, oldest first, whenever a game is archived.

## Scryfall

All calls go straight from the browser to `api.scryfall.com`. There is no proxy or API key.

The site's security headers live in `public/_headers` (#157): a Content Security Policy that allows only the site's
own scripts, styles and fonts, images from `*.scryfall.io` (and `blob:`, for the board background tile the app draws
itself) and API calls to `api.scryfall.com`, plus `nosniff`, a
referrer policy and a Permissions-Policy that allows only the screen wake lock. A new host or source the app uses has
to be added there. No inline styles are allowed (#311): don't write static `style="…"` attributes or create
`<style>` elements; use classes or `:style` bindings, which go through the CSSOM. `vite preview` ignores `_headers`, so `test/e2e/csp.spec.ts` reads the policy from it, enforces it
on the app's responses and fails on any violation while going through the main flows (#291). Links to Scryfall go through `scryfallLink()`, which
drops anything that isn't a `https://scryfall.com/` page.

| Use              | Endpoint                                                                              | Where                                                      |
| ---------------- | ------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| On-deck fetching | `GET /cards/random?q=-t:land+game:paper`                                              | `useScryfall` → `useDiscordFetcherStore`                   |
| Add Card search  | `GET /cards/search?q=…` (debounced 500 ms, canceled)                                  | `AddCardWindow.vue`                                        |
| Swap art         | `GET /cards/search?q=!"name" [e:set]&unique=prints`                                   | `usePrintings` → `SwapArtModal.vue`                        |
| Meld             | `GET /cards/:id` (the meld result from `all_parts`)                                   | `fetchCardById` → `CardDetails.vue`                        |
| Create token     | `GET /cards/:id` (each token from `all_parts`)                                        | `fetchCardById` → `useCreateToken`, `TokenPickerModal.vue` |
| Tour demo cards  | `GET /cards/ktk/14` (Jeskai Student), `GET /cards/acr/169` (Excalibur, Sword of Eden) | `fetchDemoCards` → `features/tour/session.ts`              |

- **Rate limiting** (`composables/scryfallFetch.ts`): every API request goes through `scryfallFetch`, which
  queues them in one line spaced at least 600 ms apart, across On-deck, Add Card and Swap art (#158). A request
  aborted while queued gives up its slot. Scryfall allows about 2 per second. Card images come from
  `*.scryfall.io`, which has no rate limit, so they don't queue. A 429 holds the whole line for Scryfall's
  30-second cooldown, whoever sent it (#289), and still reaches its caller. On-deck retries that card once after
  the cooldown; a second 429 stops the batch.
- **Images**: a fetched card without a usable image is retried once, then skipped. `pickImageUri()` prefers
  `border_crop`, then `normal`, then `small`.
- **Look-ahead**: the fetcher fetches in batches of 10 into a queue. `next()` resolves as soon as the first card
  arrives, while the rest of the batch keeps loading. When fewer than 3 cards are queued, it tops up in the
  background. Overlapping fetches share one request. The next queued card's image is preloaded.
- **History**: the fetcher keeps only the queue and the newest card shown. Each shown card is logged as `fetched`,
  and "previous" steps back through those log entries (since the last New game), rebuilding each card from
  its snapshot (once per card, so it keeps its ID while shown). "Next" steps forward through them again before
  taking a new card from the queue.
- **New game** (`reset()`) abandons a fetch under way: it stops at its next card and keeps none of them, and a
  `next()` that was waiting for it shows nothing (#162). Its requests are aborted, so one waiting out a 429
  cooldown never goes out (#289). The next fetch starts its own request.

## Version

Settings' footer and the About dialog show the build's version, `v<version> (<short commit>)`, for bug reports
(`utils/appVersion.ts`).
`buildInfo()` in `vite.config.ts` reads `version` from `package.json`. It takes the commit from
`CF_PAGES_COMMIT_SHA` or `GITHUB_SHA`, else from `git rev-parse`. It passes both to the app through Vite's `define`
(`__APP_VERSION__`, `__APP_COMMIT__`, declared in `app/env.d.ts`).

Every PR to `dev` bumps the version once; `AGENTS.md` (Versioning) has the rule, and CI's `version` job
(`scripts/version/check.mjs`) enforces it. The version stays below 1.0.0 until the owner calls 1.0 done.

There is no changelog file: GitHub releases are the changelog, with notes generated from the merged PRs and grouped
by the PRs' labels (`.github/release.yml`). An unlabeled PR lands under "Other changes". To release, release `dev`
to `main`, then create a GitHub release with a new tag `v<version>` on `main` and **Generate release notes**. Or
from the CLI: `gh release create v<version> --target main --generate-notes`. The first release has no earlier tag
to start from, so its notes list every PR since the start.

## Intro and tour

A first visit opens an intro (#110, `features/tour`): one line on what the app is, **Take the tour** and **Skip**.
`useTourStore` keeps one saved flag, `seen`, set by Skip, by closing the intro any other way, and by finishing or
skipping the tour. The intro opens on every visit until then. **Tour** in the menu and **Take the tour** in the
palette start it again. All three are disabled offline, with a tooltip, since the demo cards come from Scryfall.
The idle New game prompt waits until the intro and tour are gone.

The tour is nine steps, each one short line, walking the usual route: the On-deck button, Cast, the board, hovering
a card for its buttons, Card details, what's in the details, attaching, the menu button and the menu's Tour item.
The intro opens with **Take the tour** focused. `IntroModal.vue` and
`TourOverlay.vue` load on first use.

The overlay is a `popover="manual"` covering the page, in the top layer above On-deck, the menu and the details
window, shown again after a step opens one of those. While a modal dialog is open the rest of the page is inert,
so the overlay teleports into that dialog's layer (`topModalLayer`). It dims the page with an SVG mask, cut out
around each step's targets, which it measures every frame and sets only when they move. The control a step is
about (the primary target) gets a pulsing ring (a steady one under reduced motion), and pressing it does what Next does.
Escape skips. The rest of the app's keys are held back while it's up, as its shortcuts listen on the window.

On the board step presses go through the overlay (`pointer-events: none`, and the `tour-board-step` class on the
root stills the cards), so the player pans and zooms for real. The bubble ticks off Pan and Zoom from the board's
view frame to frame (`gestureBetween`, `gestures.ts`).

`session.ts` runs it, leaving no trace. Each step is a `World`, the whole state it shows (which demo cards are on
the board, whether the sword is attached, which window is open, which card shows its hover state), and `apply()`
gets there from wherever the last step left off. So Back and Skip work from any step.

- **On-deck** shows Jeskai Student through `showDemo()`: not logged, the queue untouched, and never saved (`save()`
  writes what showed before). On-deck's open state is shared (`onDeckOpen`) so the tour can open the panel.
- **Cast** uses On-deck's own Cast command (flight included) inside `board.offTheRecord()`, which drops the log
  entries it makes and keeps undo and redo as they were. Casting the demo card puts back what On-deck showed before
  (usually the placeholder) instead of showing the next card, so no random card is seen. Demo stacks are left out
  of the board's saves (`setSaved(id, false)`), so a reload mid-tour doesn't keep them.
- **A card's buttons**: Excalibur, Sword of Eden is cast quietly, off the record, and `forcedHover`
  (`components/playArea/forcedHover.ts`) shows its stack buttons as if hovered.
- **Details and attaching** go through `boardHandle` (`components/playArea/boardHandle.ts`), which Board.vue fills
  in: the tour opens the sword's details, then starts attaching it, with the student's attach overlay forced on.
  Next attaches it, off the record, with the app's attach slide (`playMoveAnimation`, unless motion is off). While
  it plays the session is `busy`: the overlay fades out, still catching presses, and Next and Back wait.
- **The menu** steps point at the menu button, then open the menu through `appMenu`
  (`components/layout/appMenu.ts`) and outline Tour. A press on the overlay light-dismisses the menu, so the overlay
  opens it again while the step shows.
- **Finishing or skipping** removes the demo cards (off the record), closes whatever is open, restores On-deck and
  whether its panel was open, glides the view back to where it started if it moved (`glideTo`, from
  `usePanAndZoom`), marks the tour seen, and says so in a toast ("Tour over"). Taken down by Reset app, it ends
  quietly (`finish({ quiet: true })`), as Reset app has its own toast.

## Dev tools

Every build but `main`'s carries a dev toolbox (#268): local dev and preview, dev.mtg-harmony.com and Cloudflare's
branch previews. It's rough on purpose, for testing what random cards make hard to reach. **Dev tools** in the menu
or the palette opens it: a slideover on the right that isn't modal, so the board and On-deck stay usable.

- `devToolsEnabled()` (`features/devTools/flag.ts`) decides from Cloudflare's `CF_PAGES_BRANCH`, and
  `vite.config.ts` passes the answer in as `__DEV_TOOLS__` (declared in `app/env.d.ts`, and an ESLint global).
  Vite writes it in as a literal, so a build from main drops the code behind it. Check `__DEV_TOOLS__` itself:
  Rollup doesn't follow a constant re-exported from another module, and the toolbox chunk would still ship.
- `DevToolbox.vue` loads on first open and holds one section per tool. To add a tool, add a section.
- **On-deck queue** lists the queue and puts cards at its front through the store's `setQueue`: a random card of a
  layout or type (quick picks: MDFC, transform, split, flip, adventure, meld, creature, land, prepared, saga,
  battle, token), a random match for any Scryfall query, or a card by exact name. It can also show the pick at
  once. Lookups share the app's Scryfall line (`features/devTools/scryfall.ts`).

## New version available

A tab can stay open for days, so it checks for a new build (#206, `app/pwa/updateCheck.ts`). The build emits
`/version.json`, `{ version, commit }` (`versionFile()` in `vite.config.ts`), and `_headers` serves it `no-cache`.
`useUpdateCheck()` in `App.vue` fetches it with `cache: 'no-store'` once the page is idle after load, whenever the
tab comes back into view, and hourly while it's visible, at most once a minute. If the version or commit differs
from this build's, a toast stays until the player picks **Refresh** (save, then reload) or **Dismiss**. Each new
build is toasted once. Offline or on a bad reply it says nothing. Production builds only: the dev server has no
`version.json`.

## Offline

The production build has a service worker (#169). `vite.config.ts` generates `/sw.js` at build time from
`app/pwa/serviceWorker.ts`, with a precache list of the app shell: the page, every script, style and font in the
build, the manifest and icons. `app/pwa/register.ts` registers it after load; the dev server has none.

- Pages are network first. After 3 s, or offline, it serves the cached shell instead, so a deploy shows on the
  next load with a connection.
- Same-origin files are cache first; their names are content-hashed. Matches ignore `Vary`, because module
  scripts are CORS requests and the server answers with `Vary: Origin`.
- A new build installs its own cache and takes over at once. It keeps the previous build's cache, so a tab still
  on the old build can load its lazy chunks; older caches go. Its own cache comes first: the icons and manifest
  have the same name in both (#343).
- Scryfall requests and card images go to the network as before. Offline, images the browser hasn't cached
  don't load.
- `_headers` serves `sw.js` with `no-cache`.

Offline (VueUse `useOnline`), the parts that need Scryfall say so instead of failing per request:

- On-deck: Next card still steps through queued and shown cards, and otherwise says it's offline. The queue
  tops up when the connection comes back.
- Add Card: doesn't search.
- Swap art: disabled.

## Gotchas

- **Touch listeners in `Board.vue` are added imperatively.** Vue's `@touchstart.stop.prevent` modifiers compile
  to a bubble-phase listener that calls `stopPropagation()`. That races with the capture-phase listeners `useBoardDraggable` puts
  on stacks, and breaks either board panning or card taps at random. The board adds `{ passive: false }`
  listeners itself, so it can `preventDefault()` without stopping propagation. `touchend` stays passive and isn't
  prevented, so the browser still turns taps into clicks on buttons.
- **The board wrapper is `touch-action: none`** (Tailwind's `touch-none`), so the browser doesn't pan or zoom the
  page under it. Safari's own pinch events are canceled on the board (`useBlockBrowserZoom`). Its edge-swipe
  navigation can't be blocked from a page; installed to the home screen (`manifest.webmanifest`, standalone), the
  app has no browser navigation.
- **Installed, the page runs under the notch** (`viewport-fit=cover`, status bar `black-translucent`). Anything
  fixed to a screen edge adds `env(safe-area-inset-*)` to its offset, as the corner buttons do.
- **The mount element keeps `class="isolate"`** (`index.html`). The toasts and the non-modal dialogs teleport to the
  body and rely on it for stacking.
- **The app is dark only** (#303). `main.css` defines the theme (#310): the named colors (`primary` is fuchsia,
  `neutral` zinc) and the semantic ones (`text-muted`, `bg-elevated`, `ring-accented`…) in `@theme` blocks, from
  `--ui-*` values on `:root` at their dark values, with `color-scheme: dark`. There's no `dark` class or
  `dark:` variant.
- **Icons are CSS classes** (#304). `npm run icons:lucide` writes `icons.css`, a class per Lucide icon used in
  `app/`. Menu items, toasts and widget commands take `icon: 'i-lucide-…'` strings, or a component such as
  `manaIcon`'s; `AppIcon` renders either. An icon can't be restyled through its SVG (`stroke-width`); `.icon-heavy`
  is a thicker-stroke version of the modifier symbols.
- **Dialogs are `AppDialog`, a native `<dialog>`** (#305), with `UModal`'s props, slots and `ui` keys. Modal ones open
  with `showModal()`: the top layer, an inert page behind, Escape through `cancel`, a backdrop click to dismiss, and
  focus back to the opener. `modal: false` (Add Card, the palette, On-deck, dev tools) uses `show()`, and
  `AppDialog` closes it on an outside press or Escape itself. `side` makes a slideover; `role="alertdialog"` marks
  the confirms. The content mounts only while open. Closing calls `close()` at once, so the page is usable while it
  fades out (`dialog.css`: transitions with `allow-discrete`, `@starting-style`). Its default classes are in
  `@layer components`, so a dialog's `ui` and `class` utilities win without merging class lists.
- **Toasts follow the modal dialog opened last.** A modal makes the page behind it inert, so the toaster's
  portal moves into it (`topModalLayer` in `dialogLayers.ts`), and toasts stay visible and clickable over it.
  Menus need no portal: they're in the top layer.
- **Toasts are `AppToaster`** (#308), on a module-level store: `useToast().add({...})` takes the options Nuxt UI's
  did (`title`, `description`, `icon`, `color`, `duration`, `close`, `actions`). Adding one under an id already showing
  replaces it, pulses it and restarts its time. The newest five show, at the bottom right. They wait while
  hovered, focused or in a background window; Escape closes the focused one; an action closes its toast. The
  list is a polite live region, and an error toast is an `alert`, so screen readers read each as it comes. There is no swipe to dismiss
  and no F8 hotkey. The motion is in `toast.css`, on a `TransitionGroup`.
- **Menus are `AppMenu`, on the Popover API** (#306): `popover="auto"` gives the top layer, above an open modal, and
  light dismiss. It follows the ARIA menu pattern (arrow keys, Home and End, typeahead, Escape, focus back to the
  trigger) and keeps its keys from the app's shortcuts. It opens from the element in its slot, or with `open()` at
  an element (the board's one copy menu, #302) or at a point (the board menu). There are no submenus. Items render
  only while it's open. `utils/positionMenu.ts` places it, from `getBoundingClientRect()`, which includes the
  board's transform: flipped to the side with more room, shifted into the viewport, its height capped. It moves
  again on `resize` only: a press outside (a pan or a pinch) or the wheel outside (a zoom) closes it. Not floating-ui (18 kB at startup), and not CSS anchor
  positioning, which too few iOS devices had in November 2026.
- **`AppButton` has Nuxt UI's `UButton` classes** for the colors, variants and sizes the app uses. Each color sets
  `--btn` and the variants paint with it; neutral uses the grays. Buttons that share edges sit in a wrapper with
  the `*:not-only:first:rounded-e-none …` classes, in place of `UFieldGroup`.
- **Board card sizes are CSS variables** (`--card-short-side`, `--card-long-side` in `main.css`), scaled per
  stack. Layout maths for attachments lives in `BoardCardStack.vue`'s styles.

## Tests

Unit tests (Vitest, `test/unit/`) cover the stores and `useLocalStorage`. End-to-end tests (Playwright,
`test/e2e/`) run against the production build with Scryfall mocked. Conventions are in `AGENTS.md`.
