# MTG Harmony

Digital play area for [[Discord, Lord of Disharmony](https://scryfall.com/card/sld/798/discord-lord-of-disharmony)] Commander decks.

Main: [mtg-harmony.com](https://mtg-harmony.com)

Dev: [dev.mtg-harmony.com](https://dev.mtg-harmony.com)

## ℹ️ Usage

**It's highly recommended to use a tablet or convertable laptop for this site.**

In our playtesting, it's best to have ~12"+ touch screen that can lie flat on your normal playmat. Play your normal paper cards around the device or add each one to the digital play area manually.

While this site works on phones, the experience will be subpar due to how small the play area will be. However, the On-Deck feature may still be superior to the normal Scryfall page, if you still want to draw your tokens manually.

The site also works great on desktop, with full mouse & keyboard support. You can use this site as a full digital play area for streaming. You'll need your own screen capture + streaming solutions. Discord (the chat app) works well, as would OBS + Spelltable or Convoke.

## Features

### 🎴 Fetching a random card

<img src="https://github.com/user-attachments/assets/5dcb89de-273d-4e2e-b5d4-590b79a155c8" alt="Opening On-deck, stepping through four cards with Next card, and dragging Mystic Snake onto the board">

Dedicated "On-Deck" feature that lets you instantly get a random Discord card:

- Several cards are pre-fetched in the background so your next random card is instantly available.
  - The next card image is pre-loaded as well, so you aren't waiting for it to download, even on slow mobile connections.
  - All pre-fetching/pre-loading features can be toggled off to save data, if you prefer.
- Full history is kept, so you can easily go back to previous cards Discord pulled for you.
- Cast to the digitial board or straight to the graveyard.

### 🕹️ Interactive digital board

<img src="https://github.com/user-attachments/assets/fe84d4a4-639f-4b0e-9979-95e62b8395d4" width="600" alt="Attaching Blackblade Reforged to a Bear token, tapping the Bear, and removing Llanowar Elves">

Card interactivity:

- View details (big card image, current oracle text)
- Tap/untap
- Add counters (+1/+1, keywords, statuses)
- Copy cards or whole stacks
- Add equipment and auras
- Exile cards under
- Flip upside down
- Double-sided cards
- Unlock rooms
- Meld
- Prepared spells
- Horizontal cards (eg. battles)
- Flip cards (rotate 180deg)
- Swap card art

Board interactivity:

- Add cards manually, including tokens and lands
- Copy card, card + counters, or card + counters + attachments + unders
- Select multiple cards at once to move, copy, delete, change counters, etc
- Auto-arrange cards (creature > other > land, grid, or row)
- Optional grid snapping

### 📜 Full history log

In case you want to know all the fun, wacky cards Discord pulled for you, the app tracks which cards you saw, which you cast, and all the things you did with them.

Export the log in multiple formats with only the events you care about.

### ✨ Customization

- Simple or artistic backgrounds
- Fun card animations and FX
- Data saver mode
- Grid snapping and size
- Input smoothing
- Auto or manual card arrangement

## 🖥️ Development

The app is a static Vue 3 + Vite site. [docs/architecture.md](docs/architecture.md) explains how it fits together, and [AGENTS.md](AGENTS.md) has the contributor workflow.

Use the Node version in `.node-version`. [fnm](https://github.com/Schniz/fnm) picks it up automatically.

```bash
npm ci                # Install dependencies
```

```bash
npm run dev           # http://localhost:5173
npm run dev-host      # Also reachable from other devices on your network
```

### Checks

```bash
npm run format:check  # Prettier (npm run format to fix)
npm run lint          # ESLint
npm run typecheck     # vue-tsc
npm test              # Vitest unit tests
npm run test:e2e      # Playwright end-to-end tests (run `npx playwright install chromium` once first)
```

### Production

```bash
npm run build         # Static site in dist/
npm run preview       # Serve dist/ locally
```

## Acknowledgements

- [Scryfall API](https://scryfall.com/docs/api)
- [Mana font](https://mana.andrewgioia.com)
- [Lucide](https://lucide.dev) icons
- [Public Sans](https://public-sans.digital.gov) font

MTG Harmony is unofficial Fan Content permitted under the [Fan Content Policy](https://company.wizards.com/en/legal/fancontentpolicy). Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.

## 🤖 AI Disclosure

I'm a professional web developer with nearly two decades of industry experience.

I designed MTG Harmony and wrote its first two versions by hand.

The first version was a simple prototype where cards lived in a grid. It didn't have any support for equipment or DFC, but it proved that digital tokens were useful.

The second version was the drag+pan style play area we have now. It trialed features like equipment and touch controls. It was a big improvement but had some architectural difficulties as the scope grew. Broad touch device support proved especially troublesome.

This modern version is mostly the skeleton of the second, hand-written version. The design and principals are all human driven. AI agents have written much of the code to flesh out the increased scope over version 2.

The app has a full test suite (red-green development), strict SDLC, fleshed out linting/type checking, and routinely undergoes security, performance, corectness, and accessibility reviews.
