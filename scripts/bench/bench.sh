#!/bin/sh
# From #300's research (#302). Usage: sh scripts/bench/bench.sh [stacks] [runs].
# Build, serve on 4173, time mounting N stacks, check they rendered, stop.
set -e
cd "$(dirname "$0")/../.."
SP="${TMPDIR:-/tmp}"
npx vite build > "$SP/build.log" 2>&1 || { tail -30 "$SP/build.log"; exit 1; }
grep -E "index-.*\.js|Button-.*\.js" "$SP/build.log" | sed -E 's/ +/ /g' || true
npx vite preview --port 4173 --strictPort > "$SP/preview.log" 2>&1 &
PID=$!
for i in $(seq 1 30); do curl -s -o /dev/null http://localhost:4173/ && break; sleep 0.5; done
node scripts/bench/timing.mjs "${1:-200}" "${2:-7}" || true
kill $PID 2>/dev/null || true
