#!/usr/bin/env bash
# walk/screens-quick.sh <built UI> <older checkout> <older stack's build> <folder for a red>: the quick check of the screens
# about to be published (.github/workflows/screens.yml). The older checkout's own stack (c-storage, the audit service, the
# seeded company, started from <older stack's build>, `pnpm walk-build -- stack <folder>` there) holds the data; its server is
# started again as its Lambda is, and a browser opens the screens from another address than the server's: it signs in,
# reads the list of orders and saves one (scripts/src/screens-quick-main.ts, walk/screens-quick.ts). Exit 0 green; a red
# leaves the picture and the console's lines in <folder for a red>. CREDO_BROWSER_CHANNEL=chrome takes the machine's Chrome.
set -euo pipefail

if [ "$#" -ne 4 ]; then
  echo "usage: walk/screens-quick.sh <built UI> <older checkout> <older stack's build> <folder for a red>" >&2
  exit 2
fi
new=$(cd "$(dirname "$0")/.." && pwd)
built=$(cd "$1" && pwd)
older=$(cd "$2" && pwd)
build=$(cd "$3" && pwd)
mkdir -p "$4"
red=$(cd "$4" && pwd)

cd "$older"
CREDO_BUILT="$build" BODY_ENCODING=on pnpm stack -- pnpm --dir "$new/scripts" run screens-quick run "$built" "$older" "$red"
