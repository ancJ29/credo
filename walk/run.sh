#!/usr/bin/env bash
# walk/run.sh: the full run of the walks, one command for every walk (docs/plans/2026-10-31-walk-steady.md).
#
#   bash walk/run.sh <walk>… [--moved <screen>,…|all] [--write] [--checks] [--lanes <1-8>] [--serial] [--steady]
#   bash walk/run.sh <one walk> --only '<pattern>' [--fake-look] [--moved <screen>,…|all] [--lanes <1-8>] [--serial] [--checks]
#   bash walk/run.sh <walk>… --fake-look [--moved <screen>,…|all] [--lanes <1-8>] [--serial] [--checks]
#   bash walk/run.sh <walk>… --bytes <a run's folder>
#   bash walk/run.sh --gh-build <folder> [--only-file <file>|<walk>…]  GitHub's three jobs (.github/workflows/walk.yml), never run by hand:
#   bash walk/run.sh --gh-shard <folder> <k>            the build once and the shards' plan, one shard's passes, and the
#   bash walk/run.sh --gh-join <folder> [--write]       verdict (below, "THE DAY'S WALK ON GITHUB")
#
# THE PICTURES ARE NOT IN GIT: git holds one list of them, walk/pictures.sha256 (a line a base picture: its sum, two spaces, its
# path), and each is one object of a private bucket, named by its sum (scripts/src/pictures.ts). On GitHub the shards compare sums
# and read the list alone; the last job fetches the pictures to their paths before the count, which refuses to start unless every
# line of the list has its file. A checkout on this Mac holds none.
#
# THE BASES ARE GITHUB'S, NOT THIS MAC'S: a base picture is named <screen>-<language>-<width><the table's seventh column>-linux.png
# (BASES_OS, below), taken on GitHub's runners and written only by a green run there (--gh-join --write). On a machine that is not
# that platform the verdict (no mode), --write and --steady refuse at once, exit 2: "== refused: the bases are linux's (GitHub's
# runners) and this machine is darwin: the walk's verdict runs on GitHub, a push of candidate". The small loops run as they did,
# --fake-look and --only, each saying in one line that the bases are not compared on this machine: they compare their own passes
# (fake to full-1, full-1 to full-2), skip the compare against the bases, and the look has its tests and no pairs. --checks and
# --bytes stay. WALK_OS stands in for the machine's platform (`uname -s`, lower case) in the stand-in tests only.
#
# THE DAY'S WALK ON GITHUB (the check queue's runner pushes the commit to GitHub's branch candidate: ops/candidate.sh): about 13 minutes
# on the clock and about 80 runner minutes, estimated from the 11-26 measures (a job's setup 43 to 62 s with its caches restored;
# piece 2's stack pass 452 to 540 s with its build, its fake 212 to 222 s). Three jobs, which run only on a runner (GITHUB_ACTIONS=true on
# linux; each checks Node against .node-version, pnpm and Playwright as the Mac does, and reads no strays, load, gate lock or claim):
#   --gh-build <folder> [<walk>…]  all twelve walks when none is named: builds the stack, the services walk's stack and the fake once
#             into <folder>/build, lists each walk's tests, makes the job list with every walk's second pass in it (a walk's fake, its
#             full-1 and full-2, a stack a test one job a test), packs it into at most 12 shards (longest first, each job into the
#             least-loaded shard, so a test's two stack passes run on two runners) as <folder>/shards/<k>.txt, and prints the shard
#             numbers as one JSON list (also <folder>/shards.json) for the workflow's matrix. <folder>/walks.txt names the walks.
#   --gh-shard <folder> <k>  shard k's jobs in order, one at a time, each as the Mac's pass_of runs one (the stack or the fake from
#             <folder>/build, then --inside); writes results-<k>.txt and pictures-<k>.tsv (each picture with its SHA-256 and whether it
#             is kept or removed), removes each picture whose SHA-256 is its base's in the list (byte-equal pictures are not
#             sent), prints the runner's processor and image, and exits 1 when a pass is red.
#   --gh-join <folder> [--write]  refuses unless every line of walk/pictures.sha256 has its file in the checkout (the workflow
#             fetches them first), joins every shard's results, puts back each removed picture from that base of the same
#             name and SHA-256, and runs steps 4 to 6 for every walk as the Mac does (each pass's tests; fake to full-1; full-1 to
#             full-2; full-1 to the bases with --moved all; the raw count; the verdict as printed below). The moved pictures of each red
#             comparison, both sides, at most 12 a comparison, go into <folder>/moved. With --write each green walk's bases are written
#             into the checkout under the -linux names, the -darwin ones gone, and <folder>/bases holds what a commit needs: the changed
#             and new bases with their paths, removed.txt, bases.sha256 (every base of the tree, from the repo root) and run.txt.
#             It keeps no steady record: nothing on a runner outlives the run.
# `main` being in the tree is ops/candidate.sh's check before the push: a runner's shallow checkout has no main.
#
# AFTER A RED, ONLY THE FAILED TESTS RUN AGAIN ON GITHUB (a part of the walk, never the verdict). The input is the pushed commit's
# message, in lines of two forms (a push has no input field, and a hand-started run's inputs need the workflow on main):
#   Walk-only: <walk>             every test of that walk
#   Walk-only: <walk>: <title>    one test, its title as Playwright lists it ("describe test", as --checks and the verdict print it)
# With no such line the run is the whole walk, the verdict. The workflow gives the lines to the build job through an environment
# variable (a message is text it must not run), writes them to a file and calls --gh-build <folder> --only-file <file>:
#   --gh-build   an unknown walk, or a title matching no test of its walk or more than one, refuses (exit 2, "== refused:"), the build
#                job red within about a minute. The jobs are the named tests' passes (the fake where the walk has one, full-1, full-2),
#                one a shard (at most 12); only what the named walks need is built (the services stack only for services).
#                <folder>/part.txt (a line a walk: the walk, its fake's and its stack's tests named) says the run is a part.
#   --gh-join    on a part it reads the same counts, counts the pictures against the bases only (--moved all, nothing written; --write
#                is refused), and ends "== only: <n> of <m> tests green; <j> pictures moved between passes, <k> against the bases; a
#                part of the walk, not the verdict" (red: "== only: red: …") and "== done", never "== verdict:". Exit 0 when every
#                named test passed and every count between passes reads 0, 1 otherwise. A base enters only from a whole run's green.
# A red run's last lines (the verdict's, or a part's before its "== only:") are the ready Walk-only lines, also in <folder>/only.txt
# (the walk-verdict artifact): one line a failed test (its title read from that pass's Playwright output; for a walk with a stack a
# test, the job's own pattern), one line, the whole walk, for a walk whose pictures differ between fake and full-1 or between full-1 and
# full-2 (a picture is named by its screen, language and width, not by its test), and a pass that took fewer tests than listed names
# its missing tests too. The session copies them into the empty commit's message (the index's step 1). Time: about 8 minutes on the
# clock and about 14 runner minutes for one test, a part of the whole walk's 13 minutes and 80.
#
# Walks: piece-1, piece-2, admin-lists, office-orders, driver-deliveries, office-reconcile, operator, passkeys, services, root-password, team, delete-client (the table below). It takes every picture of each walk on the
# fake UI (where the walk has one), then on the stack, then on fresh stacks again (only when it can matter, below), and counts raw the
# pixels that moved between the passes and against the committed base images: no comparator that skips softened edges, and one
# tolerance, between two passes only: a picture with at most 1,000 px differing (PASS_TOLERANCE_PIXELS in scripts/src/walks.ts) reads
# the same and is named "within the tolerance" with its count, shade and box. Green means fake = stack = stack again pixel for pixel
# (the second stack where it ran) bar that tolerance, and against the bases only the screens named in --moved moved, with none.
#   --moved   the screens whose base may move (the pictures' names without language and width), or all
#   --write   after a green read only: the first stack's pictures replace the walk's bases, new ones
#             are added and retired ones removed; the machine reads git's diff and commits
#   --checks  the refusals and Playwright's listings only, then stop
#   --lanes   how many passes run at once, 1 to 8 (default 4): every pass is a job (a walk's fake, a stack pass, or one
#             test's stack for a walk that runs a stack a test) and a lane that is free takes the next, each pass on a
#             stack of its own, its lines prefixed "[lane n]"; the order is every fake first, longest first, then every
#             stack pass longest first (the table's last two columns, seconds), so no lane waits on one walk
#   --serial  the same as --lanes 1: the jobs one after the other, in that order
#   --steady  every walk's second stack pass runs, and each that reads 0 is recorded: for a diagnosis, a measure, or the human's
#             ask. Not with --bytes.
#   --fake-look  a look in the middle of the day, never the verdict (about 4 minutes for all twelve walks on four lanes): the
#             same refusals, strays and lanes, but only each walk's fake pass runs (no stack is built or started), and each
#             fake's pictures are read against the bases, counts only. Each moved or new picture goes into $RUN/look/ as
#             <screen>-<language>-<width>.fake.png beside its .base.png (a new one has no base), and nothing else is in that
#             folder. It writes no base, no record and no second-pass decision, and prints no "== verdict:" line, so no reader
#             of a walk's log can take it for a run: its last lines are "== look: n screens moved (…), m new, in k walks; on
#             the fake alone, not the verdict" and "== done". A walk with no fake (piece-1) is named as left out. Exit 0 when
#             every fake pass took all its tests, whatever moved; 1 when a fake pass is red or its pictures cannot be read; 2
#             refused. With --moved, a moved screen not named is listed apart as "moved, not named", exit still 0. Refused
#             with --write, --bytes and --steady. The log's name ends in -look.
#   --only    after a red: only the tests of ONE named walk whose title matches the pattern (Playwright's --grep) run, and the run is
#             never the verdict. With --fake-look: those tests on the fake alone, read against the bases, the look's folder and
#             its pictures (about a minute for one piece-2 test). Without it: those tests on the fake and on both stack passes
#             (every second pass runs, whatever moved), with the comparisons between the passes and against the bases (about 3
#             minutes for one piece-2 test); the bases of the tests not run are retired, not red, and a picture that moved against
#             a base is named, not red. The last lines are "== only: <n> of <m> tests green, <k> screens moved (…), <j> new; a
#             part of <walk>[, on the fake alone], not the verdict" and "== done", never "== verdict:" (red: "== only: red: …").
#             Exit 0 when every matching test passed and every comparison between passes read 0, 1 otherwise, 2 refused: with
#             no walk or more than one, with --write, --bytes or --steady, and when the pattern matches no test of the walk
#             (--checks lists the titles). It writes no base and no record. The log's name ends in -only.
#   --bytes   no browser, no stack: each walk's full-1 pictures in a finished run's folder (the line "pictures and
#             results in" of run 1) against the sums of the committed list; any byte off, or a name on one
#             side only, is red. Alone: not with --write, --moved or --checks.
#
# BUILT ONCE: after the strays, `pnpm walk-build` builds the stack (c-storage, the audit service, the UI), the same stack with
# the services walk's stamp (when that walk runs) and the fake UI, once, into $RUN/build/{stack,services,fake}; the line "built
# once" says so. Each pass starts from its folder (CREDO_BUILT, which `pnpm stack` and `pnpm fake` read: they build nothing
# then, refuse by name a part that is missing, and never remove it). A build that ends red ends the run red before any pass.
# The run removes $RUN/build on every exit, so the run's folder keeps the pictures.
#
# THE COUNT: a walk's two comparisons (fake to full-1, full-1 to full-2) start in the background as soon as every pass of the
# walk has its line in results.txt, in the lane whose pass completed it, so their lines ("compare ...", prefixed "[lane n]")
# appear while other passes still run; the lane ends when they have. Each is bounded (WALK_COUNT_MAX, 300 seconds: past it,
# stopped and read red) and is in the lane's process group, so a stop reaches it. The join (step 4) reads their files in the
# walks' order, so raw.txt and the verdict read as ever, runs the two for a walk some pass of which never ran, and then
# compares each walk against the bases. A walk whose second pass did not run has only the first of the two comparisons.
# Two picture files of the same bytes read 0 moved without a decode (scripts/src/running/pixels.ts's comparePngs), here and
# in `shot`'s rule of two equal shots.
#
# THE SECOND STACK PASS (full-2) runs for a walk only when it can matter (the human's yes of 2026-11-29 08:50): when the walk's
# pictures moved or are new against its bases, or a cause of steadiness changed since the walk last read 0 between its two stacks.
# Moved or new is read on the run itself: as the walk's fake ends, its pictures are compared with the bases (counts only, "fake to the
# bases"; piece-1 has no fake, so its own full-1 stands, "full-1 as read for its second pass"), and a picture moved or new sends the
# second pass. A green run needs fake = full-1, so the fake against the bases says what full-1 will write; --moved does not matter
# here (the day's runs pass --moved all). A base retired alone sends nothing. The causes, read at step 1 and printed on one line:
#   browser     Chromium's revision and the headless shell's
#   playwright  walk/node_modules/@playwright/test's version
#   os          sw_vers -productVersion, sw_vers -buildVersion and uname -m
#   config      the blob id of walk/playwright.config.ts (the browser's switches, widths, timeouts)
#   capture     the blob ids of walk/support.ts and scripts/src/running/pixels.ts (the decode and compare `shot` settles by)
#   deps        the blob id of pnpm-lock.yaml (every dependency in one id)
#   spec        the blob id of the walk's own spec in walk/specs/ (its steps and waits), per walk
#   lanes       the lane count (the load the run puts on the Mac)
# A blob id is HEAD's (the run refuses a dirty tree); a cause that cannot be read ("unread") counts as changed. The record is
# $ROOT_DIR/logs/steady-walks.txt: one line a walk whose full-1 to full-2 read 0 and that is red nowhere else (walk, time, run
# folder, each cause as name=value, tab apart; a walk's last line is its record); no line, an unreadable file or a cause that
# differs sends the second pass, named with the first changed cause, its old and new value. A walk decided at step 1 (a cause
# changed, no record, --steady) can have its second pass claimed from the start; any other waits for its fake, and a lane with
# nothing else to take waits, once a second, while such a decision is pending. The line "second pass, <walk>: ..." says each
# decision, and the verdict lists the walks that skipped it apart. THE GUARD: a walk whose second pass did not run, but whose full-1
# moved or added a picture against its bases, is red ("its second pass did not run"), whatever --moved says, and --write writes
# nothing for it: no base enters or moves without the two stacks agreeing.
#
# TIME: about 13 minutes of passes for all twelve walks on four lanes (51 lane-minutes of passes in all, 18 of them second passes
# that a run skips where nothing moved; piece 2's fake and its stack passes, twelve tests' stacks a pass, run at once), after about a minute to build. A line "== n/6" prints with the time elapsed and the
# load; "-- stack k/K" within a pass.
# Run the small loops in YOUR terminal, on the Mac: they open a browser (headless Chromium). Nothing else may test on
# this Mac while they run: they refuse on a busy Mac, and a loaded Mac moves pixels.
#
# WHAT YOU SHOULD SEE AT THE END: "== verdict: green" and "== done", exit 0. A red names every
# comparison that moved and its raw count. Exit 1 red, 2 refused before acting (a line "== refused:"),
# 130 on Ctrl-C (the verdict is still logged). The log is $ROOT_DIR/logs/<date>-walk-<walks>.log; the
# pictures, results.txt (each pass's exit and tests passed) and raw.txt (each moved picture: pixels,
# largest shade, box) are in $ROOT_DIR/walks/run-<date>-<sha>/.
#
# WHAT IT CHANGES: the folders above (the build folder only while it runs), the log and logs/steady-walks.txt (appended to); with --write, the walks' base images (uncommitted);
# walk/test-results and walk/playwright-report (git-ignored). Strays first: a process of credo's whose
# parent is 1 (left by a killed stack) is stopped, named; one with a live parent is someone's run, and
# the script refuses. The worktree and $ROOT_DIR come from git, never from the environment.

set -uo pipefail

# The platform of the committed bases: GitHub's runners' (the walk's verdict runs there). A base is named
# <screen>-<language>-<width><the table's seventh column>-$BASES_OS.png. This machine's platform is `uname -s` in lower case;
# WALK_OS stands in for it in the stand-in tests only.
BASES_OS=linux
this_os="${WALK_OS:-$(uname -s | tr '[:upper:]' '[:lower:]')}"
bases_here() { [ "$this_os" = "$BASES_OS" ]; }

# One line a walk: name | spec | its fake project (- for none) | its full project | a stack per pass
# or per test (the operator's walk makes a client by a fixed code, so each test has a stack of its
# own) | the folder of its bases | the end of a base's name after the picture's, without the platform: the run appends
# -$BASES_OS (a row that still names one is refused) | the seconds of one
# stack pass | the seconds of its fake pass (- for none): the 11-29 01:21 run's, kept here so everyone
# reads the same table. They only order the jobs (longest first); a free lane takes the next, so the
# order needs to be about right, not exact. A stack a test shares the pass's seconds over its tests.
# Piece-2 runs a stack a test for speed, not for a fixed client code: its twelve tests are independent (a fresh browser context each,
# a client of its own from the seed door on every opening, a set of picture names no other test writes), so twelve stacks of about
# 0.75 minutes (half of a 60-screen walk, 120 seconds at most) spread over the lanes where one stack of the walk's six tests (then) held a lane for about 8 (walk-speed-5; each
# run proves it again: a test that met another's state would move a picture against its base or the fake).
WALKS='
piece-1|piece-1.spec.ts|-|chromium|pass|walk/specs/piece-1.spec.ts-snapshots|-chromium|91|-
piece-2|piece-2.spec.ts|fake|full|test|walk/specs/piece-2.spec.ts-snapshots|-full|483|190
admin-lists|lists.spec.ts|lists-fake|lists-full|pass|walk/specs/lists.spec.ts-snapshots|-lists-full|176|53
office-orders|orders.spec.ts|orders-fake|orders-full|pass|walk/specs/orders.spec.ts-snapshots|-orders-full|126|42
driver-deliveries|driver.spec.ts|driver-fake|driver-full|pass|walk/specs/driver.spec.ts-snapshots|-driver-full|61|19
office-reconcile|reconcile.spec.ts|reconcile-fake|reconcile-full|pass|walk/specs/reconcile.spec.ts-snapshots|-reconcile-full|70|23
operator|operator.spec.ts|operator-fake|operator-full|test|walk/specs/operator.spec.ts-snapshots|-operator-full|66|32
passkeys|operator-passkeys.spec.ts|passkeys-fake|passkeys-full|test|walk/specs/operator-passkeys.spec.ts-snapshots|-passkeys-full|56|19
services|operator-services.spec.ts|services-fake|services-full|pass|walk/specs/operator-services.spec.ts-snapshots|-services-full|16|16
root-password|operator-root-password.spec.ts|root-password-fake|root-password-full|test|walk/specs/operator-root-password.spec.ts-snapshots|-root-password-full|49|13
team|operator-team.spec.ts|team-fake|team-full|test|walk/specs/operator-team.spec.ts-snapshots|-team-full|50|16
delete-client|operator-delete-client.spec.ts|delete-client-fake|delete-client-full|test|walk/specs/operator-delete-client.spec.ts-snapshots|-delete-client-full|45|12
'
walk_field() { # <walk> <column>
  printf '%s\n' "$WALKS" | awk -F'|' -v w="$1" -v c="$2" '$1 == w { print $c }'
}
walk_suffix() { printf '%s-%s' "$(walk_field "$1" 7)" "$BASES_OS"; } # <walk>: the end of a base's name after the picture's
walk_names() { printf '%s\n' "$WALKS" | awk -F'|' 'NF > 1 { print $1 }'; }

self="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/$(basename "${BASH_SOURCE[0]}")"
tree="$(cd "$(dirname "$self")/.." && git rev-parse --show-toplevel 2>/dev/null)" || {
  echo "== refused: $self is not inside a git worktree"
  exit 2
}
# $ROOT_DIR is the folder that holds .bare: the parent of the repository's common git folder.
common="$(git -C "$tree" rev-parse --path-format=absolute --git-common-dir 2>/dev/null)" || {
  echo "== refused: cannot read the repository's git folder from $tree"
  exit 2
}
root="$(dirname "$common")"
want_node="v26.12.1"
want_playwright="1.64"
max_load=12
gate_lock="$root/.gate-lock"
# stranger_lock: whether a gate lock is there that is not the caller's. A one-off (or a gate) that holds the lock and runs
# this script exports GATE_HOLDER, its pid, which its owner file names first ("pid=<pid> ..."): that lock is the caller's.
stranger_lock() {
  [ -e "$gate_lock" ] || return 1
  [ -n "${GATE_HOLDER:-}" ] || return 0
  case "$(cat "$gate_lock/owner" 2>/dev/null)" in "pid=$GATE_HOLDER "*) return 1 ;; esac
  return 0
}
began="$(date +%s)"
# nvm loads lazily in the human's zsh, so a bash script finds Homebrew's older node: nvm's own folder
# for the wanted node goes first on PATH, exported so the stack and the walk inherit it.
node_bin="${NVM_DIR:-$HOME/.nvm}/versions/node/$want_node/bin"
if [ -x "$node_bin/node" ]; then
  PATH="$node_bin:$PATH"
  export PATH
fi
# Nothing the walk or the stack reads comes from outside (the --inside part below is this script's
# own, started with the folders it needs).
if [ "${1:-}" != "--inside" ]; then
  unset CREDO_SHOTS_DIR CREDO_FAKE_DIR CREDO_REFERENCE_DIR CREDO_BUILT CREDO_BUILD PLAYWRIGHT_BROWSERS_PATH RUN_DIR
fi

elapsed() {
  local s=$(($(date +%s) - began))
  printf '%dm%02ds' $((s / 60)) $((s % 60))
}
load_now() { uptime | sed -n 's/.*load averages*: *\([0-9][0-9.,]*\).*/\1/p' | tr ',' '.'; }
# One line before each comparison, as pass_of stamps a pass: the lines either side give its own time.
compare_stamp() { echo "-- compare $1 (load $(load_now); elapsed $(elapsed))"; }
plain() { sed $'s/\x1b\\[[0-9;]*m//g'; }
# The raw count and the strays' choice are TypeScript under the gate (scripts/src/walks.ts).
tool() { (cd "$tree/scripts" && node --import tsx src/walks-main.ts "$@"); }
# A title as a regular expression that matches itself, for Playwright's -g.
regex_escape() {
  # shellcheck disable=SC2016 # the sed program holds literal characters, nothing to expand
  sed 's#[][\.*^$()+?{}|/]#\\&#g'
}
walk_pw() { pnpm --filter @credo/walk exec playwright "$@"; }
# Playwright's own listing of a project's tests (placeholders for what the specs read when they load; no browser needed).
listing_env=(CREDO_URL=http://127.0.0.1:1 CREDO_SEED_URL=http://127.0.0.1:1 CREDO_CLIENT_CODE=x CREDO_ROOT_NAME=x CREDO_ROOT_PASSWORD=x CREDO_OPERATOR_NAME=x CREDO_OPERATOR_PASSWORD=x CREDO_SHOTS_DIR=/nonexistent)
list_titles() { # <project> [-g pattern]: one line a test, "describe test"
  local project="$1"
  shift
  (cd "$tree/walk" && env "${listing_env[@]}" pnpm exec playwright test --list --project "$project" "$@" 2>&1 </dev/null | plain |
    awk -F' › ' '/^[[:space:]]*\[/ { print $(NF - 1) " " $NF }')
}
# A comparison that does not end in COUNT_MAX seconds is stopped and read red (a hung compare would hold its lane, and the run, for ever).
COUNT_MAX="${WALK_COUNT_MAX:-300}"
kill_tree() { # <pid>: its children first, then it
  local child
  for child in $(pgrep -P "$1" 2>/dev/null); do kill_tree "$child"; done
  kill -TERM "$1" 2>/dev/null
}
bounded() { # <out file> <command…>: the command's text to the file; its own exit, or 124 when it ran past COUNT_MAX seconds
  local outf="$1" pid ticks=0
  shift
  "$@" >"$outf" 2>&1 </dev/null &
  pid=$!
  while kill -0 "$pid" 2>/dev/null; do
    ticks=$((ticks + 1))
    if [ "$ticks" -ge $((COUNT_MAX * 5)) ]; then
      kill_tree "$pid"
      wait "$pid" 2>/dev/null
      echo "  the comparison did not end in $COUNT_MAX s and was stopped" >>"$outf"
      return 124
    fi
    sleep 0.2
  done
  wait "$pid"
}

# Inside a stack or the fake: one pass of one walk, run by `pnpm stack -- bash <this file> --inside
# <phase> <walk> <pattern> <k>` (phase fake, full-1 or full-2; k the job's number). The pictures go to CREDO_SHOTS_DIR; the
# pass's exit and tests passed go to $RUN_DIR/results.txt, and this part always ends 0: whether a pass
# is red is the outer part's to say.
if [ "${1:-}" = "--inside" ]; then
  [ -n "${RUN_DIR:-}" ] && [ -n "${CREDO_SHOTS_DIR:-}" ] || {
    echo "--inside is for this script's own stack only"
    exit 97
  }
  phase="${2:-}" walk="${3:-}" pattern="${4:-}" k="${5:-0}"
  case "$phase" in fake) project="$(walk_field "$walk" 3)" ;; *) project="$(walk_field "$walk" 4)" ;; esac
  [ -n "$project" ] && [ "$project" != - ] || exit 97
  cd "$tree" || exit 97
  trap 'echo "-- interrupted (elapsed $(elapsed))"; exit 130' INT TERM HUP
  out="$RUN_DIR/out/$phase-$walk-$k.out"
  # Playwright's own output folder, one a job (k), so lanes at once do not empty each other's.
  args=(--project "$project" --reporter=list --output "$RUN_DIR/pw/$phase-$walk-$k")
  [ -z "$pattern" ] || args+=(-g "$pattern")
  walk_pw test "${args[@]}" 2>&1 </dev/null | tee "$out"
  rc="${PIPESTATUS[0]}"
  echo "$phase $walk $k $rc $(plain <"$out" | awk '/^[[:space:]]+[0-9]+ passed/ { p += $1 } END { print p + 0 }')" >>"$RUN_DIR/results.txt"
  exit 0
fi

# GitHub's three jobs (.github/workflows/walk.yml): --gh-build, --gh-shard and --gh-join. Each reads files and runs commands
# only (no strays, load, gate lock or claim: a runner is a fresh machine) and refuses unless it is on a runner (GITHUB_ACTIONS=true
# on linux). Their text goes to stdout; the workflow keeps it.
gh_refuse() {
  echo "== refused: $1"
  exit 2
}
gh_on_runner() { # <mode>
  { [ "${GITHUB_ACTIONS:-}" = true ] && [ "$this_os" = linux ]; } ||
    gh_refuse "$1 runs on a GitHub runner only (GITHUB_ACTIONS=true on linux), and this is $this_os${GITHUB_ACTIONS:+ with GITHUB_ACTIONS=$GITHUB_ACTIONS}: the walk's verdict is a push of candidate"
}
sha256_of() { # <file>
  if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | cut -d' ' -f1; else shasum -a 256 "$1" | cut -d' ' -f1; fi
}
# The committed list of the walks' base pictures (the header's "THE PICTURES ARE NOT IN GIT").
pictures_list="$tree/walk/pictures.sha256"
base_sum() { # <base's path from the root>: its sum in the list, empty when the list does not name it
  awk -v p="$1" 'substr($0, 67) == p { print substr($0, 1, 64); exit }' "$pictures_list"
}
# --bytes: a walk's pictures in a run's folder against the sums of its bases in the list, by name; the text of a comparison
# (its first line, a line a picture that differs, "result: …"), exit 1 when anything differs
bytes_against_list() { # <walk> <folder of pictures> <label>
  local here f
  here="$(for f in "$2"/*.png; do
    [ -e "$f" ] || continue
    printf '%s\t%s\n' "$(basename "$f")" "$(sha256_of "$f")"
  done)"
  printf '%s\n' "$here" | awk -F'\t' -v dir="$(walk_field "$1" 6)/" -v end="$(walk_suffix "$1").png" -v label="$3" '
    FILENAME != "-" {
      path = substr($0, 67)
      if (index(path, dir) == 1 && substr(path, length(path) - length(end) + 1) == end) {
        name = substr(path, length(dir) + 1)
        want[substr(name, 1, length(name) - length(end)) ".png"] = substr($0, 1, 64)
      }
      next
    }
    $1 == "" { next }
    $1 in want {
      pairs++
      if (want[$1] != $2) { moved++; lines = lines "  moved " $1 ": bytes differ\n" }
      delete want[$1]
      next
    }
    { new++; lines = lines "  only in the left: " $1 "\n" }
    END {
      for (name in want) { lacking++; lines = lines "  only in the right: " name "\n" }
      if (pairs + new + lacking == 0) lines = "  no pictures to compare\n"
      printf "compare %s: %d pictures, %d moved, %d new, %d without a counterpart, 0 unreadable\n", label, pairs, moved, new, lacking
      printf "%s", lines
      red = moved + new + lacking > 0 || pairs == 0
      print red ? "result: red: the bytes differ from the list" : "result: green"
      exit red
    }
  ' "$pictures_list" -
}
# gh_toolchain <node|pw|browser>: node and pnpm (Node from .node-version, which setup-node installs, not the Mac's nvm pin); pw adds
# Playwright's version; browser adds its Chromium and headless shell.
gh_toolchain() {
  local level="$1" t gh_node node_now gh_pnpm pnpm_now pw
  for t in node pnpm git awk; do command -v "$t" >/dev/null 2>&1 || gh_refuse "$t is not installed"; done
  gh_node="v$(tr -d ' \t\r\n' <"$tree/.node-version" 2>/dev/null)"
  [ "$gh_node" != v ] || gh_refuse "no .node-version in $tree"
  node_now="$(node --version 2>&1)"
  [ "$node_now" = "$gh_node" ] || gh_refuse "node is '$node_now', .node-version wants $gh_node"
  gh_pnpm="$(sed -n 's/.*"packageManager": *"pnpm@\([^"+]*\).*/\1/p' "$tree/package.json" 2>/dev/null | head -1)"
  pnpm_now="$(cd "$tree" && pnpm --version 2>&1 | tail -1)"
  [ -n "$gh_pnpm" ] && [ "$pnpm_now" = "$gh_pnpm" ] || gh_refuse "pnpm is '$pnpm_now', the repo's packageManager wants '${gh_pnpm:-unread}'"
  [ -d "$tree/node_modules" ] || gh_refuse "no node_modules in $tree: the install comes first"
  [ "$level" != node ] || return 0
  pw="$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' "$tree/walk/node_modules/@playwright/test/package.json" 2>/dev/null | head -1)"
  case "$pw" in
    "$want_playwright".*) ;;
    *) gh_refuse "Playwright is '${pw:-unread}', expected $want_playwright.x" ;;
  esac
  [ "$level" = browser ] || return 0
  local cpath crev sdir
  cpath="$(cd "$tree/walk" && node --input-type=module -e "import { chromium } from '@playwright/test'; console.log(chromium.executablePath())" 2>/dev/null | tail -1)"
  [ -n "$cpath" ] && [ -e "$cpath" ] || gh_refuse "Playwright's Chromium is not installed (${cpath:-no path read})"
  crev="$(printf '%s' "$cpath" | sed -n 's#.*/chromium-\([0-9][0-9]*\)/.*#\1#p')"
  sdir="$(dirname "$(printf '%s' "$cpath" | sed 's#/chromium-[0-9][0-9]*/.*#/x#')")/chromium_headless_shell-$crev"
  [ -n "$crev" ] && [ -d "$sdir" ] || gh_refuse "Playwright's headless shell is not installed (looked for ${sdir:-none})"
  echo "  node $node_now, pnpm $pnpm_now, Playwright $pw, Chromium r$crev"
}
gh_services_stamp() { sed -n "/^export const DEMO_SERVICES/,/^};/s/^  build: '\([0-9a-f]*\)',\$/\1/p" "$tree/shared/src/demo.ts"; }
gh_walk_args() { # sets gh_walks to the walks named, or all of them
  local a
  gh_walks=()
  for a in "$@"; do
    walk_names | grep -qx "$a" || gh_refuse "unknown walk '$a' (walks: $(walk_names | tr '\n' ' '))"
    gh_walks+=("$a")
  done
  [ ${#gh_walks[@]} -gt 0 ] || while IFS= read -r a; do gh_walks+=("$a"); done <<<"$(walk_names)"
}

# gh_only_parse <file>: the Walk-only lines of a commit message (or of a verdict's only.txt), one of two forms:
#   Walk-only: <walk>              every test of that walk
#   Walk-only: <walk>: <title>     one test, its title as Playwright lists it ("describe test")
# Any other line is ignored. Sets gh_walks (the walks named, once each, in order) and gh_only_rows (a line a walk and title, the title
# empty for a whole walk). An unknown walk, or no line at all, refuses.
gh_only_parse() {
  local line rest walk title
  gh_walks=()
  gh_only_rows=""
  while IFS= read -r line || [ -n "$line" ]; do
    line="${line%$'\r'}"
    case "$line" in "Walk-only: "*) ;; *) continue ;; esac
    rest="$(printf '%s' "${line#Walk-only: }" | sed 's/[[:space:]]*$//')"
    case "$rest" in
      *": "*)
        walk="${rest%%: *}"
        title="${rest#*: }"
        ;;
      *)
        walk="$rest"
        title=""
        ;;
    esac
    walk_names | grep -qx "$walk" || gh_refuse "unknown walk '$walk' in the Walk-only lines (walks: $(walk_names | tr '\n' ' '))"
    case " ${gh_walks[*]-} " in *" $walk "*) ;; *) gh_walks+=("$walk") ;; esac
    gh_only_rows+="$walk"$'\t'"$title"$'\n'
  done <"$1"
  [ ${#gh_walks[@]} -gt 0 ] || gh_refuse "no Walk-only line in $1"
}

# --gh-build <folder> [--only-file <file>] [<walk>…]: the stack, the services walk's stack and the fake built once into <folder>/build; the jobs of every
# pass (every walk's fake, full-1 and full-2; a walk with a stack a test, one job a test) packed into at most 12 shards, longest
# first, each into the least-loaded shard, so equal jobs (a test's two stack passes) fall into different shards.
# With --only-file <file> the run is a part: the walks and tests the file's Walk-only lines name, their three passes (the fake where
# the walk has one, full-1, full-2), a test a job where the walk has a stack a test; <folder>/part.txt (a line a walk: the walk, its
# fake's and its stack's tests named) says so. A walk unknown, a title matching no test of its walk or more than one, refuses.
gh_build() {
  gh_on_runner --gh-build
  local folder="${1:-}"
  [ -n "$folder" ] || gh_refuse "--gh-build needs a folder"
  mkdir -p "$folder" || gh_refuse "cannot make $folder"
  folder="$(cd "$folder" && pwd)"
  shift
  local part="" gh_only_rows="" plan=""
  if [ "${1:-}" = --only-file ]; then
    [ -n "${2:-}" ] && [ -f "$2" ] || gh_refuse "--only-file needs a file: ${2:-none given}"
    [ $# -eq 2 ] || gh_refuse "--only-file names the walks: no walk is named beside it"
    part=yes
    gh_only_parse "$2"
  else
    gh_walk_args "$@"
  fi
  gh_toolchain pw
  local walk project titles n pattern title test_patterns="" need_stack="" need_fake="" demo_build="" built_what=""
  local sel whole sel_pat fake_n full_n full_total=0 fake_pat pass_pat c
  for walk in "${gh_walks[@]}"; do
    sel=""
    whole=yes
    sel_pat=""
    fake_n=0
    full_n=0
    fake_pat=""
    pass_pat=""
    if [ -n "$part" ]; then
      sel="$(printf '%s' "$gh_only_rows" | awk -F'\t' -v w="$walk" '$1 == w && $2 != "" && !seen[$2]++ { print $2 }')"
      if ! printf '%s' "$gh_only_rows" | awk -F'\t' -v w="$walk" '$1 == w && $2 == "" { f = 1 } END { exit !f }'; then
        whole=""
        while IFS= read -r title; do
          pattern="$(printf '%s' "$title" | regex_escape)"
          sel_pat="${sel_pat:+$sel_pat|}$pattern"
        done <<<"$sel"
      fi
    fi
    for project in "$(walk_field "$walk" 4)" "$(walk_field "$walk" 3)"; do
      [ "$project" != - ] || continue
      titles="$(list_titles "$project")"
      n="$(printf '%s\n' "$titles" | sed '/^$/d' | wc -l | tr -d ' ')"
      [ "$n" -gt 0 ] || gh_refuse "Playwright lists no test for project $project ($walk)"
      echo "  $walk: $project lists $n tests"
      if [ "$project" = "$(walk_field "$walk" 4)" ]; then
        full_n="$n"
        full_total="$n"
        if [ -z "$whole" ]; then
          # a part: each title must match exactly one test of the walk's stack project
          while IFS= read -r title; do
            pattern="$(printf '%s' "$title" | regex_escape)"
            c="$(gh_titles_n_pattern "$project" "$pattern")"
            [ "$c" = 1 ] || gh_refuse "'$title' matches $c tests of $walk (project $project), and exactly 1 is needed: walk/run.sh $walk --checks lists the titles"
            [ "$(walk_field "$walk" 5)" != test ] || test_patterns="$test_patterns$walk"$'\t'"$pattern"$'\n'
          done <<<"$sel"
          full_n="$(gh_titles_n_pattern "$project" "$sel_pat")"
          pass_pat="$sel_pat"
        elif [ "$(walk_field "$walk" 5)" = test ]; then
          while IFS= read -r title; do
            pattern="$(printf '%s' "$title" | regex_escape)"
            [ "$(gh_titles_n_pattern "$project" "$pattern")" = 1 ] || gh_refuse "the pattern for '$title' does not match exactly 1 test"
            test_patterns="$test_patterns$walk"$'\t'"$pattern"$'\n'
          done <<<"$titles"
        fi
      else
        fake_n="$n"
        if [ -z "$whole" ]; then
          fake_n="$(gh_titles_n_pattern "$project" "$sel_pat")"
          [ "$fake_n" -gt 0 ] || gh_refuse "the named tests of $walk match no test of its fake (project $project)"
          fake_pat="$sel_pat"
        fi
      fi
    done
    plan="$plan$walk"$'\t'"$full_total"$'\t'"$fake_pat"$'\t'"$pass_pat"$'\t'"$fake_n"$'\t'"$full_n"$'\n'
    [ "$walk" = services ] || need_stack=yes
    [ "$(walk_field "$walk" 3)" = - ] || need_fake=yes
  done
  case " ${gh_walks[*]} " in
    *" services "*)
      demo_build="$(gh_services_stamp)"
      [ -n "$demo_build" ] || gh_refuse "the fake's build could not be read from shared/src/demo.ts"
      ;;
  esac
  mkdir -p "$folder/build" "$folder/shards" "$folder/out" || gh_refuse "cannot make $folder"
  printf '%s\n' "${gh_walks[@]}" >"$folder/walks.txt"
  gh_build_one() { # <kind> <name> [the build stamp]
    local kind="$1" name="$2" benv=() brc
    [ -z "${3:-}" ] || benv=(CREDO_BUILD="$3")
    (cd "$tree" && env ${benv[@]+"${benv[@]}"} pnpm walk-build -- "$kind" "$folder/build/$name" >"$folder/out/build-$name.out" 2>&1 </dev/null)
    brc=$?
    echo "  built $name: exit $brc (elapsed $(elapsed))"
    [ "$brc" -eq 0 ] || {
      tail -20 "$folder/out/build-$name.out" | sed 's/^/    /'
      echo "== build red: the $name build exited $brc, so no pass runs; its text: $folder/out/build-$name.out"
      exit 1
    }
  }
  echo "  building once into $folder/build (elapsed $(elapsed))"
  if [ -n "$need_stack" ]; then gh_build_one stack stack && built_what="stack"; fi
  if [ -n "$demo_build" ]; then gh_build_one stack services "$demo_build" && built_what="${built_what:+$built_what, }services"; fi
  if [ -n "$need_fake" ]; then gh_build_one fake fake && built_what="${built_what:+$built_what, }fake"; fi
  echo "  built once: ${built_what:-nothing} in $folder/build (elapsed $(elapsed))"

  # The jobs: weight (tenths of a second, at least 1), phase, order, walk, which of how many, the test's pattern or nothing. In a part
  # a walk's weights are scaled by the share of its tests that run.
  local order=0 w phase weight ntests idx pat full_total_w full_n_w
  : >"$folder/jobs.raw"
  for w in "${gh_walks[@]}"; do
    [ "$(walk_field "$w" 3)" != - ] || continue
    order=$((order + 1))
    full_total_w="$(printf '%s' "$plan" | awk -F'\t' -v w="$w" '$1 == w { print $2 }')"
    full_n_w="$(printf '%s' "$plan" | awk -F'\t' -v w="$w" '$1 == w { print $6 }')"
    pat="$(printf '%s' "$plan" | awk -F'\t' -v w="$w" '$1 == w { print $3 }')"
    weight=$(($(walk_field "$w" 9) * 10 * full_n_w / full_total_w))
    printf '%s\tfake\t%s\t%s\t1\t1\t%s\n' "$((weight > 0 ? weight : 1))" "$order" "$w" "$pat" >>"$folder/jobs.raw"
  done
  for w in "${gh_walks[@]}"; do
    full_total_w="$(printf '%s' "$plan" | awk -F'\t' -v w="$w" '$1 == w { print $2 }')"
    full_n_w="$(printf '%s' "$plan" | awk -F'\t' -v w="$w" '$1 == w { print $6 }')"
    for phase in full-1 full-2; do
      if [ "$(walk_field "$w" 5)" = pass ]; then
        order=$((order + 1))
        weight=$(($(walk_field "$w" 8) * 10 * full_n_w / full_total_w))
        pat="$(printf '%s' "$plan" | awk -F'\t' -v w="$w" '$1 == w { print $4 }')"
        printf '%s\t%s\t%s\t%s\t1\t1\t%s\n' "$((weight > 0 ? weight : 1))" "$phase" "$order" "$w" "$pat" >>"$folder/jobs.raw"
      else
        ntests="$(printf '%s' "$test_patterns" | awk -F'\t' -v w="$w" '$1 == w' | wc -l | tr -d ' ')"
        weight=$(($(walk_field "$w" 8) * 10 / full_total_w))
        idx=0
        while IFS= read -r pat; do
          idx=$((idx + 1))
          order=$((order + 1))
          printf '%s\t%s\t%s\t%s\t%s\t%s\t%s\n' "$((weight > 0 ? weight : 1))" "$phase" "$order" "$w" "$idx" "$ntests" "$pat" >>"$folder/jobs.raw"
        done <<<"$(printf '%s' "$test_patterns" | awk -F'\t' -v w="$w" '$1 == w { print $2 }')"
      fi
    done
  done
  if [ -n "$part" ]; then
    printf '%s' "$plan" | awk -F'\t' -v OFS='\t' '{ print $1, $5, $6 }' >"$folder/part.txt"
    echo "  a part of the walk: $(awk -F'\t' '{ n += $3 } END { print n + 0 }' "$folder/part.txt") tests in $(wc -l <"$folder/part.txt" | tr -d ' ') walks, not the verdict"
  fi
  local job_total
  job_total="$(wc -l <"$folder/jobs.raw" | tr -d ' ')"
  sort -t $'\t' -k1,1nr -k2,2 -k3,3n "$folder/jobs.raw" | awk -F'\t' -v OFS='\t' -v max=12 -v n="$job_total" -v dir="$folder/shards" '
    BEGIN { s = (n < max) ? n : max; for (i = 1; i <= s; i++) load[i] = 0 }
    { best = 1; for (i = 2; i <= s; i++) if (load[i] < load[best]) best = i
      load[best] += $1; print $2, $4, $5, $6, $7 > (dir "/" best ".txt") }'
  rm -f "$folder/jobs.raw"
  local shard_total=$((job_total < 12 ? job_total : 12)) k list=""
  for ((k = 1; k <= shard_total; k++)); do
    echo "  shard $k: $(wc -l <"$folder/shards/$k.txt" | tr -d ' ') jobs"
    list="${list:+$list,}$k"
  done
  echo "  $job_total jobs in $shard_total shards (every walk's second pass included)"
  echo "[$list]" >"$folder/shards.json"
  echo "[$list]"
}
gh_titles_n_pattern() { list_titles "$1" -g "$2" | sed '/^$/d' | wc -l | tr -d ' '; } # <project> <pattern>

# --gh-shard <folder> <k>: shard k's jobs in order, one at a time, each started from <folder>/build as the Mac's pass_of starts one.
gh_shard() {
  gh_on_runner --gh-shard
  local folder="${1:-}" k="${2:-}"
  [ -d "$folder" ] && [ -n "$k" ] || gh_refuse "--gh-shard needs a folder and a shard number"
  folder="$(cd "$folder" && pwd)"
  case "$k" in *[!0-9]* | "") gh_refuse "the shard number is '$k'" ;; esac
  [ -f "$folder/shards/$k.txt" ] || gh_refuse "no shard $k in $folder/shards"
  [ -s "$pictures_list" ] || gh_refuse "no walk/pictures.sha256: a shard compares each picture with its base's sum there"
  gh_toolchain browser
  local rd="$folder/shard-$k" jobs_n n=0 phase walk pat built stamp red="" demo_build
  mkdir -p "$rd/out" "$rd/pw" || gh_refuse "cannot make $rd"
  : >"$rd/results.txt"
  export RUN_DIR="$rd"
  jobs_n="$(wc -l <"$folder/shards/$k.txt" | tr -d ' ')"
  demo_build=""
  grep -q "$(printf '\tservices\t')" "$folder/shards/$k.txt" && {
    demo_build="$(gh_services_stamp)"
    [ -n "$demo_build" ] || gh_refuse "the fake's build could not be read from shared/src/demo.ts"
  }
  echo "== shard $k: $jobs_n jobs (elapsed $(elapsed))"
  while IFS=$'\t' read -r phase walk _ _ pat; do
    n=$((n + 1))
    echo "-- shard $k job $n/$jobs_n: $phase, $walk${pat:+, $pat} (elapsed $(elapsed))"
    mkdir -p "$folder/$phase/$walk"
    if [ "$phase" = fake ]; then
      (cd "$tree" && CREDO_BUILT="$folder/build/fake" CREDO_SHOTS_DIR="$folder/$phase/$walk" pnpm fake -- bash "$self" --inside "$phase" "$walk" "$pat" "$n" 2>&1 </dev/null)
    else
      built="$folder/build/stack"
      stamp=()
      if [ "$walk" = services ]; then
        built="$folder/build/services"
        stamp=(CREDO_BUILD="$demo_build")
      fi
      (cd "$tree" && env BODY_ENCODING=off SIGN_UP_DAY=demo-today ${stamp[@]+"${stamp[@]}"} CREDO_BUILT="$built" CREDO_SHOTS_DIR="$folder/$phase/$walk" pnpm stack -- bash "$self" --inside "$phase" "$walk" "$pat" "$n" 2>&1 </dev/null)
    fi
    echo "  exited $? after $(elapsed)"
  done <"$folder/shards/$k.txt"
  cp "$rd/results.txt" "$folder/results-$k.txt"
  # every picture with its SHA-256; the pictures equal to their bases leave the folder, the moved and new ones stay
  local tsv="$folder/pictures-$k.tsv" picture name base sum state kept=0 gone=0
  : >"$tsv"
  while IFS=$'\t' read -r phase walk; do
    for picture in "$folder/$phase/$walk"/*.png; do
      [ -e "$picture" ] || continue
      name="$(basename "$picture")"
      base="$(walk_field "$walk" 6)/${name%.png}$(walk_suffix "$walk").png"
      sum="$(sha256_of "$picture")"
      state=kept
      if [ "$(base_sum "$base")" = "$sum" ]; then state=removed; fi
      printf '%s\t%s\t%s\t%s\t%s\n' "$phase" "$walk" "$name" "$sum" "$state" >>"$tsv"
      if [ "$state" = removed ]; then
        rm -f "$picture"
        gone=$((gone + 1))
      else
        kept=$((kept + 1))
      fi
    done
  done < <(awk -F'\t' '!seen[$1 FS $2]++ { print $1 "\t" $2 }' "$folder/shards/$k.txt")
  echo "  pictures: $kept moved or new (kept), $gone equal to their bases (not sent)"
  local cpu cores
  cpu="$(lscpu 2>/dev/null | sed -n 's/^Model name: *//p' | head -n 1 | tr '|=' '//')"
  cores="$(lscpu 2>/dev/null | sed -n 's/^CPU(s): *//p' | head -n 1)"
  echo "shard $k runner: processor ${cpu:-unread}, ${cores:-unread} processors, image ${ImageOS:-unread} ${ImageVersion:-unread}" | tee "$folder/runner-$k.txt"
  # red: a job with no line, a pass that did not exit 0
  [ "$(wc -l <"$folder/results-$k.txt" | tr -d ' ')" = "$jobs_n" ] || red="$(wc -l <"$folder/results-$k.txt" | tr -d ' ') of $jobs_n passes left a result"
  awk '$4 != 0 { bad = 1 } END { exit !bad }' "$folder/results-$k.txt" && red="${red:+$red; }a pass exited red"
  if [ -n "$red" ]; then
    echo "== shard $k: red: $red"
    exit 1
  fi
  echo "== shard $k: green: $jobs_n passes"
  exit 0
}

# --gh-join <folder> [--write]: every shard's results and pictures joined, the removed pictures put back from the checkout's bases, and
# the Mac's steps 4 to 6 for every walk (each pass's tests; fake to full-1; full-1 to full-2; full-1 to the bases with --moved all;
# the raw count; the verdict as the Mac prints it). With --write, each green walk's bases are written under the bases' platform
# name into the checkout, and <folder>/bases holds what a commit needs: the changed and new bases, removed.txt, bases.sha256, run.txt.
gh_join() {
  gh_on_runner --gh-join
  local folder="${1:-}" write="" a
  [ -n "$folder" ] && [ -d "$folder" ] || gh_refuse "--gh-join needs the folder the shards were saved into"
  folder="$(cd "$folder" && pwd)"
  shift
  for a in "$@"; do
    case "$a" in
      --write) write=yes ;;
      *) gh_refuse "--gh-join takes only --write, not '$a'" ;;
    esac
  done
  local part=""
  [ ! -f "$folder/part.txt" ] || part=yes
  [ -z "$part" ] || [ -z "$write" ] || gh_refuse "a part of the walk writes no base: --write is for a whole run"
  gh_toolchain node
  [ -s "$folder/walks.txt" ] || gh_refuse "no walks.txt in $folder: the build's plan is missing"
  local walks=() w verdicts=() reds=() red_walks=" " results="$folder/results.txt" f
  while IFS= read -r w; do
    walk_names | grep -qx "$w" || gh_refuse "walks.txt names an unknown walk '$w'"
    walks+=("$w")
  done <"$folder/walks.txt"
  # Before the count: every base the list names must be here, or its picture would read as new and pass.
  [ -s "$pictures_list" ] || gh_refuse "no walk/pictures.sha256: the count has no list of its bases"
  local line lacking=""
  while IFS= read -r line || [ -n "$line" ]; do
    [ -f "$tree/${line:66}" ] && [ -r "$tree/${line:66}" ] || lacking+="${line:66}"$'\n'
  done <"$pictures_list"
  if [ -n "$lacking" ]; then
    printf '%s' "$lacking" | sed 's/^/== missing: /'
    gh_refuse "$(printf '%s' "$lacking" | wc -l | tr -d ' ') of walk/pictures.sha256's pictures are not here: they are fetched first (pictures fetch)"
  fi
  echo "== 3/6 the passes joined (elapsed $(elapsed))"
  : >"$results"
  : >"$folder/raw.txt"
  : >"$folder/runners.txt"
  for f in "$folder"/results-*.txt; do [ -e "$f" ] && cat "$f" >>"$results"; done
  for f in "$folder"/runner-*.txt; do [ -e "$f" ] && cat "$f" >>"$folder/runners.txt"; done
  echo "  $(wc -l <"$results" | tr -d ' ') pass results from $(find "$folder" -maxdepth 1 -name 'results-*.txt' | wc -l | tr -d ' ') shards; $(wc -l <"$folder/runners.txt" | tr -d ' ') runners:"
  sed 's/^/    /' "$folder/runners.txt"
  # the pictures a shard did not send, put back from the checkout's base of the same name when its bytes are the recorded ones
  local phase name sha state base put=0
  for f in "$folder"/pictures-*.tsv; do
    [ -e "$f" ] || continue
    while IFS=$'\t' read -r phase w name sha state; do
      [ "$state" = removed ] || continue
      base="$tree/$(walk_field "$w" 6)/${name%.png}$(walk_suffix "$w").png"
      if [ -f "$base" ] && [ "$(sha256_of "$base")" = "$sha" ]; then
        mkdir -p "$folder/$phase/$w"
        cp "$base" "$folder/$phase/$w/$name"
        put=$((put + 1))
      else
        reds+=("a picture not sent could not be put back from its base: $phase $w $name")
        red_walks+="$w "
      fi
    done <"$f"
  done
  echo "  $put pictures put back from their bases"
  part_n() { awk -F'\t' -v w="$1" -v c="$2" '$1 == w { print $c }' "$folder/part.txt"; } # <walk> <column: 2 its fake's tests, 3 its stack's>
  read_passes() { # <phase> <walk> <expected tests>
    local phase="$1" pw="$2" want="$3" got bad
    got="$(awk -v p="$phase" -v w="$pw" '$1 == p && $2 == w { n += $5 } END { print n + 0 }' "$results")"
    bad="$(awk -v p="$phase" -v w="$pw" '$1 == p && $2 == w && $4 != 0 { print "pass " $3 " exit " $4 }' "$results" | tr '\n' ';')"
    echo "  $phase $pw: $got of $want tests passed${bad:+; $bad}"
    if [ "$got" != "$want" ] || [ -n "$bad" ]; then
      reds+=("$phase $pw took $got of $want tests${bad:+ ($bad)}")
      red_walks+="$pw "
    fi
  }
  for w in "${walks[@]}"; do
    if [ -n "$part" ]; then
      [ "$(walk_field "$w" 3)" = - ] || read_passes fake "$w" "$(part_n "$w" 2)"
      read_passes full-1 "$w" "$(part_n "$w" 3)"
      read_passes full-2 "$w" "$(part_n "$w" 3)"
      continue
    fi
    [ "$(walk_field "$w" 3)" = - ] || read_passes fake "$w" "$(gh_titles_n "$(walk_field "$w" 3)")"
    read_passes full-1 "$w" "$(gh_titles_n "$(walk_field "$w" 4)")"
    read_passes full-2 "$w" "$(gh_titles_n "$(walk_field "$w" 4)")"
  done

  # the bases under the pictures' names, as the Mac's run makes them
  local bw_base
  for w in "${walks[@]}"; do
    mkdir -p "$folder/bases-view/$w"
    for bw_base in "$tree/$(walk_field "$w" 6)"/*.png; do
      [ -e "$bw_base" ] || continue
      cp "$bw_base" "$folder/bases-view/$w/$(basename "$bw_base" "$(walk_suffix "$w").png").png"
    done
  done
  # keep_moved <id> <output of a comparison> <dir a> <dir b>: both sides of its moved pictures, at most 12
  keep_moved() {
    local id="$1" out="$2" da="$3" db="$4" kept=0 n
    while IFS= read -r n; do
      [ -n "$n" ] || continue
      [ "$kept" -lt 12 ] || break
      [ -f "$da/$n" ] && [ -f "$db/$n" ] || continue
      mkdir -p "$folder/moved/$id/a" "$folder/moved/$id/b"
      cp "$da/$n" "$folder/moved/$id/a/$n"
      cp "$db/$n" "$folder/moved/$id/b/$n"
      kept=$((kept + 1))
    done <<<"$(printf '%s\n' "$out" | sed -n 's/^  moved \([^ :]*\.png\):.*/\1/p')"
  }
  echo "== 4/6 the raw count: every pixel that moved (elapsed $(elapsed))"
  local out rc label opts between=0 against=0 cm cn moved_walks=" "
  gh_compare() { # <id> <label> <dir a> <dir b> [options…]
    local id="$1" label="$2" da="$3" db="$4"
    shift 4
    echo "-- compare $label (elapsed $(elapsed))"
    bounded "$folder/compare-$id.out" tool compare "$label" "$da" "$db" "$@"
    rc=$?
    out="$(cat "$folder/compare-$id.out")"
    echo "$out"
    # the pictures that moved or are new, from the comparison's own count line (a part prints them)
    cm="$(printf '%s\n' "$out" | grep '^compare ' | head -1 | sed -n 's/^compare .*: [0-9]* pictures, \([0-9]*\) moved, \([0-9]*\) new.*/\1/p')"
    cn="$(printf '%s\n' "$out" | grep '^compare ' | head -1 | sed -n 's/^compare .*: [0-9]* pictures, \([0-9]*\) moved, \([0-9]*\) new.*/\2/p')"
    case "$id" in
      *-full-1-bases) against=$((against + ${cm:-0} + ${cn:-0})) ;;
      *)
        between=$((between + ${cm:-0} + ${cn:-0}))
        # a walk whose pictures differ between passes: the ready lines name it whole
        [ "${cm:-0}" -eq 0 ] || moved_walks+="$(printf '%s' "$id" | sed 's/-fake-full-1$//; s/-full-1-full-2$//') "
        ;;
    esac
    verdicts+=("$(printf '%s\n' "$out" | sed -n 1p | sed 's/^compare //'): $(printf '%s\n' "$out" | tail -1)")
    [ "$rc" -eq 0 ] || keep_moved "$id" "$out" "$da" "$db"
  }
  for w in "${walks[@]}"; do
    if [ "$(walk_field "$w" 3)" != - ]; then
      gh_compare "$w-fake-full-1" "fake to full-1: $w" "$folder/fake/$w" "$folder/full-1/$w" --raw "$folder/raw.txt"
      [ "$rc" -eq 0 ] || {
        reds+=("fake to full-1: $w")
        red_walks+="$w "
      }
    fi
    gh_compare "$w-full-1-full-2" "full-1 to full-2: $w" "$folder/full-1/$w" "$folder/full-2/$w" --raw "$folder/raw.txt"
    [ "$rc" -eq 0 ] || {
      reds+=("full-1 to full-2: $w")
      red_walks+="$w "
    }
    opts=(--bases --raw "$folder/raw.txt" --moved all)
    # a base of a test that did not run has no picture: retired, not red
    [ -z "$write$part" ] || opts+=(--allow-retired)
    gh_compare "$w-full-1-bases" "full-1 to the bases: $w" "$folder/full-1/$w" "$folder/bases-view/$w" "${opts[@]}"
    [ "$rc" -eq 0 ] || {
      reds+=("full-1 to the bases: $w")
      red_walks+="$w "
    }
  done

  echo "== 5/6 the bases (elapsed $(elapsed))"
  if [ -n "$part" ]; then
    echo "  not asked: a part of the walk writes no base"
  elif [ -z "$write" ]; then
    echo "  not asked (--write)"
  else
    local dir suffix picture written pre changed=0
    mkdir -p "$folder/bases"
    : >"$folder/bases/removed.txt"
    for w in "${walks[@]}"; do
      case "$red_walks" in
        *" $w "*)
          echo "  $w: not written: the read is red"
          continue
          ;;
      esac
      dir="$(walk_field "$w" 6)"
      suffix="$(walk_suffix "$w")"
      pre="$folder/bases-before/$w"
      mkdir -p "$pre"
      for picture in "$tree/$dir"/*.png; do [ -e "$picture" ] && cp "$picture" "$pre/"; done
      rm -f "$tree/$dir"/*.png
      mkdir -p "$tree/$dir"
      written=0
      for picture in "$folder/full-1/$w"/*.png; do
        [ -e "$picture" ] || continue
        name="$(basename "$picture" .png)$suffix.png"
        cp "$picture" "$tree/$dir/$name"
        written=$((written + 1))
        if [ ! -f "$pre/$name" ] || [ "$(sha256_of "$pre/$name")" != "$(sha256_of "$picture")" ]; then
          mkdir -p "$folder/bases/$dir"
          cp "$picture" "$folder/bases/$dir/$name"
          changed=$((changed + 1))
        fi
      done
      for picture in "$pre"/*.png; do
        [ -e "$picture" ] || continue
        [ -f "$tree/$dir/$(basename "$picture")" ] || echo "$dir/$(basename "$picture")" >>"$folder/bases/removed.txt"
      done
      echo "  $w: $written bases written"
    done
    (cd "$tree" && find walk/specs -type f -name '*.png' -path '*-snapshots/*' | LC_ALL=C sort | while IFS= read -r picture; do
      printf '%s  %s\n' "$(sha256_of "$picture")" "$picture"
    done) >"$folder/bases/bases.sha256"
    printf '%s\n' "${GITHUB_SHA:-unread}" >"$folder/bases/run.txt"
    echo "  $changed bases changed or new, $(wc -l <"$folder/bases/removed.txt" | tr -d ' ') removed, $(wc -l <"$folder/bases/bases.sha256" | tr -d ' ') bases in the tree; in $folder/bases"
  fi

  # gh_only_lines: the ready Walk-only lines of a red run into <folder>/only.txt: one line a failed test (its title from that pass's
  # Playwright output, or, for a walk with a stack a test, from the job's own pattern), and one line, the whole walk, where pictures
  # differ between fake and full-1 or between full-1 and full-2 (a picture is named by its screen, language and width, not by its test).
  # A pass that took fewer tests than listed names its missing tests too.
  gh_only_lines() {
    local only_whole="$moved_walks" only_tests="" sf k n phase jw pat row rc_j got_j bad kind project outf title want_n lt_args=() oline
    if [ ! -d "$folder/shards" ]; then
      # no plan of the jobs: a walk with a red pass is named whole
      only_whole+="$red_walks"
    else
      for sf in "$folder"/shards/*.txt; do
        [ -e "$sf" ] || continue
        k="$(basename "$sf" .txt)"
        n=0
        while IFS=$'\t' read -r phase jw _ _ pat; do
          n=$((n + 1))
          kind="$(walk_field "$jw" 5)"
          row="$(awk -v p="$phase" -v w="$jw" -v n="$n" '$1 == p && $2 == w && $3 == n { print $4 " " $5 }' "$folder/results-$k.txt" 2>/dev/null | head -1)"
          bad=""
          if [ -z "$row" ]; then
            bad=yes
          else
            rc_j="${row%% *}"
            got_j="${row##* }"
            [ "$rc_j" = 0 ] || bad=yes
            if [ -z "$bad" ] && [ "$kind" = test ] && [ "$phase" != fake ] && [ "$got_j" != 1 ]; then bad=yes; fi
            if [ -z "$bad" ]; then
              case "$red_walks" in
                *" $jw "*)
                  # a walk that took too few tests: this pass is bad when it took fewer than it was to
                  if [ "$phase" = fake ]; then project="$(walk_field "$jw" 3)"; else project="$(walk_field "$jw" 4)"; fi
                  lt_args=()
                  [ -z "$pat" ] || lt_args=(-g "$pat")
                  want_n="$(list_titles "$project" ${lt_args[@]+"${lt_args[@]}"} | sed '/^$/d' | wc -l | tr -d ' ')"
                  [ "$got_j" = "$want_n" ] || bad=yes
                  ;;
              esac
            fi
          fi
          [ -n "$bad" ] || continue
          if [ "$kind" = test ] && [ "$phase" != fake ]; then
            only_tests+="$jw"$'\t'"$(printf '%s' "$pat" | sed 's/\\\(.\)/\1/g')"$'\n'
            continue
          fi
          if [ "$phase" = fake ]; then project="$(walk_field "$jw" 3)"; else project="$(walk_field "$jw" 4)"; fi
          outf="$folder/shard-$k/out/$phase-$jw-$n.out"
          lt_args=()
          [ -z "$pat" ] || lt_args=(-g "$pat")
          if [ -f "$outf" ] && plain <"$outf" | grep -Eq '^[[:space:]]+(✓|✘|[0-9]+\)) '; then
            plain <"$outf" | grep -E '^[[:space:]]+✓[[:space:]]+[0-9]+ \[' | sed -E 's/^[[:space:]]+✓[[:space:]]+[0-9]+ //' | gh_pw_title >"$folder/.passed"
            list_titles "$project" ${lt_args[@]+"${lt_args[@]}"} | sed '/^$/d' >"$folder/.listed"
            while IFS= read -r title; do
              [ -z "$title" ] || only_tests+="$jw"$'\t'"$title"$'\n'
            done <<<"$(awk 'NR == FNR { p[$0] = 1; next } !($0 in p)' "$folder/.passed" "$folder/.listed")"
            rm -f "$folder/.passed" "$folder/.listed"
          elif [ -z "$pat" ]; then
            only_whole+="$jw "
          else
            while IFS= read -r title; do
              [ -z "$title" ] || only_tests+="$jw"$'\t'"$title"$'\n'
            done <<<"$(list_titles "$project" "${lt_args[@]}" | sed '/^$/d')"
          fi
        done <"$sf"
      done
    fi
    for oline in "${walks[@]}"; do
      case "$only_whole" in
        *" $oline "*) echo "Walk-only: $oline" ;;
        *) printf '%s' "$only_tests" | awk -F'\t' -v w="$oline" '$1 == w && !seen[$2]++ { print "Walk-only: " w ": " $2 }' ;;
      esac
    done >"$folder/only.txt"
  }

  echo "== 6/6 the verdict (elapsed $(elapsed))"
  printf '  %s\n' ${verdicts[@]+"${verdicts[@]}"}
  : >"$folder/only.txt"
  [ ${#reds[@]} -eq 0 ] || gh_only_lines
  gh_only_print() {
    [ -s "$folder/only.txt" ] || return 0
    echo "-- run again alone: the next push's commit message carries these lines ($folder/only.txt)"
    cat "$folder/only.txt"
  }
  if [ -n "$part" ]; then
    # a part of the walk is not the walk: the last lines are "== only:" and "== done", never "== verdict:"
    local o_got=0 o_want=0 o_w o_min o_p
    for o_w in "${walks[@]}"; do
      o_want=$((o_want + $(part_n "$o_w" 3)))
      o_min="$(awk -v w="$o_w" -v hf="$([ "$(walk_field "$o_w" 3)" = - ] && echo 0 || echo 1)" '$2 == w { n[$1] += $5 } END { m = n["full-1"] + 0; if (n["full-2"] + 0 < m) m = n["full-2"] + 0; if (hf == 1 && n["fake"] + 0 < m) m = n["fake"] + 0; print m }' "$results")"
      o_p="$o_min"
      o_got=$((o_got + o_p))
    done
    local o_tail="$o_got of $o_want tests green; $between pictures moved between passes, $against against the bases; a part of the walk, not the verdict"
    if [ ${#reds[@]} -eq 0 ]; then
      echo "== only: $o_tail"
      echo "== done at $(date '+%H:%M:%S') (elapsed $(elapsed))"
      exit 0
    fi
    gh_only_print
    echo "== only: red: $(printf '%s; ' "${reds[@]}")$o_tail"
    echo "== done at $(date '+%H:%M:%S') (elapsed $(elapsed))"
    exit 1
  fi
  if [ ${#reds[@]} -eq 0 ]; then
    echo "== verdict: green: ${#verdicts[@]} comparisons, every raw count as asked; results in $folder"
    echo "== done at $(date '+%H:%M:%S') (elapsed $(elapsed))"
    exit 0
  fi
  echo "== verdict: red: $(printf '%s; ' "${reds[@]}")with the raw counts above; the moved pictures are in $folder/moved"
  gh_only_print
  echo "== done at $(date '+%H:%M:%S') (elapsed $(elapsed))"
  exit 1
}
gh_pw_title() { # Playwright's lines "[project] › file › describe › test (1.2s)" on stdin: "describe test", as list_titles prints them
  sed -E 's/ \(retry #[0-9]+\)//; s/[[:space:]]*\([0-9.]+(ms|s|m)\)[[:space:]]*$//; s/ ─.*$//' | awk -F' › ' 'NF > 1 { print $(NF - 1) " " $NF }'
}
gh_titles_n() { list_titles "$1" | sed '/^$/d' | wc -l | tr -d ' '; } # <project>: how many tests Playwright lists

gh_main() {
  local mode="$1"
  shift
  case "$mode" in
    --gh-build) gh_build "$@" ;;
    --gh-shard) gh_shard "$@" ;;
    --gh-join) gh_join "$@" ;;
  esac
}
case "${1:-}" in
  --gh-build | --gh-shard | --gh-join)
    gh_main "$@"
    exit $?
    ;;
esac

# The log's name from the walks named; the log is appended to, every line `tee -ai`'d (-i: a Ctrl-C
# reaches the script and its children but not the tee, so the verdict lands).
names=""
for arg in "$@"; do
  case "$arg" in -*) ;; *) walk_names | grep -qx "$arg" && names="$names-$arg" ;; esac
done
case " $* " in *" --fake-look "*) names="$names-look" ;; esac
case " $* " in *" --only "*) names="$names-only" ;; esac
logdir="$root/logs"
mkdir -p "$logdir" 2>/dev/null
log="$logdir/$(date '+%Y%m%d-%H%M')-walk${names:--none}.log"

main() {
  local interrupted="" walks=() moved="" write="" checks_only="" bytes_from="" serial="" lanes=4 lanes_given="" steady_all="" look="" only="" only_args=()
  trap 'interrupted="at $(elapsed)"' INT TERM HUP
  refuse() {
    echo "== refused: $1"
    exit 2
  }
  echo "== walk/run.sh $* — $(date '+%Y-%m-%d %H:%M:%S %z')"
  while [ $# -gt 0 ]; do
    case "$1" in
      --moved)
        [ $# -ge 2 ] && [ "${2#-}" = "$2" ] || refuse "--moved needs a list of screens or all"
        moved="$2"
        shift
        ;;
      --write) write=yes ;;
      --checks) checks_only=yes ;;
      --steady) steady_all=yes ;;
      --fake-look) look=yes ;;
      --only)
        [ $# -ge 2 ] && [ "${2#-}" = "$2" ] || refuse "--only needs a pattern: the part of a test's title to run again"
        only="$2"
        only_args=(-g "$2")
        shift
        ;;
      --serial)
        serial=yes
        lanes=1
        ;;
      --lanes)
        [ $# -ge 2 ] || refuse "--lanes needs a number from 1 to 8"
        case "$2" in
          [1-8]) lanes="$2" lanes_given=yes ;;
          *) refuse "--lanes needs a number from 1 to 8, not '$2'" ;;
        esac
        shift
        ;;
      --bytes)
        [ $# -ge 2 ] && [ "${2#-}" = "$2" ] || refuse "--bytes needs a run's folder"
        bytes_from="$2"
        shift
        ;;
      -*) refuse "unknown option $1 (walks: $(walk_names | tr '\n' ' '); options: --moved --write --checks --lanes --serial --steady --fake-look --only --bytes)" ;;
      *)
        walk_names | grep -qx "$1" || refuse "unknown walk '$1' (walks: $(walk_names | tr '\n' ' '))"
        walks+=("$1")
        ;;
    esac
    shift
  done
  # a row of the table that still names a platform would put it twice in a base's name
  local tb_rows
  tb_rows="$(printf '%s\n' "$WALKS" | awk -F'|' 'NF > 1 && $7 ~ /-(darwin|linux|win32)$/ { print $1 }' | tr '\n' ' ')"
  [ -z "$tb_rows" ] || refuse "the table's seventh column still names a platform for: $tb_rows; the run appends -$BASES_OS itself"
  [ ${#walks[@]} -gt 0 ] || refuse "no walk named (walks: $(walk_names | tr '\n' ' '))"
  if [ -n "$only" ]; then
    [ ${#walks[@]} -eq 1 ] || refuse "--only is a part of one walk: name exactly one walk, not ${#walks[@]}"
    [ -z "$write$bytes_from$steady_all" ] || refuse "--only is a part of a walk, never the verdict: not with --write, --bytes or --steady"
  fi
  if [ -n "$look" ]; then
    [ -z "$write$bytes_from$steady_all" ] || refuse "--fake-look is a look, never the verdict: not with --write, --bytes or --steady"
    local lk_has="" lk_w
    for lk_w in "${walks[@]}"; do [ "$(walk_field "$lk_w" 3)" = - ] || lk_has=yes; done
    [ -n "$lk_has" ] || refuse "--fake-look needs a walk that has a fake (piece-1 has none)"
  fi

  # The bases are another platform's: a verdict, --steady or --write here would count every pixel of text. The small loops (--fake-look,
  # --only), --checks and --bytes stay.
  if ! bases_here && [ -z "$look$only$checks_only$bytes_from" ]; then
    refuse "the bases are $BASES_OS's (GitHub's runners) and this machine is $this_os: the walk's verdict runs on GitHub, a push of candidate"
  fi

  local sha
  sha="$(git -C "$tree" rev-parse --short HEAD 2>/dev/null)" || refuse "cannot read the worktree's commit"
  local run
  run="$root/walks/run-$(date '+%Y-%m-%d-%H%M%S')-$sha"
  local results="$run/results.txt" verdicts=() reds=() red_walks=" "

  finish() { # <verdict> <exit>
    echo "== verdict: $1"
    echo "== done at $(date '+%H:%M:%S') (elapsed $(elapsed))"
    exit "$2"
  }
  stop_if_interrupted() {
    [ -z "$interrupted" ] || {
      local left
      left="$(ps -axo pid=,ppid=,command= 2>/dev/null | tool strays "$root" "$me" 2>/dev/null | tr '\n' ';')"
      [ -n "$left" ] && left="left running: $left" || left="nothing of credo's is left running"
      finish "red: interrupted $interrupted; $left; what ran is in $run" 130
    }
  }

  if [ -n "$bytes_from" ]; then
    [ -z "$write$moved$checks_only$serial$lanes_given$steady_all" ] || refuse "--bytes stands alone: not with --write, --moved, --checks, --lanes, --serial or --steady"
    # Run 2 of a full run: files only, so no browser, no stack, no load check.
    echo "== 1/2 checks (elapsed $(elapsed))"
    local dirty_b tool_name walk
    dirty_b="$(git -C "$tree" status --porcelain 2>&1)" || refuse "git status failed: $dirty_b"
    [ -z "$dirty_b" ] || refuse "the worktree is not clean: $(printf '%s\n' "$dirty_b" | head -5 | tr '\n' ';')"
    [ -d "$bytes_from" ] || refuse "$bytes_from is not a folder"
    [ -s "$pictures_list" ] || refuse "no walk/pictures.sha256: --bytes reads the bases' sums there"
    for tool_name in node git; do
      command -v "$tool_name" >/dev/null 2>&1 || refuse "$tool_name is not installed"
    done
    [ "$(node --version 2>&1)" = "$want_node" ] || refuse "node is '$(node --version 2>&1)', expected $want_node from $node_bin"
    for walk in "${walks[@]}"; do
      ls "$bytes_from/full-1/$walk"/*.png >/dev/null 2>&1 || refuse "no pictures of $walk in $bytes_from/full-1/$walk"
    done
    echo "  $(git -C "$tree" rev-parse --abbrev-ref HEAD) at $sha, clean; reading $bytes_from"
    mkdir -p "$run" || finish "red: cannot make $run" 1
    echo "== 2/2 the bytes of run 1's pictures against the list's sums (elapsed $(elapsed))"
    local bw bout brc
    for bw in "${walks[@]}"; do
      compare_stamp "run 1 to the bases: $bw"
      bout="$(bytes_against_list "$bw" "$bytes_from/full-1/$bw" "run 1 to the bases: $bw")"
      brc=$?
      echo "$bout"
      verdicts+=("$(printf '%s\n' "$bout" | sed -n 1p | sed 's/^compare //'): $(printf '%s\n' "$bout" | tail -1)")
      [ $brc -eq 0 ] || reds+=("bytes: $bw")
    done
    [ ${#reds[@]} -eq 0 ] || finish "red: $(printf '%s; ' "${reds[@]}")(bytes, against $bytes_from)" 1
    finish "green: ${#verdicts[@]} byte comparisons, every count 0" 0
  fi

  echo "== 1/6 checks (elapsed $(elapsed))"
  local tool_name
  for tool_name in pnpm node git awk ps uptime; do
    command -v "$tool_name" >/dev/null 2>&1 || refuse "$tool_name is not installed"
  done
  local node_now want_pnpm pnpm_now
  node_now="$(node --version 2>&1)"
  [ "$node_now" = "$want_node" ] || refuse "node is '$node_now' ($(command -v node)), expected $want_node from $node_bin"
  want_pnpm="$(sed -n 's/.*"packageManager": *"pnpm@\([^"+]*\).*/\1/p' "$tree/package.json" 2>/dev/null | head -1)"
  pnpm_now="$(cd "$tree" && pnpm --version 2>&1 | tail -1)"
  [ -n "$want_pnpm" ] && [ "$pnpm_now" = "$want_pnpm" ] || refuse "pnpm is '$pnpm_now', the repo's packageManager wants '${want_pnpm:-unread}'"
  local dirty
  dirty="$(git -C "$tree" status --porcelain 2>&1)" || refuse "git status failed: $dirty"
  [ -z "$dirty" ] || refuse "the worktree is not clean: $(printf '%s\n' "$dirty" | head -5 | tr '\n' ';')"
  git -C "$tree" rev-parse -q --verify MERGE_HEAD >/dev/null 2>&1 && refuse "a merge is going in the worktree"
  git -C "$tree" merge-base --is-ancestor main HEAD 2>/dev/null || refuse "main is not merged into $(git -C "$tree" rev-parse --abbrev-ref HEAD): the walks must run on main's code"
  [ -d "$tree/node_modules" ] || refuse "no node_modules in $tree: run pnpm install --offline --frozen-lockfile there first"
  ! stranger_lock || refuse "the gate lock $gate_lock is there: a gate is running; wait for it"
  local load
  load="$(load_now)"
  [ -n "$load" ] || refuse "the Mac's load could not be read from uptime"
  awk -v l="$load" -v m="$max_load" 'BEGIN { exit !(l <= m) }' || refuse "the Mac's one-minute load is $load, above $max_load: wait until it is quiet"
  local pw_version
  pw_version="$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' "$tree/walk/node_modules/@playwright/test/package.json" 2>/dev/null | head -1)"
  case "$pw_version" in
    "$want_playwright".*) ;;
    *) refuse "Playwright is '${pw_version:-unread}', expected $want_playwright.x" ;;
  esac
  local chromium_path chromium_rev shell_dir install_hint
  chromium_path="$(cd "$tree/walk" && node --input-type=module -e "import { chromium } from '@playwright/test'; console.log(chromium.executablePath())" 2>/dev/null | tail -1)"
  install_hint="run once: pnpm --filter @credo/walk exec playwright install chromium"
  [ -n "$chromium_path" ] && [ -e "$chromium_path" ] || refuse "Playwright's Chromium is not installed (${chromium_path:-no path read}): $install_hint"
  chromium_rev="$(printf '%s' "$chromium_path" | sed -n 's#.*/chromium-\([0-9][0-9]*\)/.*#\1#p')"
  shell_dir="$(dirname "$(printf '%s' "$chromium_path" | sed 's#/chromium-[0-9][0-9]*/.*#/x#')")/chromium_headless_shell-$chromium_rev"
  [ -n "$chromium_rev" ] && [ -d "$shell_dir" ] || refuse "Playwright's headless shell is not installed (looked for ${shell_dir:-none}): $install_hint"
  # The browser read above must still be there at each pass: an install by another project here can
  # delete it mid-run. Sets browser_what to what is missing; returns 0 when something is.
  browser_what=""
  browser_gone() {
    browser_what=""
    [ -e "$chromium_path" ] || browser_what="the executable $chromium_path"
    [ -d "$shell_dir" ] || browser_what="${browser_what:+$browser_what and }the headless shell folder $shell_dir"
    [ -n "$browser_what" ]
  }
  # An install by another project deletes every browser no claim names, and a claim naming this
  # worktree dies with it: the trunk's install holds the claim. Written once if absent (a terminal
  # that can write the browser folder), checked every run.
  local claim_line
  claim_line="$(git -C "$tree" worktree list --porcelain 2>/dev/null | tool claim "$(dirname "$shell_dir")" "$chromium_rev")" || {
    # the way to write it is named only where writing was the failure; --checks needs a walk named
    case "$claim_line" in
      *"cannot be written"*) claim_line="$claim_line; from a terminal that can write the browser folder, once: bash $self $(walk_names | head -1) --checks" ;;
    esac
    refuse "$claim_line"
  }
  echo "  $claim_line"
  echo "  node $node_now, pnpm $pnpm_now, Playwright $pw_version, Chromium r$chromium_rev; load $load (at most $max_load); no gate lock; $(git -C "$tree" rev-parse --abbrev-ref HEAD) at $sha, clean, main in"

  # Playwright's own listing of each walk's projects (placeholders for what the specs read when they
  # load; no browser needed). A stack a test: each test's title is a pattern that must match 1.
  local walk project titles n pattern test_patterns=""
  for walk in "${walks[@]}"; do
    for project in "$(walk_field "$walk" 3)" "$(walk_field "$walk" 4)"; do
      [ "$project" != - ] || continue
      titles="$(list_titles "$project" ${only_args[@]+"${only_args[@]}"})"
      n="$(printf '%s\n' "$titles" | sed '/^$/d' | wc -l | tr -d ' ')"
      [ "$n" -gt 0 ] || refuse "Playwright lists no test${only:+ matching --only "$only"} for project $project ($walk)${only:+; --checks lists the titles}"
      echo "  $walk: $project lists $n tests"
      if [ "$project" = "$(walk_field "$walk" 4)" ] && [ "$(walk_field "$walk" 5)" = test ]; then
        while IFS= read -r title; do
          pattern="$(printf '%s' "$title" | regex_escape)"
          [ "$(list_titles "$project" -g "$pattern" | sed '/^$/d' | wc -l | tr -d ' ')" = 1 ] || refuse "the pattern for '$title' does not match exactly 1 test"
          # the walk's stacks, one a test: the jobs below are made from these, not listed a second time
          test_patterns="$test_patterns$walk"$'\t'"$pattern"$'\n'
        done <<<"$titles"
      fi
    done
  done

  # The causes of steadiness, read once here: a walk's second stack pass is needed only where its pictures moved or are new against
  # the bases (read below, on the fake) or where one of these changed since the walk last read 0 between its two stacks (the record,
  # logs/steady-walks.txt). A cause that cannot be read is "unread", and counts as changed. The reading and comparing is TypeScript
  # (scripts/src/walks.ts, `steady`); this only collects the values. The blob ids are HEAD's, which match the files on disk: the run
  # refuses a dirty tree.
  local steady_file="$root/logs/steady-walks.txt" common_causes causes_lines="" checked="" os_a os_b os_c os_now capture
  blob_of() { git -C "$tree" rev-parse -q --verify "HEAD:$1" 2>/dev/null || echo unread; }
  os_a="$(sw_vers -productVersion 2>/dev/null)"
  os_b="$(sw_vers -buildVersion 2>/dev/null)"
  os_c="$(uname -m 2>/dev/null)"
  if [ -n "$os_a" ] && [ -n "$os_b" ] && [ -n "$os_c" ]; then os_now="$os_a,$os_b,$os_c"; else os_now=unread; fi
  capture="$(blob_of walk/support.ts),$(blob_of scripts/src/running/pixels.ts)"
  case "$capture" in *unread*) capture=unread ;; esac
  common_causes="$(printf 'browser=chromium-%s,shell-%s\tplaywright=%s\tos=%s\tconfig=%s\tcapture=%s\tdeps=%s\tlanes=%s' \
    "$chromium_rev" "${shell_dir##*-}" "$pw_version" "$os_now" "$(blob_of walk/playwright.config.ts)" "$capture" "$(blob_of pnpm-lock.yaml)" "$lanes")"
  for walk in "${walks[@]}"; do
    causes_lines="$causes_lines$(printf '%s\t%s\tspec=%s' "$walk" "$common_causes" "$(blob_of "walk/specs/$(walk_field "$walk" 2)")")"$'\n'
  done
  echo "  causes of steadiness: ${common_causes//$'\t'/; }; each walk's spec"
  if [ -n "$steady_all" ] || [ -n "$only" ]; then
    local steady_why="--steady asked every second pass"
    [ -z "$only" ] || steady_why="--only runs every pass of the tests it names"
    for walk in "${walks[@]}"; do checked="$checked$walk"$'\t'"run"$'\t'"$steady_why"$'\n'; done
  else
    checked="$(printf '%s' "$causes_lines" | tool steady check "$steady_file" 2>&1)" || checked=""
  fi

  # Nothing else of credo's running. A strays' choice from the process list: the leftovers of a
  # killed run (parent 1) are stopped below; a run with a live parent is someone's, and this refuses.
  local listing found kind pid cmd strays=() busy=() me
  # macOS's bash 3.2 has no $BASHPID: the pid of this shell is the parent of a `sh` it starts.
  me="$(sh -c 'echo $PPID')"
  listing="$(ps -axo pid=,ppid=,command= 2>&1)" || refuse "the process list could not be read (ps: $(printf '%s' "$listing" | tr '\n' ' '))"
  found="$(printf '%s\n' "$listing" | tool strays "$root" "$me")" || refuse "the process list is not readable: $found"
  while read -r kind pid cmd; do
    case "$kind" in
      stray) strays+=("$pid") && echo "  stray $pid: $cmd" ;;
      busy) busy+=("$pid") && echo "  busy $pid: $cmd" ;;
    esac
  done <<<"$found"
  [ ${#busy[@]} -eq 0 ] || refuse "another walk, stack or fake of credo's is running (pids ${busy[*]}): wait for it"
  [ -z "$checks_only" ] || finish "checks only: nothing was run (${#strays[@]} strays would be stopped)" 0

  echo "== 2/6 the strays (elapsed $(elapsed))"
  if [ ${#strays[@]} -eq 0 ]; then
    echo "  none"
  else
    for pid in "${strays[@]}"; do kill -TERM "$pid" 2>/dev/null; done
    local waited=0
    while [ $waited -lt 5 ]; do
      sleep 1
      waited=$((waited + 1))
      local alive=""
      for pid in "${strays[@]}"; do kill -0 "$pid" 2>/dev/null && alive="$alive $pid"; done
      [ -n "$alive" ] || break
    done
    for pid in "${strays[@]}"; do
      if kill -0 "$pid" 2>/dev/null; then
        kill -KILL "$pid" 2>/dev/null
        echo "  stopped $pid (KILL after 5 s)"
      else
        echo "  stopped $pid (TERM)"
      fi
    done
  fi
  stop_if_interrupted

  mkdir -p "$run/out" "$run/jobs" "$run/decide" || finish "red: cannot make $run" 1
  : >"$results"
  : >"$run/raw.txt"
  echo "  pictures and results in $run"
  export RUN_DIR="$run"
  # The built copy goes with the run, on every way out of it (a green end, a red one, a refusal, Ctrl-C): the run's folder keeps the pictures.
  # shellcheck disable=SC2064  # the path is read now, on purpose: the trap runs where `run` may be gone
  trap "rm -rf $(printf '%q' "$run/build")" EXIT

  # The stack, the services walk's stack and the fake are built once, before any pass (pnpm walk-build; each verdict is its
  # exit code), and every pass starts from its folder (CREDO_BUILT). The services walk's UI is built with the build its fake
  # shows (shared/src/demo.ts), so the page names one build on the stack as it does on the fake.
  local demo_build="" need_stack="" need_fake="" w_built
  for walk in "${walks[@]}"; do
    [ "$walk" = services ] || need_stack=yes
    [ "$(walk_field "$walk" 3)" = - ] || need_fake=yes
  done
  # a look builds no stack, so it reads no stamp for the services' stack
  case " ${look:-${walks[*]}} " in
    *" services "*)
      demo_build="$(sed -n "/^export const DEMO_SERVICES/,/^};/s/^  build: '\([0-9a-f]*\)',\$/\1/p" "$tree/shared/src/demo.ts")"
      [ -n "$demo_build" ] || finish "red: the fake's build could not be read from shared/src/demo.ts; no pass ran" 1
      ;;
  esac
  # a look runs the fakes alone: no stack is built, and so no services' stamped stack either
  [ -z "$look" ] || need_stack=""
  build_one() { # <kind> <folder name> [the build stamp]: pnpm walk-build, its text in $run/out/build-<name>.out
    local kind="$1" name="$2" benv=() brc
    [ -z "${3:-}" ] || benv=(CREDO_BUILD="$3")
    (cd "$tree" && env ${benv[@]+"${benv[@]}"} pnpm walk-build -- "$kind" "$run/build/$name" >"$run/out/build-$name.out" 2>&1 </dev/null)
    brc=$?
    stop_if_interrupted
    echo "  built $name: exit $brc (elapsed $(elapsed))"
    [ "$brc" -eq 0 ] || {
      tail -20 "$run/out/build-$name.out" | sed 's/^/    /'
      finish "red: the $name build exited $brc, so no pass ran; its text: $run/out/build-$name.out" 1
    }
  }
  # The bases under the pictures' names (a base's own name carries the platform and the project), made before the passes: the
  # fake's compare against them decides a second pass, and the count reads them again.
  local bw_name bw_base
  for walk in "${walks[@]}"; do
    mkdir -p "$run/bases/$walk"
    bw_name="$(walk_suffix "$walk")"
    for bw_base in "$tree/$(walk_field "$walk" 6)"/*.png; do
      [ -e "$bw_base" ] || continue
      cp "$bw_base" "$run/bases/$walk/$(basename "$bw_base" "$bw_name.png").png"
    done
  done
  # Each walk's second pass: decided now where a cause changed or the record has no line for the walk ("run"); any other walk is
  # "pending" until its fake's pictures (piece-1's full-1) are read against the bases. A file a walk: its verdict, a tab, its words.
  local d_line d_verdict d_text
  for walk in "${walks[@]}"; do
    d_line="$(printf '%s' "$checked" | awk -F'\t' -v w="$walk" '$1 == w' | head -1)"
    IFS=$'\t' read -r _ d_verdict d_text <<<"$d_line"
    case "$d_verdict" in
      skip) printf 'pending\t%s\n' "$d_text" >"$run/decide/$walk" ;;
      run) printf 'run\truns (%s)\n' "$d_text" >"$run/decide/$walk" ;;
      *) printf 'run\truns (the record could not be read)\n' >"$run/decide/$walk" ;;
    esac
  done
  echo "  building once into $run/build (elapsed $(elapsed))"
  if [ -n "$need_stack" ]; then build_one stack stack; w_built="stack"; fi
  if [ -n "$demo_build" ]; then build_one stack services "$demo_build"; w_built="${w_built:+$w_built, }services"; fi
  if [ -n "$need_fake" ]; then build_one fake fake; w_built="${w_built:+$w_built, }fake"; fi
  echo "  built once: ${w_built:-nothing} in $run/build (elapsed $(elapsed))"

  # One stack (or the fake) for one pass: the exit and the tests passed are read from results.txt.
  pass_of() { # <phase> <walk> <pattern> <how many> <of> <job number>
    local phase="$1" w="$2" pat="$3"
    ! stranger_lock || {
      echo "  the gate lock $gate_lock appeared; the lane stopped before $phase $w"
      return 3
    }
    ! browser_gone || {
      echo "  the browser is gone; the lane stopped before $phase $w"
      return 5
    }
    echo "-- stack $4/$5: $phase, $w${pat:+, $pat} (load $(load_now); elapsed $(elapsed))"
    mkdir -p "$run/$phase/$w"
    if [ "$phase" = fake ]; then
      (cd "$tree" && CREDO_BUILT="$run/build/fake" CREDO_SHOTS_DIR="$run/$phase/$w" pnpm fake -- bash "$self" --inside "$phase" "$w" "$pat" "$6" 2>&1 </dev/null)
    else
      local built="$run/build/stack" stamp=()
      if [ "$w" = services ]; then
        built="$run/build/services"
        stamp=(CREDO_BUILD="$demo_build")
      fi
      # BODY_ENCODING=off: a value left in the human's shell never reaches a walk, which stubs calls by their path. SIGN_UP_DAY=demo-today holds the sign-up stamps at the data set's day, as the operator walk's fake page does.
      (cd "$tree" && env BODY_ENCODING=off SIGN_UP_DAY=demo-today ${stamp[@]+"${stamp[@]}"} CREDO_BUILT="$built" CREDO_SHOTS_DIR="$run/$phase/$w" pnpm stack -- bash "$self" --inside "$phase" "$w" "$pat" "$6" 2>&1 </dev/null)
    fi
    echo "  exited $? after $(elapsed)"
  }
  # Every pass of a phase for a walk must have exited 0 with all its tests passed.
  read_passes() { # <phase> <walk> <expected tests>
    local phase="$1" w="$2" want="$3" got bad
    got="$(awk -v p="$phase" -v w="$w" '$1 == p && $2 == w { n += $5 } END { print n + 0 }' "$results")"
    bad="$(awk -v p="$phase" -v w="$w" '$1 == p && $2 == w && $4 != 0 { print "pass " $3 " exit " $4 }' "$results" | tr '\n' ';')"
    echo "  $phase $w: $got of $want tests passed${bad:+; $bad}"
    if [ "$got" != "$want" ] || [ -n "$bad" ]; then
      reds+=("$phase $w took $got of $want tests${bad:+ ($bad)}")
      red_walks+="$w "
    fi
  }
  want_tests() { # <walk> <project column>
    list_titles "$(walk_field "$1" "$2")" ${only_args[@]+"${only_args[@]}"} | sed '/^$/d' | wc -l | tr -d ' '
  }

  # The jobs, one line each in $run/jobs.list: number, phase, walk, which of how many for the walk's phase, the pass's weight
  # (tenths of a second, from the table), the test's pattern (a stack a test) or nothing. The order: every fake first, longest
  # first, then every stack pass longest first (full-1 before full-2 at a tie, then the walks' order). The fakes are the short
  # work and end first, which a later piece reads; the longest stack passes start early and the short ones fill the lanes' ends.
  make_jobs() {
    local order=0 w phase weight ntests idx pat
    : >"$run/jobs.raw"
    for w in "${walks[@]}"; do
      if [ "$(walk_field "$w" 3)" = - ]; then
        echo "  $w has no fake"
      else
        order=$((order + 1))
        printf '0\t%s\tfake\t%s\t%s\t1\t1\t%s\n' "$(($(walk_field "$w" 9) * 10))" "$order" "$w" "$only" >>"$run/jobs.raw"
      fi
    done
    for w in "${walks[@]}"; do
      [ -z "$look" ] || continue # a look has the fakes alone
      for phase in full-1 full-2; do
        if [ "$(walk_field "$w" 5)" = pass ]; then
          order=$((order + 1))
          printf '1\t%s\t%s\t%s\t%s\t1\t1\t%s\n' "$(($(walk_field "$w" 8) * 10))" "$phase" "$order" "$w" "$only" >>"$run/jobs.raw"
        else
          ntests="$(printf '%s' "$test_patterns" | awk -F'\t' -v w="$w" '$1 == w' | wc -l | tr -d ' ')"
          weight=$(($(walk_field "$w" 8) * 10 / ntests))
          idx=0
          while IFS= read -r pat; do
            idx=$((idx + 1))
            order=$((order + 1))
            printf '1\t%s\t%s\t%s\t%s\t%s\t%s\t%s\n' "$weight" "$phase" "$order" "$w" "$idx" "$ntests" "$pat" >>"$run/jobs.raw"
          done <<<"$(printf '%s' "$test_patterns" | awk -F'\t' -v w="$w" '$1 == w { print $2 }')"
        fi
      done
    done
    sort -t $'\t' -k1,1n -k2,2nr -k3,3 -k4,4n "$run/jobs.raw" | awk -F'\t' -v OFS='\t' '{ print NR, $3, $5, $6, $7, $2, $8 }' >"$run/jobs.list"
    rm -f "$run/jobs.raw"
  }
  make_jobs
  local job_total
  job_total="$(wc -l <"$run/jobs.list" | tr -d ' ')"

  # A walk's second pass: "run", "skip" or "pending" (the walk's pictures not yet read against the bases). A pending walk whose deciding
  # job (its fake; piece-1's full-1) has its done mark without a decision (the lane ended red) runs: nothing says it may be skipped.
  decision_of() { # <walk>
    local dw="$1" dv dphase dn ended=""
    dphase=full-1
    [ "$(walk_field "$dw" 3)" = - ] || dphase=fake
    dn="$(awk -F'\t' -v w="$dw" -v p="$dphase" '$3 == w && $2 == p { print $1 }' "$run/jobs.list" | head -1)"
    # the job's end is read before the decision, which a lane writes before the job's done mark: an end read here shows the decision
    if [ -z "$dn" ] || [ -e "$run/jobs/$dn.done" ]; then ended=yes; fi
    dv="$(cut -f1 "$run/decide/$dw" 2>/dev/null)"
    case "$dv" in run | skip) echo "$dv" && return ;; esac
    if [ -n "$ended" ]; then echo run; else echo pending; fi
  }
  skipped_walk() { [ "$(decision_of "$1")" = skip ]; } # <walk>
  # A lane claims the next job by making its folder: mkdir is atomic, so two lanes never take one. A second pass of a walk not yet
  # decided is claimed by no lane, and one decided "skip" by none at all; a lane with nothing to claim waits, once a second, while
  # a decision is pending, and ends when none is (every job's done mark ends a decision's wait, however the job ended).
  claim_job() { # sets job_line; returns 1 when no job is left
    local n waiting jphase_c jwalk_c
    while :; do
      waiting=""
      for ((n = 1; n <= job_total; n++)); do
        [ ! -e "$run/jobs/$n" ] || continue
        job_line="$(sed -n "${n}p" "$run/jobs.list")"
        IFS=$'\t' read -r _ jphase_c jwalk_c _ <<<"$job_line"
        if [ "$jphase_c" = full-2 ]; then
          case "$(decision_of "$jwalk_c")" in
            skip) continue ;;
            pending)
              waiting=yes
              continue
              ;;
          esac
        fi
        mkdir "$run/jobs/$n" 2>/dev/null || continue
        return 0
      done
      [ -n "$waiting" ] || return 1
      sleep 1
    done
  }
  # Decides a walk's second pass when its pictures are read against the bases, counts only: a picture moved or new sends it. The
  # fake's pictures stand for full-1's, since a green run needs the two equal (and fake to full-1 is red where they are not);
  # piece-1 has no fake, so its own full-1 stands. A base retired alone sends nothing, since no picture enters a base.
  decide_on() { # <walk> <fake|full-1>
    local dw="$1" from="$2" since out rc counts text label what="the fake" nmoved nnew
    [ "$(cut -f1 "$run/decide/$dw" 2>/dev/null)" = pending ] || return 0
    since="$(cut -f2 "$run/decide/$dw")"
    label="fake to the bases: $dw"
    [ "$from" = fake ] || {
      what="its full-1"
      label="full-1 as read for its second pass: $dw"
    }
    bounded "$run/decide/$dw.cmp" tool compare "$label" "$run/$from/$dw" "$run/bases/$dw" --bases --moved all --allow-retired
    rc=$?
    out="$(sed -n 1p "$run/decide/$dw.cmp")"
    counts="$(printf '%s\n' "$out" | sed -n 's/.*pictures, \([0-9][0-9]*\) moved, \([0-9][0-9]*\) new, [0-9][0-9]* without a counterpart, \([0-9][0-9]*\) unreadable.*/\1 \2 \3/p')"
    compare_stamp "$label"
    echo "$out"
    if [ "$rc" -ne 0 ] || [ -z "$counts" ]; then
      text="runs (the pictures could not be read against the bases, read on $what)"
      printf 'run\t%s\n' "$text" >"$run/decide/$dw.new"
    elif [ "$counts" = "0 0 0" ]; then
      text="not needed (nothing moved; $since)"
      printf 'skip\t%s\n' "$text" >"$run/decide/$dw.new"
    else
      read -r nmoved nnew _ <<<"$counts"
      text="runs ($nmoved moved, $nnew new against the bases, read on $what)"
      printf 'run\t%s\n' "$text" >"$run/decide/$dw.new"
    fi
    mv "$run/decide/$dw.new" "$run/decide/$dw"
    echo "  second pass, $dw: $text"
  }

  # A walk's two comparisons (fake to full-1, full-1 to full-2), each text and exit kept in $run/count/<walk>.<which>.out and
  # .rc, its raw lines in <walk>.raw, and the walk marked done last. A lane starts it, in the background, when every pass of the
  # walk has its line in results.txt, so its lines appear while other passes still run (printed at once, in one piece). The join
  # reads the files in the walks' order, and runs it there for a walk some pass of which never ran.
  count_walk() { # <walk>
    local cw="$1" cdir="$run/count" which from_a from_b label cstamp
    mkdir -p "$cdir"
    : >"$cdir/$cw.raw"
    for which in fake full2; do
      if [ "$which" = fake ]; then
        [ "$(walk_field "$cw" 3)" != - ] || continue
        from_a=fake from_b=full-1 label="fake to full-1: $cw"
      else
        ! skipped_walk "$cw" || continue
        from_a=full-1 from_b=full-2 label="full-1 to full-2: $cw"
      fi
      cstamp="$(compare_stamp "$label")"
      bounded "$cdir/$cw.$which.out" tool compare "$label" "$run/$from_a/$cw" "$run/$from_b/$cw" --raw "$cdir/$cw.raw"
      echo $? >"$cdir/$cw.$which.rc"
      printf '%s\n%s\n' "$cstamp" "$(cat "$cdir/$cw.$which.out")"
    done
    : >"$cdir/$cw.done"
  }
  # Called by the lane that ended a pass of the walk: when every pass the walk has in the job list has its line in results.txt
  # (whichever lane ran it), one lane (the one whose mkdir wins) starts the walk's comparisons in the background.
  count_when_complete() { # <walk>
    local cw="$1" want have
    want="$(awk -F'\t' -v w="$cw" -v skip="$(decision_of "$cw")" '$3 == w && !(skip == "skip" && $2 == "full-2")' "$run/jobs.list" | wc -l | tr -d ' ')"
    have="$(awk -v w="$cw" '$2 == w' "$results" | wc -l | tr -d ' ')"
    [ "$have" -ge "$want" ] || return 0
    mkdir -p "$run/count"
    mkdir "$run/count/$cw.start" 2>/dev/null || return 0
    count_walk "$cw" &
  }

  # One lane: the jobs in order, each on a stack of its own, until none is left. It runs in a subshell, so what it reads back
  # (results.txt) is read after the join. A job's done mark is made when its pass returns, whatever its result. A lane that is
  # refused (the gate lock, the browser gone) ends; the others go on, and the walk of the job it held reads red for the tests
  # it lacks. The lane ends when the comparisons it started have.
  lane_run() {
    local lrc=0 job_line jn jphase jwalk jidx jof _ jpat
    set +m # the comparisons stay in this lane's process group, so the run's stop reaches them
    while claim_job; do
      IFS=$'\t' read -r jn jphase jwalk jidx jof _ jpat <<<"$job_line"
      pass_of "$jphase" "$jwalk" "$jpat" "$jidx" "$jof" "$jn"
      lrc=$?
      # the walk's second pass is decided before the job's done mark: the fake's pictures, or piece-1's full-1, against the bases
      if [ "$lrc" -eq 0 ] && [ -z "$look" ]; then
        if [ "$jphase" = fake ]; then
          decide_on "$jwalk" fake
        elif [ "$jphase" = full-1 ] && [ "$(walk_field "$jwalk" 3)" = - ]; then
          decide_on "$jwalk" full-1
        fi
      fi
      : >"$run/jobs/$jn.done"
      [ "$lrc" -eq 0 ] || break
      [ -n "$look" ] || count_when_complete "$jwalk"
    done
    wait
    return $lrc
  }

  # The lanes: --lanes of them (4 by default, 1 for --serial), no more than there are jobs.
  local lane_total=$lanes lane_pgids=() li
  [ "$lane_total" -le "$job_total" ] || lane_total=$job_total
  echo "== 3/6 the passes: $lane_total lane(s) at once (elapsed $(elapsed))"
  if [ -n "$look" ]; then
    echo "  $job_total fake passes in order, longest first (a look: the fakes alone, no stack); a free lane takes the next"
  else
    echo "  $job_total passes in order: the fakes longest first, then the stack passes longest first; a free lane takes the next"
  fi
  for walk in "${walks[@]}"; do
    [ -z "$look" ] || break
    case "$(cut -f1 "$run/decide/$walk")" in
      run) echo "  second pass, $walk: $(cut -f2 "$run/decide/$walk")" ;;
      *) echo "  second pass, $walk: decided when its pictures are read against the bases" ;;
    esac
  done
  # Job control gives each lane a process group of its own, so a signal from the terminal reaches this
  # script alone and this script stops the lanes (TERM to every group), whatever stopped the run.
  set -m
  for ((li = 1; li <= lane_total; li++)); do
    echo "  lane $li"
    {
      lane_run
      echo $? >"$run/lane-$li.rc"
    } 2>&1 | {
      # the prefixer ignores TERM: it ends at the end of the lane's output, so a stopped lane's last lines land
      trap '' TERM
      exec awk -v p="$([ "$lane_total" -gt 1 ] && echo "[lane $li] ")" '{ print p $0; fflush() }'
    } &
    jobs -p >"$run/lanes.txt"
    lane_pgids+=("$(tail -1 "$run/lanes.txt")")
  done
  stop_lanes() { # <signal>
    local g
    for g in "${lane_pgids[@]}"; do kill -s "$1" -- "-$g" 2>/dev/null; done
  }
  # Wait for every lane, its whole process group (a stack that holds the first TERM too; kill -0 on a group
  # answers 1 once all of it is gone and reaped). A signal to this script, or the gate lock appearing, stops
  # them all; one that will not stop in 10 seconds is killed. A lane's red pass stops nobody: the others finish.
  local alive g stopping="" lock_hit="" waited=0
  while :; do
    alive=""
    for g in "${lane_pgids[@]}"; do kill -0 -- "-$g" 2>/dev/null && alive=yes; done
    [ -n "$alive" ] || break
    if [ -z "$stopping" ]; then
      if [ -n "$interrupted" ]; then
        stopping=yes
      elif stranger_lock; then
        stopping=yes
        lock_hit=yes
      fi
      [ -z "$stopping" ] || stop_lanes TERM
    else
      waited=$((waited + 1))
      [ "$waited" -lt 10 ] || stop_lanes KILL
    fi
    sleep 1
  done
  wait 2>/dev/null
  set +m
  stop_if_interrupted
  [ -z "$lock_hit" ] || finish "red: the gate lock $gate_lock appeared; every lane was stopped; what ran is in $run" 1
  local lrc browser_lost=""
  for ((li = 1; li <= lane_total; li++)); do
    lrc="$(cat "$run/lane-$li.rc" 2>/dev/null || echo unread)"
    case "$lrc" in
      0) ;;
      3) finish "red: the gate lock $gate_lock appeared; lane $li stopped" 1 ;;
      *)
        [ "$lrc" != 5 ] || browser_lost=yes
        # the walk of the job this lane held, and of those no lane took, reads red below for the tests it lacks
        reds+=("lane $li ended with $lrc")
        ;;
    esac
  done
  # A browser taken during the run (a lane stopped on it, or one gone since the last pass) is said
  # once, before any count, so the reds below read as what they are and not as moved pixels.
  if [ -n "$browser_lost" ] || browser_gone; then
    [ -n "$browser_what" ] || browser_gone || browser_what="the browser read at the start"
    echo "  the browser was removed during the run: $browser_what (Chromium r$chromium_rev) is gone, so a pass without its pictures is this and not moved pixels; something deleted it, most often another project's Playwright install. Restore it: $install_hint"
    reds=("the browser was removed during the run: $browser_what" ${reds[@]+"${reds[@]}"})
  fi
  if [ -n "$look" ]; then
    # THE LOOK: each fake's pictures against the bases, counts and names only. It decides nothing and writes nothing but the
    # copies in $run/look; it ends with "== look:" and "== done", never "== verdict:", and its exit is the fake passes' alone.
    echo "== 4/6 each fake against the bases (elapsed $(elapsed))"
    local lw lname lstem ltarget lcounts lout lrc2 lleft="" lmoved="" lnew="" lnamed="" lwalks=0 lwalk_hit lscreen
    local lmoved_names lnew_names lmoved_n lnew_n lnamed_n llist lcap=12
    mkdir -p "$run/look"
    bases_here || echo "  the bases are $BASES_OS's and this machine is $this_os: not compared here, the look is its tests alone"
    look_join() { awk -v max="$lcap" 'NF { n++; if (n <= max) printf "%s%s", (n > 1 ? ", " : ""), $0 } END { if (n > max) printf ", …"; print "" }'; }
    for lw in "${walks[@]}"; do
      if [ "$(walk_field "$lw" 3)" = - ]; then
        lleft="${lleft:+$lleft, }$lw"
        continue
      fi
      read_passes fake "$lw" "$(want_tests "$lw" 3)"
      bases_here || continue
      compare_stamp "fake to the bases: $lw"
      bounded "$run/decide/$lw.look" tool compare "fake to the bases: $lw" "$run/fake/$lw" "$run/bases/$lw" --bases --moved all --allow-retired
      lrc2=$?
      lout="$(cat "$run/decide/$lw.look")"
      echo "$lout"
      lcounts="$(printf '%s\n' "$lout" | sed -n '1s/.*pictures, \([0-9][0-9]*\) moved, \([0-9][0-9]*\) new, [0-9][0-9]* without a counterpart, \([0-9][0-9]*\) unreadable.*/\1 \2 \3/p')"
      if [ "$lrc2" -ne 0 ] || [ -z "$lcounts" ]; then
        reds+=("look: the fake of $lw could not be read against the bases")
        continue
      fi
      lmoved_names="$(printf '%s\n' "$lout" | sed -n 's/^  moved \([^ :]*\.png\):.*/\1/p')"
      lnew_names="$(printf '%s\n' "$lout" | sed -n 's/^  new \(.*\.png\)$/\1/p')"
      lwalk_hit=""
      while IFS= read -r lname; do
        [ -n "$lname" ] || continue
        lwalk_hit=yes
        lstem="${lname%.png}"
        ltarget="$lstem"
        [ ! -e "$run/look/$ltarget.fake.png" ] || ltarget="$lw--$lstem"
        cp "$run/fake/$lw/$lname" "$run/look/$ltarget.fake.png"
        cp "$run/bases/$lw/$lname" "$run/look/$ltarget.base.png"
        lscreen="$(printf '%s' "$lname" | sed -E 's/-(en|vi)-[0-9]+\.png$//')"
        lmoved="$lmoved$lscreen"$'\n'
        case "${moved:-all}" in
          all) ;;
          *) case ",$moved," in *",$lscreen,"*) ;; *) lnamed="$lnamed$lscreen"$'\n' ;; esac ;;
        esac
      done <<<"$lmoved_names"
      while IFS= read -r lname; do
        [ -n "$lname" ] || continue
        lwalk_hit=yes
        lstem="${lname%.png}"
        ltarget="$lstem"
        [ ! -e "$run/look/$ltarget.fake.png" ] || ltarget="$lw--$lstem"
        cp "$run/fake/$lw/$lname" "$run/look/$ltarget.fake.png"
        lnew="$lnew$(printf '%s' "$lname" | sed -E 's/-(en|vi)-[0-9]+\.png$//')"$'\n'
      done <<<"$lnew_names"
      [ -z "$lwalk_hit" ] || lwalks=$((lwalks + 1))
    done
    stop_if_interrupted
    lmoved="$(printf '%s\n' "$lmoved" | sed '/^$/d' | sort -u)"
    lnew="$(printf '%s\n' "$lnew" | sed '/^$/d' | sort -u)"
    lnamed="$(printf '%s\n' "$lnamed" | sed '/^$/d' | sort -u)"
    lmoved_n="$(printf '%s\n' "$lmoved" | sed '/^$/d' | wc -l | tr -d ' ')"
    lnew_n="$(printf '%s\n' "$lnew" | sed '/^$/d' | wc -l | tr -d ' ')"
    lnamed_n="$(printf '%s\n' "$lnamed" | sed '/^$/d' | wc -l | tr -d ' ')"
    echo "== 5/6 the look (elapsed $(elapsed))"
    echo "  the pictures are in $run/look: each moved or new screen as <screen>-<language>-<width>.fake.png, beside its .base.png where it has a base"
    [ -z "$lleft" ] || echo "  left out of the look (no fake): $lleft"
    [ "$lnamed_n" -eq 0 ] || echo "  moved, not named in --moved ($lnamed_n): $(printf '%s\n' "$lnamed" | look_join)"
    [ "$lnew_n" -eq 0 ] || echo "  new, with no base: $(printf '%s\n' "$lnew" | look_join)"
    llist=""
    [ "$lmoved_n" -eq 0 ] || llist=" ($(printf '%s\n' "$lmoved" | look_join))"
    if [ -n "$only" ]; then
      # a part of the walk on the fake alone: the same look, ended as a part (--only), with the tests' own count
      local lonly_got lonly_want
      lonly_got="$(awk -v w="${walks[0]}" '$1 == "fake" && $2 == w { n += $5 } END { print n + 0 }' "$results")"
      lonly_want="$(want_tests "${walks[0]}" 3)"
      if [ ${#reds[@]} -eq 0 ]; then
        echo "== only: $lonly_got of $lonly_want tests green, $lmoved_n screens moved$llist, $lnew_n new; a part of ${walks[0]}, on the fake alone, not the verdict"
        echo "== done at $(date '+%H:%M:%S') (elapsed $(elapsed))"
        exit 0
      fi
      echo "== only: red: $(printf '%s; ' "${reds[@]}")$lonly_got of $lonly_want tests green, $lmoved_n screens moved$llist, $lnew_n new; a part of ${walks[0]}, on the fake alone, not the verdict"
      echo "== done at $(date '+%H:%M:%S') (elapsed $(elapsed))"
      exit 1
    fi
    if [ ${#reds[@]} -eq 0 ]; then
      echo "== look: $lmoved_n screens moved$llist, $lnew_n new, in $lwalks walks; on the fake alone, not the verdict"
      echo "== done at $(date '+%H:%M:%S') (elapsed $(elapsed))"
      exit 0
    fi
    echo "== look: red: $(printf '%s; ' "${reds[@]}")the look above is partial; $lmoved_n screens moved$llist, $lnew_n new, in $lwalks walks; on the fake alone, not the verdict"
    echo "== done at $(date '+%H:%M:%S') (elapsed $(elapsed))"
    exit 1
  fi
  for walk in "${walks[@]}"; do
    [ "$(walk_field "$walk" 3)" = - ] || read_passes fake "$walk" "$(want_tests "$walk" 3)"
    read_passes full-1 "$walk" "$(want_tests "$walk" 4)"
    if skipped_walk "$walk"; then
      echo "  full-2 $walk: second pass not run ($(cut -f2 "$run/decide/$walk"))"
    else
      read_passes full-2 "$walk" "$(want_tests "$walk" 4)"
    fi
  done

  echo "== 4/6 the raw count: every pixel that moved (elapsed $(elapsed))"
  echo "  the two comparisons of a walk started when its last pass ended (their lines are above, in the lanes' output); the bases next"
  local w out rc suffix view opts cdir="$run/count" which guard only_moved="" only_new="" only_walk="${walks[0]}"
  for w in "${walks[@]}"; do
    # a walk some pass of which never ran (a lane ended red or was stopped) is counted here, as before
    [ -e "$cdir/$w.done" ] || count_walk "$w"
    for which in fake full2; do
      [ -e "$cdir/$w.$which.rc" ] || continue
      out="$(cat "$cdir/$w.$which.out")"
      rc="$(cat "$cdir/$w.$which.rc")"
      verdicts+=("$(printf '%s\n' "$out" | sed -n 1p | sed 's/^compare //'): $(printf '%s\n' "$out" | tail -1)")
      [ "$rc" -eq 0 ] || {
        if [ "$which" = fake ]; then reds+=("fake to full-1: $w"); else reds+=("full-1 to full-2: $w"); fi
        red_walks+="$w "
      }
    done
    cat "$cdir/$w.raw" >>"$run/raw.txt"
    if ! bases_here; then
      echo "  full-1 to the bases: $w: not compared on this machine (the bases are $BASES_OS's, this is $this_os)"
      only_moved="" only_new=""
      continue
    fi
    view="$run/bases/$w"
    opts=(--bases --raw "$run/raw.txt")
    [ -z "$moved" ] || opts+=(--moved "$moved")
    [ -z "$write" ] || opts+=(--allow-retired)
    # a part of a walk reads what moved against the bases but never decides on it: every moved picture is named, and the bases of
    # the tests it did not run are retired, not red
    [ -z "$only" ] || opts=(--bases --raw "$run/raw.txt" --moved all --allow-retired)
    compare_stamp "full-1 to the bases: $w"
    out="$(tool compare "full-1 to the bases: $w" "$run/full-1/$w" "$view" "${opts[@]}")"
    rc=$?
    echo "$out"
    only_moved="$(printf '%s\n' "$out" | sed -n 's/^  moved \([^ :]*\.png\):.*/\1/p' | sed -E 's/-(en|vi)-[0-9]+\.png$//' | sort -u)"
    only_new="$(printf '%s\n' "$out" | sed -n 's/^  new \(.*\.png\)$/\1/p' | sed -E 's/-(en|vi)-[0-9]+\.png$//' | sort -u)"
    verdicts+=("$(printf '%s\n' "$out" | sed -n 1p | sed 's/^compare //'): $(printf '%s\n' "$out" | tail -1)")
    [ $rc -eq 0 ] || {
      reds+=("full-1 to the bases: $w")
      red_walks+="$w "
    }
    # The guard: a walk whose second pass did not run must have full-1 equal to its bases, whatever --moved says, so no base
    # enters (or moves) without the two stacks agreeing.
    if skipped_walk "$w"; then
      guard="$(printf '%s\n' "$out" | sed -n '1s/.*pictures, \([0-9][0-9]*\) moved, \([0-9][0-9]*\) new,.*/\1 \2/p')"
      [ "$guard" = "0 0" ] || {
        echo "  red $w: its second pass did not run, but its full-1 moved or added pictures against the bases (${guard:-count unread}); no base is written for it"
        reds+=("its second pass did not run: $w")
        red_walks+="$w "
      }
    fi
  done
  stop_if_interrupted

  # The record: a line for each walk whose second pass ran and whose full-1 to full-2 read 0 (and that is red nowhere else), with the
  # causes it read at step 1; a skipped walk or a red one writes none.
  local record_lines="" record_done
  for w in "${walks[@]}"; do
    skipped_walk "$w" && continue
    case "$red_walks" in *" $w "*) continue ;; esac
    [ "$(cat "$cdir/$w.full2.rc" 2>/dev/null)" = 0 ] || continue
    record_lines="$record_lines$(printf '%s' "$causes_lines" | awk -F'\t' -v w="$w" '$1 == w')"$'\n'
  done
  if [ -n "$only" ]; then
    echo "  steady record: none for a part of a walk"
  elif [ -n "${record_lines//$'\n'/}" ]; then
    record_done="$(printf '%s' "$record_lines" | tool steady write "$steady_file" "$(date '+%m-%d %H:%M')" "$run" 2>&1)"
    echo "  steady record: $record_done"
  else
    echo "  steady record: no walk to write"
  fi

  echo "== 5/6 the bases (elapsed $(elapsed))"
  if [ -z "$write" ]; then
    echo "  not asked (--write)"
  else
    # Each walk's bases are written on its own reads: a walk red in its own passes or comparisons, or in a
    # lane that ended red, keeps its bases as they were. The run's exit stays red whatever was written.
    local picture written
    for w in "${walks[@]}"; do
      case "$red_walks" in
        *" $w "*)
          echo "  $w: not written: the read is red"
          continue
          ;;
      esac
      suffix="$(walk_suffix "$w")"
      rm -f "$tree/$(walk_field "$w" 6)"/*.png
      mkdir -p "$tree/$(walk_field "$w" 6)"
      written=0
      for picture in "$run/full-1/$w"/*.png; do
        cp "$picture" "$tree/$(walk_field "$w" 6)/$(basename "$picture" .png)$suffix.png"
        written=$((written + 1))
      done
      echo "  $w: $written bases written"
    done
    echo "  the machine reads git's diff and commits them (none, if the run ends red)"
  fi

  if [ -n "$only" ]; then
    # a part of a walk is not the walk: the last lines are "== only:" and "== done", never "== verdict:"
    echo "== 6/6 the part read (elapsed $(elapsed))"
    printf '  %s\n' "${verdicts[@]}"
    local o_got o_want o_n o_list o_new_n
    o_got="$(awk -v w="$only_walk" '$1 == "full-1" && $2 == w { n += $5 } END { print n + 0 }' "$results")"
    o_want="$(want_tests "$only_walk" 4)"
    o_n="$(printf '%s\n' "$only_moved" | sed '/^$/d' | wc -l | tr -d ' ')"
    o_new_n="$(printf '%s\n' "$only_new" | sed '/^$/d' | wc -l | tr -d ' ')"
    o_list=""
    [ "$o_n" -eq 0 ] || o_list=" ($(printf '%s\n' "$only_moved" | awk -v max=12 'NF { n++; if (n <= max) printf "%s%s", (n > 1 ? ", " : ""), $0 } END { if (n > max) printf ", …"; print "" }'))"
    if [ ${#reds[@]} -eq 0 ]; then
      echo "== only: $o_got of $o_want tests green, $o_n screens moved$o_list, $o_new_n new; a part of $only_walk, not the verdict"
      echo "== done at $(date '+%H:%M:%S') (elapsed $(elapsed))"
      exit 0
    fi
    echo "== only: red: $(printf '%s; ' "${reds[@]}")$o_got of $o_want tests green, $o_n screens moved$o_list, $o_new_n new; a part of $only_walk, not the verdict; bring $log back"
    echo "== done at $(date '+%H:%M:%S') (elapsed $(elapsed))"
    exit 1
  fi
  echo "== 6/6 the verdict (elapsed $(elapsed))"
  printf '  %s\n' "${verdicts[@]}"
  # the walks whose second pass did not run, apart from the comparisons above
  local skipped_n=0
  for w in "${walks[@]}"; do
    skipped_walk "$w" || continue
    [ "$skipped_n" -gt 0 ] || echo "  second pass not run, apart from the comparisons above:"
    skipped_n=$((skipped_n + 1))
    echo "    $w: $(cut -f2 "$run/decide/$w")"
  done
  local skipped_note=""
  [ "$skipped_n" -eq 0 ] || skipped_note="; $skipped_n second pass(es) not needed"
  if [ ${#reds[@]} -eq 0 ]; then
    finish "green: ${#verdicts[@]} comparisons, every raw count as asked; results in $run$skipped_note" 0
  fi
  finish "red: $(printf '%s; ' "${reds[@]}")with the raw counts above; bring $log back" 1
}

main "$@" 2>&1 | tee -ai "$log"
exit "${PIPESTATUS[0]}"
