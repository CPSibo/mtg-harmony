/**
 * The one way to call Scryfall (#158). Scryfall allows about 2 requests a
 * second and bans IPs that keep exceeding it, so every request (On-deck,
 * Add Card search, Swap art) waits its turn in a single line, spaced
 * `MIN_REQUEST_INTERVAL_MS` apart. A line rather than a timestamp check:
 * concurrent callers that each read the last request time before any of
 * them updated it used to fire together.
 *
 * A 429 holds the whole line for Scryfall's cooldown (#289), since more
 * requests during it risk a temporary ban, whoever sends them.
 */

// Scryfall's docs specify a 2 req/s hard cap. 600ms keeps us under that
// with some margin instead of shaving it exactly to 500ms.
export const MIN_REQUEST_INTERVAL_MS = 600;

// Per Scryfall's docs, a 429 means nothing is answered for 30 seconds.
export const RATE_LIMIT_COOLDOWN_MS = 30_000;

let line: Promise<void> = Promise.resolve();
/** When the next request may go out. */
let nextRequestTime = -Infinity;

const ignore = () => {};

/** Waits `ms`, or rejects as soon as `signal` aborts. */
function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(done, ms);
    function done() {
      signal?.removeEventListener('abort', aborted);
      resolve();
    }
    function aborted() {
      clearTimeout(timer);
      reject(signal!.reason);
    }
    signal?.addEventListener('abort', aborted, { once: true });
  });
}

async function waitForTurn(signal?: AbortSignal) {
  // A request canceled while queued gives up its slot.
  signal?.throwIfAborted();
  // Checked again after each wait: a 429 may have arrived meanwhile.
  for (
    let wait = nextRequestTime - Date.now();
    wait > 0;
    wait = nextRequestTime - Date.now()
  )
    await sleep(wait, signal);
  nextRequestTime = Date.now() + MIN_REQUEST_INTERVAL_MS;
}

/** Holds every request, queued or still to come, for the cooldown. */
function coolDown(response: Response): Response {
  if (response.status === 429)
    nextRequestTime = Math.max(
      nextRequestTime,
      Date.now() + RATE_LIMIT_COOLDOWN_MS,
    );
  return response;
}

/**
 * `fetch`, after the previous Scryfall request plus the minimum interval,
 * or after the cooldown that follows a 429. The 429 itself still reaches
 * its caller.
 */
export function scryfallFetch(
  input: string | URL,
  init?: RequestInit,
): Promise<Response> {
  const turn = line.then(() => waitForTurn(init?.signal ?? undefined));
  // The next request waits for this one's turn, whether or not it's used.
  line = turn.then(ignore, ignore);
  return turn.then(() => fetch(input, init)).then(coolDown);
}
