// Time mounting N stacks at once, tapping them all, and heap after GC.
// Median of RUNS runs, against vite preview on 4173. Run it with bench.sh.
import { createRequire } from 'node:module';
const require = createRequire(process.cwd() + '/package.json');
const { chromium } = require('@playwright/test');
const N = Number(process.argv[2] ?? 200),
  RUNS = Number(process.argv[3] ?? 7);
const browser = await chromium.launch();
const res = [];
for (let r = 0; r < RUNS + 1; r++) {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 900 },
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  });
  await page.route(/^https:\/\/(api|cards)\.scryfall\.(com|io)\//, (x) =>
    x.abort(),
  );
  await page.route(/img\.example/, (x) => x.abort());
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on(
    'console',
    (m) =>
      m.type() === 'error' &&
      !/Failed to load resource|ERR_FAILED/.test(m.text()) &&
      errors.push(m.text()),
  );
  const cdp = await page.context().newCDPSession(page);
  await page.goto('http://localhost:4173/');
  await page.waitForFunction(() => document.querySelector('#app')?._vnode);
  await page.waitForTimeout(1500);
  const ms = await page.evaluate(async (N) => {
    const pinia =
      document.querySelector('#app').__vue_app__.config.globalProperties.$pinia;
    const board = [...pinia._s.values()].find(
      (s) => 'stacks' in s && 'bringToFront' in s,
    );
    const t0 = performance.now();
    for (let i = 0; i < N; i++) {
      const card = {
        id: 'c' + i,
        scryfallInfo: Object.freeze({
          id: 's' + i,
          name: 'Card ' + i,
          mana_cost: '{1}{R}',
          type_line: 'Creature',
          scryfall_uri: 'https://scryfall.com/card/s' + i,
          image_uris: Object.freeze({
            border_crop: 'https://img.example/' + i + '.jpg',
          }),
        }),
        modifiers: new Map(),
        tapped: false,
        faceNumber: 0,
      };
      const stack = {
        id: 'st' + i,
        primary: card,
        attachments: new Set(),
        unders: new Set(),
        position: { x: (i % 20) * 520, y: Math.floor(i / 20) * 720 },
      };
      card.stack = stack;
      board.stacks.push(stack);
      board.bringToFront(board.stacks.at(-1));
    }
    const painted = () =>
      new Promise((res) => requestAnimationFrame(() => setTimeout(res)));
    await painted();
    const mount = performance.now() - t0;
    const cards = document.querySelectorAll('.board-card').length;
    // Update: tap every card, then untap, as one batch each.
    const t1 = performance.now();
    for (const s of board.stacks) board.toggleTapped(s.primary);
    await painted();
    const tapped = document.querySelectorAll('.ms-untap').length;
    for (const s of board.stacks) board.toggleTapped(s.primary);
    await painted();
    const update = (performance.now() - t1) / 2;
    return { mount, update, cards, tapped };
  }, N);
  await cdp.send('HeapProfiler.collectGarbage');
  const { usedSize } = await cdp.send('Runtime.getHeapUsage');
  if (r > 0) res.push({ ...ms, mb: usedSize / 1048576 });
  if (r === 0)
    console.log(
      `check: ${ms.cards} .board-card, ${ms.tapped} tapped of ${N}; page errors: ${errors.length ? errors.slice(0, 3).join(' | ') : 'none'}`,
    );
  await page.close();
}
const med = (a) => a.sort((x, y) => x - y)[Math.floor(a.length / 2)];
console.log(
  `${N} stacks: mount ${med(res.map((x) => x.mount)).toFixed(0)} ms, tap-all ${med(res.map((x) => x.update)).toFixed(0)} ms, heap ${med(res.map((x) => x.mb)).toFixed(1)} MB (median of ${RUNS})`,
);
await browser.close();
