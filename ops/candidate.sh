#!/usr/bin/env bash
# usage: bash <runner's copy>/ops/candidate.sh   (no argument: every value comes from ops/check-queue.sh's runner, by environment)
# ops/candidate.sh: the check queue's two items that reach GitHub, told apart by CAND_ITEM. `candidate` pushes one named commit
# to GitHub's branch `candidate`, starts `ci` on it (the push itself starts `walk`), waits for both and saves their results.
# `screens-review` pushes it to the branch `screens/review`, waits for the workflow `screens` the push starts and saves its log
# ("THE REVIEW SCREENS" below). It is run ONLY by the runner, from its frozen, checksummed copy
# (<credo root>/.check-queue/runner-<commit>/ops/), never from a worktree: it refuses from anywhere else.
# THE LIMITS ON THE PUSH (the plan candidate-branch, "The limits on the push"):
#   One command, written once, in push_branch below:
#     git push --force --no-verify --no-follow-tags --no-recurse-submodules <address> <40 hex>:<ref>
#   The ref is one of two literals, refs/heads/candidate or refs/heads/screens/review, chosen by the menu's item (values below);
#   no other ref can be named. The only value that comes from a request is the commit, which git itself has resolved to 40 hex
#   characters. It runs in an empty git folder made for it, with no global or system git configuration, so no setting of the
#   shared repository (writable from the sandbox) can change the address or the ssh command; both are the ones the runner read
#   at its start. The one other write to GitHub is `gh workflow run ci.yml --ref candidate`, all literal, for `candidate` alone.
#   The commit's rules and the key search read the shared repository's objects from that same empty folder, with no commit-graph,
#   and the search starts from GitHub's own main (read by gh), never from the local branch, which the sandbox can move.
#   Read just before the push: the commit is the tip of the worktree, or one empty commit on that tip (the same tree, that tip
#   its only parent); the tree is clean; `main` is in it; its .github is the one of the commit the runner was started at; and
#   the lines and messages added since GitHub's `main` hold no key shape (a line holding EXAMPLE is left out).
#   For `screens-review` the commit is the tip alone: no empty commit beside it.
# A RUN READ AFTER A PUSH, either item, is one listed since it, never an older run of the same commit (the branch moved back
# to it): each workflow's newest is read just before the push (push_new) and never answered after; unread, nothing is pushed.
# THE REVIEW SCREENS: a `screens/review` already at the commit is not pushed, its newest run is read. Green: the run ended success for this commit, `build`
# success and `publish` success, or skipped with the workflow's own "not set up" line in its log. `replaced`: the run was
# cancelled and `screens/review` is another commit now. The results are `run` (its address), `published` (yes, or no: why) and
# what the workflow said of itself in the saved log, a line read only from its job and only where it starts with its word:
# `browser` (the build job's `check:` line), `server` (the build job's `server:`) and `asked` (the job `asked`'s `asked:`), each
# empty (the runner's `not read`) where the line is not there (an older commit's workflow has none; the colour stays). A `refused:` line of `build`
# or `asked` is always a red and goes first in `why`; `published` stays yes where the publish job succeeded.
# A commit GitHub's `candidate` already is: nothing is pushed, the runs that are there are read.
# A BRANCH'S TIP UNREAD reads as not at the commit, so the push is made. Where git then answers that everything was up to
# date, it moved nothing and starts no run, so the runs that are there are read, either item. Read so, and not refused: git's
# answer is certain, while a failed read of gh's cannot be told from a branch that is not there yet without reading its words.
# A SECOND TRY is said: each run is read with its `attempt`, and a verdict's line of a run above 1 ends in `, try <n>`.
# THE MOVED SCREENS: after a green whole walk, the walk's join.log (each walk's comparison of full-1 to the bases) and the bases'
# removed.txt are read into <CAND_OUT>/moved.txt, a line a screen (walk, screen, pictures, the largest count of pixels or
# `size`, moved, new or removed, a tab between), and the result `moved`, one line: how many screens and pictures, and each
# screen's name, or `none`; `not read` where the walk is not green or whole, or the file lacks those comparisons. It changes no
# colour and no `lands`.
# `Walk-only:` lines in the commit's message make it a part: the walk alone, `ci` not started, never a verdict to land.
# THE PICTURES: after the verdict is written, a green whole walk's changed and new base pictures (the artifact walk-pictures)
# are downloaded into <CAND_OUT>/walk-bases beside the sums: 15 minutes at most, a line every CAND_TICK seconds, never judged
# (the verdict's exit stands whatever comes of it), and never past 65 minutes of the whole run, inside the runner's limit.
# Each is then added to the Mac's copy, <CAND_ROOT>/pictures, one file a picture named by its sum (what the looks read a
# "before" from; git holds the list alone, walk/pictures.sha256): never judged either.
# THE ENVIRONMENT (the runner's): CAND_ITEM CAND_ROOT CAND_WORKTREE CAND_COMMIT CAND_ADDRESS CAND_SSH CAND_GITHUB_TREE CAND_OUT (where
# the results are saved) CAND_RESULT (a key=value file the runner reads). For the tests only: CAND_TICK (30), CAND_TRIES (6),
# CAND_LIMIT_S (2700; screens-review 1500).
# WHAT IT CHANGES: on GitHub, the item's one branch and the runs it starts; nothing else. Locally, CAND_OUT, CAND_RESULT
# and new files in <CAND_ROOT>/pictures.
# EXIT: 0 the item's runs ended green and were read (a part: the walk); 1 a run is red, cancelled, replaced, missing or unread; 2 refused
# before the push (a `== refused:` line).
# shellcheck disable=SC2153 # the CAND_ values come by the environment, from the runner
set -uo pipefail
LC_ALL=C
export LC_ALL GIT_OPTIONAL_LOCKS=0 GIT_NO_REPLACE_OBJECTS=1 GIT_GRAFT_FILE=/dev/null GH_HOST=github.com
# every git call of this script, the push too: no commit-graph file of the shared repository (it can name other parents and trees)
# (the second setting: git's hint about the graft file named above, which is /dev/null)
export GIT_CONFIG_COUNT=2 GIT_CONFIG_KEY_0=core.commitGraph GIT_CONFIG_VALUE_0=false GIT_CONFIG_KEY_1=advice.graftFileDeprecated GIT_CONFIG_VALUE_1=false
unset GH_REPO

# shellcheck source=lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

# Perl's expression (has_key below). A Bearer token holds a digit or runs 20 characters, so "Bearer authentication" is prose.
SHAPES='(?:AKIA|ASIA|AGPA|AIDA|AROA)[A-Z0-9]{16}|[Bb]earer +(?=[A-Za-z0-9._~+/=-]{8})(?:(?=[A-Za-z._~+/=-]*[0-9])|(?=[A-Za-z0-9._~+/=-]{20}))|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|BEGIN [A-Z ]*PRIVATE KEY|hooks\.slack\.com/(?:services|workflows|triggers)/[A-Za-z0-9/_+-]{8,}'
TICK=${CAND_TICK:-30}
FIND_TRIES=${CAND_TRIES:-6}
LIMIT=${CAND_LIMIT_S:-2700}
PICTURES_LIMIT_S=900
PICTURES_END_S=3900
WALK_GREEN=no
TMPD=''
# the item's ref and its branch, set by values() from the two literals there
REF='' BRANCH=''

# mask any 12-digit number (an account id); twice, so two close together are both caught
mask12() { sed -E -e 's/(^|[^0-9])[0-9]{12}([^0-9]|$)/\1************\2/g' -e 's/(^|[^0-9])[0-9]{12}([^0-9]|$)/\1************\2/g'; }
say() { printf '%s\n' "$*" | mask12; }
# result <key> <value>: one line of the file the runner reads
result() { printf '%s=%s\n' "$1" "$2" >>"$CAND_RESULT"; }
refuse() {
  say "== refused: $*"
  exit 2
}
unread() {
  result why "$*"
  say "== verdict: red: $*"
  exit 1
}

# bounded <seconds> <command> [args]: the command's exit, or 128+signal when the time ran out (TERM, then a kill 15 seconds
# later; not INT, which the lane's children ignore); macOS has no timeout command, so perl.
bounded() {
  perl -e '
    $| = 1;
    my $secs = shift @ARGV;
    my $pid = fork();
    die "== bound: cannot fork: $!\n" unless defined $pid;
    if ($pid == 0) { exec { $ARGV[0] } @ARGV; die "== bound: cannot run $ARGV[0]: $!\n"; }
    $SIG{ALRM} = sub {
      print STDERR "== bound: $ARGV[0] still running after $secs s: ending it\n";
      kill "TERM", $pid;
      $SIG{ALRM} = sub { kill "KILL", $pid; };
      alarm 15;
    };
    alarm $secs;
    waitpid($pid, 0);
    my $st = $?;
    alarm 0;
    exit($st & 127 ? 128 + ($st & 127) : $st >> 8);
  ' "$@"
}

# has_key [<file>]: prints the lines that hold a key shape; exit 0 when there is one, 1 when none, 2 when it could not be read
has_key() {
  SHAPES=$SHAPES perl -e '
    my $re = qr/$ENV{SHAPES}/;
    my $found = 1;
    my $in = *STDIN;
    if (@ARGV) { open($in, "<", $ARGV[0]) or exit 2; }
    binmode $in;
    while (my $line = <$in>) { if ($line =~ $re) { print $line; $found = 0; } }
    exit $found;
  ' "$@"
}

# every read of the shared repository's worktree: no hooks, no fsmonitor, no signature program, no external diff
g() { git -c core.hooksPath=/dev/null -c core.fsmonitor=false -c log.showSignature=false -c diff.noprefix=false -c diff.mnemonicPrefix=false -C "$CAND_WORKTREE" "$@"; }

# The empty git folder: only its own configuration is read, the objects come from the shared repository's. The commit's rules,
# the key search and the push all run in it, with no global or system configuration.
GITDIR='' OBJECTS=''
quiet_env() { GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_SYSTEM=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_ALTERNATE_OBJECT_DIRECTORIES="$OBJECTS" "$@"; }
iso() { quiet_env git --git-dir="$GITDIR" -c core.commitGraph=false "$@"; }
make_gitdir() {
  OBJECTS=$(g rev-parse --path-format=absolute --git-common-dir)/objects
  GITDIR=$TMPD/push.git
  quiet_env git init -q --bare --template= "$GITDIR" || refuse "the push's own git folder could not be made"
}

is_full_id() {
  case $1 in *[!0-9a-f]*) return 1 ;; esac
  [ "${#1}" = 40 ]
}

# ---------------------------------------------------------------- the refusals before the push
own_copy() {
  case $OPS_DIR in
    "$CAND_ROOT"/.check-queue/runner-*/ops) ;;
    *) refuse "candidate.sh runs only from the runner's frozen copy, not from $OPS_DIR" ;;
  esac
}

values() {
  local v
  for v in CAND_ITEM CAND_ROOT CAND_WORKTREE CAND_COMMIT CAND_ADDRESS CAND_SSH CAND_GITHUB_TREE CAND_OUT CAND_RESULT; do
    [ -n "${!v:-}" ] || refuse "$v is not set: the check queue's runner starts this, no one else"
  done
  [[ $CAND_ADDRESS =~ ^git@github\.com:[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+\.git$ ]] || refuse "the address is not git@github.com:<owner>/<repository>.git"
  case $CAND_COMMIT in '' | *[!0-9a-f]*) refuse "the commit is not hex characters" ;; esac
  SLUG=${CAND_ADDRESS#git@github.com:}
  SLUG=${SLUG%.git}
  # the whole list of refs these scripts can push (ops/check-queue-test.sh reads it from their text)
  case $CAND_ITEM in
    candidate) REF=refs/heads/candidate ;;
    screens-review) REF=refs/heads/screens/review LIMIT=${CAND_LIMIT_S:-1500} ;;
    *) refuse "the item is not candidate or screens-review" ;;
  esac
  BRANCH=${REF#refs/heads/}
}

# commit_rules: sets SHA (40 hex) or refuses
commit_rules() {
  local tip parents dirty main
  SHA=$(g rev-parse --verify --quiet "$CAND_COMMIT^{commit}") || refuse "the commit $CAND_COMMIT is not in the repository"
  is_full_id "$SHA" || refuse "git did not resolve $CAND_COMMIT to 40 hex characters"
  case $SHA in "$CAND_COMMIT"*) ;; *) refuse "$CAND_COMMIT names no commit of its own (a branch or tag of that name?)" ;; esac
  tip=$(g rev-parse --verify --quiet 'HEAD^{commit}') || refuse "the tip of $CAND_WORKTREE could not be read"
  dirty=$(g status --porcelain 2>/dev/null | cut -c4- | head -n 5 | tr '\n' ' ') || refuse "the tree of $CAND_WORKTREE could not be read"
  [ -z "$dirty" ] || refuse "the tree of $CAND_WORKTREE is not clean (first paths: $dirty): commit or discard, then ask again"
  if [ "$SHA" != "$tip" ]; then
    [ "$CAND_ITEM" = candidate ] || refuse "$SHA is not the tip of $CAND_WORKTREE"
    parents=$(g rev-list --parents -n 1 "$SHA") || refuse "the parents of $SHA could not be read"
    [ "$parents" = "$SHA $tip" ] ||
      refuse "$SHA is neither the tip of $CAND_WORKTREE nor an empty commit on it (that tip its only parent)"
    [ "$(g rev-parse "$SHA^{tree}")" = "$(g rev-parse "$tip^{tree}")" ] ||
      refuse "$SHA is on the tip of $CAND_WORKTREE but is not empty: its tree differs from the tip's"
  fi
  main=$(g rev-parse --verify --quiet 'refs/heads/main^{commit}') || refuse "there is no branch main"
  iso merge-base --is-ancestor "$main" "$SHA" 2>/dev/null || refuse "main is not in $SHA"
  # the search starts where GitHub's main is: what is not there yet is what the push would publish
  MAIN=$(bounded 60 gh api "repos/$SLUG/git/ref/heads/main" --jq .object.sha 2>>"$TMPD/gh.err") || MAIN=''
  is_full_id "$MAIN" || refuse "GitHub's main could not be read"
  iso merge-base --is-ancestor "$MAIN" "$SHA" 2>/dev/null || refuse "GitHub's main ($MAIN) is not in $SHA, or is not in the repository here"
}

workflow_rule() {
  local tree names
  tree=$(g rev-parse --verify --quiet "$SHA:.github") || refuse "$SHA holds no .github"
  [ "$tree" = "$CAND_GITHUB_TREE" ] && return 0
  names=$(g diff-tree -r --name-only --no-renames "$CAND_GITHUB_TREE" "$tree" 2>/dev/null | head -n 5 | tr '\n' ' ')
  refuse "the .github of $SHA is not that of the commit the runner was started at (${names:-unread}): restart the runner"
}

# secret_search: the lines and the commits added since GitHub's main; a hit names the file, never the line. The commits are read
# raw (cat-file), so no setting or encoding header changes what is searched
secret_search() {
  local lines=$TMPD/added.lines names
  iso rev-list "$MAIN..$SHA" >"$TMPD/range" 2>"$TMPD/err" || refuse "the commits since main could not be listed"
  iso cat-file --batch <"$TMPD/range" >"$TMPD/commits" 2>"$TMPD/err" || refuse "the messages since main could not be read"
  tr -d '\000' <"$TMPD/commits" | { grep -a -v 'EXAMPLE' || true; } >"$TMPD/messages" || refuse "the messages since main could not be read"
  local rc=0
  has_key "$TMPD/messages" >/dev/null || rc=$?
  [ "$rc" != 0 ] || refuse "a key shape in a commit message added since main (the line is not printed)"
  [ "$rc" = 1 ] || refuse "the messages since main could not be searched"
  iso log -p --format= --text --diff-merges=first-parent --no-ext-diff --no-textconv --no-color --no-renames --src-prefix=a/ --dst-prefix=b/ \
    "$MAIN..$SHA" >"$TMPD/patch" 2>"$TMPD/err" || refuse "the lines added since main could not be read"
  tr -d '\000' <"$TMPD/patch" | awk '
    /^diff --git / { head = 1; file = "?"; next }
    head && /^\+\+\+ / { file = substr($0, 5); sub(/^b\//, "", file); next }
    head && /^@@/ { head = 0; next }
    !head && /^\+/ && !index($0, "EXAMPLE") { print file "\t" substr($0, 2) }
  ' >"$lines" || refuse "the lines added since main could not be read"
  rc=0
  has_key "$lines" >"$TMPD/hits" || rc=$?
  [ "$rc" -lt 2 ] || refuse "the lines added since main could not be searched"
  names=$(cut -f1 "$TMPD/hits" | sort -u | head -n 5 | tr '\n' ' ')
  [ -z "$names" ] || refuse "a key shape in the lines added since main, in: $names(the lines are not printed)"
}

# ---------------------------------------------------------------- the push: the one command
push_branch() {
  local rc=0
  say "== pushing $SHA to the branch $BRANCH ($(date '+%H:%M:%S'), at most 5 minutes)"
  GIT_SSH_COMMAND="$CAND_SSH" GIT_TERMINAL_PROMPT=0 quiet_env \
    bounded 300 git --git-dir="$GITDIR" push --force --no-verify --no-follow-tags --no-recurse-submodules "$CAND_ADDRESS" "$SHA:$REF" \
    >"$TMPD/push.log" 2>&1 || rc=$?
  mask12 <"$TMPD/push.log"
  [ "$rc" = 0 ] || unread "the push to $BRANCH failed (exit $rc; see the lines above)"
}

# ---------------------------------------------------------------- the runs
# branch_tip: the commit GitHub's branch is at, or nothing when it could not be read
branch_tip() {
  local out
  out=$(bounded 60 gh api "repos/$SLUG/git/ref/heads/$BRANCH" --jq .object.sha 2>>"$TMPD/gh.err") || return 0
  if is_full_id "$out"; then printf '%s' "$out"; fi
}

# each workflow's newest run of this commit as listed just before the push (push_new), empty when nothing was pushed
OLD_WALK='' OLD_CI='' OLD_SCREENS=''

# find_run <workflow> <event>: sets FOUND to the newest run's id for SHA on the item's branch, or empty; 1 when the list could not be read
find_run() {
  local out
  FOUND=''
  out=$(bounded 60 gh run list -R "$SLUG" --commit "$SHA" --event "$2" --limit 20 --json databaseId,workflowName,headBranch \
    --jq "[.[] | select(.workflowName==\"$1\" and .headBranch==\"$BRANCH\")][0].databaseId // empty" 2>>"$TMPD/gh.err") || return 1
  case $out in *[!0-9]*) return 1 ;; esac
  case $1:$out in
    "walk:$OLD_WALK" | "ci:$OLD_CI" | "screens:$OLD_SCREENS") ;;
    *) FOUND=$out ;;
  esac
}

# push_new <workflow>:<event>...: holds each workflow's newest run of this commit, then pushes
push_new() {
  local each old_walk='' old_ci='' old_screens=''
  for each in "$@"; do
    find_run "${each%:*}" "${each#*:}" || refuse "the ${each%:*} runs of $SHA could not be read: nothing is pushed"
    case ${each%:*} in
      walk) old_walk=$FOUND ;;
      ci) old_ci=$FOUND ;;
      screens) old_screens=$FOUND ;;
    esac
  done
  OLD_WALK=$old_walk OLD_CI=$old_ci OLD_SCREENS=$old_screens
  push_branch
  say "== pushed at $(date '+%H:%M:%S')"
  # git's own words (LC_ALL=C above): the branch was at the commit already, so the runs held just before are the ones to read
  if grep -qx 'Everything up-to-date' "$TMPD/push.log"; then
    OLD_WALK='' OLD_CI='' OLD_SCREENS=''
    say "== the push moved nothing: $BRANCH was at the commit already (its tip unread just before), so the runs that are there are read"
  fi
}

press_ci() {
  local i=0
  while ! find_run ci workflow_dispatch; do
    i=$((i + 1))
    [ "$i" -lt "$FIND_TRIES" ] || { say "== the list of ci runs could not be read: ci is not pressed"; return 0; }
    sleep "$TICK"
  done
  if [ -n "$FOUND" ]; then
    say "== a ci run for this commit exists already ($FOUND): not pressed again"
    return 0
  fi
  say "== starting ci on candidate ($(date '+%H:%M:%S'))"
  bounded 60 gh workflow run ci.yml --ref candidate -R "$SLUG" >"$TMPD/press.log" 2>&1 || say "== ci could not be started: $(head -n 3 "$TMPD/press.log" | tr '\n' ' ')"
}

WALK_ID='' CI_ID=''
find_runs() {
  local i=0
  while :; do
    [ -n "$WALK_ID" ] || { find_run walk push && WALK_ID=$FOUND; }
    [ "$PART" = yes ] || [ -n "$CI_ID" ] || { find_run ci workflow_dispatch && CI_ID=$FOUND; }
    [ -n "$WALK_ID" ] && { [ "$PART" = yes ] || [ -n "$CI_ID" ]; } && return 0
    i=$((i + 1))
    [ "$i" -lt "$FIND_TRIES" ] || return 0
    say "== not every run is listed for this commit yet ($(date '+%H:%M:%S'), look $i of $FIND_TRIES)"
    sleep "$TICK"
  done
}

# run_ended <workflow>: whether its view file says completed
run_ended() { [ "$(jq -r '.status // ""' "$TMPD/$1.view" 2>/dev/null)" = completed ]; }

# wait_runs: each of WALK_ID, CI_ID and SCREENS_ID that is set, until it ends
SCREENS_ID=''
wait_runs() {
  local start deadline wf id fails_walk=0 fails_ci=0 fails_screens=0 line pending fails
  start=$(date +%s)
  deadline=$((start + LIMIT))
  say "== waiting for the runs: at most $((LIMIT / 60)) minutes, until $(clock "$deadline"); a line every ${TICK}s"
  while :; do
    pending=no
    line=''
    for wf in walk ci screens; do
      case $wf in
        walk) id=$WALK_ID fails=$fails_walk ;;
        ci) id=$CI_ID fails=$fails_ci ;;
        screens) id=$SCREENS_ID fails=$fails_screens ;;
      esac
      [ -n "$id" ] || continue
      run_ended $wf && continue
      [ "$fails" -lt 5 ] || continue
      if bounded 60 gh run view -R "$SLUG" "$id" --json status,conclusion,attempt,jobs >"$TMPD/$wf.tmp" 2>>"$TMPD/gh.err" &&
        jq -e .status "$TMPD/$wf.tmp" >/dev/null 2>&1; then
        mv "$TMPD/$wf.tmp" "$TMPD/$wf.view"
        fails=0
        line="$line $wf $(jq -r '"\(.status)/\(.conclusion // "-"), \([.jobs[] | select(.status=="completed")] | length) of \(.jobs | length) jobs done"' "$TMPD/$wf.view");"
      else
        fails=$((fails + 1))
        line="$line $wf unread ($fails in a row);"
      fi
      case $wf in
        walk) fails_walk=$fails ;;
        ci) fails_ci=$fails ;;
        screens) fails_screens=$fails ;;
      esac
      run_ended $wf || [ "$fails" -ge 5 ] || pending=yes
    done
    [ -z "$line" ] || say "== $(date '+%H:%M:%S')$line"
    [ "$pending" = yes ] || return 0
    [ "$(date +%s)" -lt "$deadline" ] || { say "== the runs were still going at the limit; GitHub goes on: ask again for the same commit to read them"; return 0; }
    sleep "$TICK"
  done
}

# fetch <run id> <artifact> <folder>: bound, a line after; 0 when files came
fetch() {
  say "== artifact $2: downloading ($(date '+%H:%M:%S'), at most 180 seconds)"
  if bounded 180 gh run download -R "$SLUG" "$1" -n "$2" -D "$3" >>"$TMPD/gh.err" 2>&1 && [ -n "$(find "$3" -type f 2>/dev/null | head -n 1)" ]; then
    return 0
  fi
  say "== artifact $2: not saved"
  return 1
}

save_run() { # <workflow> <id>
  local wf=$1 id=$2
  bounded 60 gh run view -R "$SLUG" "$id" --json databaseId,headSha,headBranch,status,conclusion,attempt,createdAt,startedAt,updatedAt,url,jobs \
    >"$CAND_OUT/$wf-jobs.json" 2>>"$TMPD/gh.err" || rm -f "$CAND_OUT/$wf-jobs.json"
  if run_ended "$wf" && [ "$(jq -r .conclusion "$TMPD/$wf.view")" != success ]; then
    say "== the failed steps' log of $wf: downloading ($(date '+%H:%M:%S'), at most 5 minutes)"
    bounded 300 gh run view -R "$SLUG" "$id" --log-failed 2>>"$TMPD/gh.err" | mask12 >"$CAND_OUT/$wf-failed-steps.log" ||
      say "== the failed steps' log of $wf could not be read"
  fi
}

save() {
  [ -z "$CI_ID" ] || save_run ci "$CI_ID"
  [ -n "$WALK_ID" ] || return 0
  save_run walk "$WALK_ID"
  run_ended walk || return 0
  fetch "$WALK_ID" walk-verdict "$CAND_OUT/walk-verdict" || true
  bounded 300 gh run download -R "$SLUG" "$WALK_ID" --pattern 'walk-trace-*' -D "$CAND_OUT/traces" >>"$TMPD/gh.err" 2>&1 ||
    say "== artifacts walk-trace-*: none saved (no test failed, or the download failed)"
  if [ "$PART" = no ] && [ "$(jq -r .conclusion "$TMPD/walk.view")" = success ]; then
    fetch "$WALK_ID" walk-bases "$CAND_OUT/walk-bases" || true
  fi
}

# judge <workflow> <id>: sets R_TEXT (the verdict's line), R_RED (red jobs) and R_OK (yes only for a run that ended success,
# read whole, for this commit, with every job a success and at least one step run)
judge() {
  local wf=$1 id=$2 f=$CAND_OUT/$1-jobs.json conc mins steps try
  R_OK=no R_RED='' R_CONC=''
  if [ -z "$id" ]; then R_TEXT="never listed"; return 0; fi
  if ! run_ended "$wf"; then R_TEXT="run $id, not ended or unread"; return 0; fi
  if ! jq -e '.jobs' "$f" >/dev/null 2>&1; then R_TEXT="run $id, its jobs unread"; return 0; fi
  conc=$(jq -r '.conclusion // "unknown"' "$f")
  R_CONC=$conc
  mins=$(jq -r '[.jobs[] | select((.startedAt // "") != "" and (.startedAt | startswith("0001") | not)) | .startedAt | fromdate] as $s | [.jobs[] | select((.completedAt // "") != "" and (.completedAt | startswith("0001") | not)) | .completedAt | fromdate] as $e | if ($s | length) > 0 and ($e | length) > 0 then ((($e | max) - ($s | min)) / 60 * 10 | round / 10 | tostring) else "?" end' "$f" 2>/dev/null)
  steps=$(jq '[.jobs[].steps // [] | length] | add // 0' "$f" 2>/dev/null)
  R_RED=$(jq -r '[.jobs[] | select(.conclusion != "success") | .name] | join(", ")' "$f" 2>/dev/null)
  try=$(jq -r '.attempt // 1' "$f" 2>/dev/null)
  R_TEXT="run $id, $conc, ${mins:-?} min"
  [ "${try:-1}" -le 1 ] 2>/dev/null || R_TEXT="$R_TEXT, try $try"
  if [ "$(jq -r .headSha "$f")" != "$SHA" ]; then R_TEXT="run $id is not of this commit"; return 0; fi
  if [ "${steps:-0}" = 0 ]; then R_TEXT="$R_TEXT, GitHub ran no step"; return 0; fi
  [ "$conc" = success ] && [ -z "$R_RED" ] && R_OK=yes
  return 0
}

# moved_screens: the header's "THE MOVED SCREENS": writes <CAND_OUT>/moved.txt and sets MOVED
MOVED='not read'
moved_screens() {
  local log=$CAND_OUT/walk-verdict/join.log gone=$CAND_OUT/walk-bases/removed.txt to=$CAND_OUT/moved.txt
  MOVED='not read'
  grep -q '^-- compare full-1 to the bases: ' "$log" 2>/dev/null || return 0
  [ -f "$gone" ] || gone=/dev/null
  awk -v gone="$gone" '
    function screen(p) { sub(/-(en|vi)-[0-9]+(-[^\/]*)?\.png$/, "", p); return p }
    function add(w, s, state, px,   k) {
      k = w "\t" s "\t" state
      if (!(k in count)) order[++keys] = k
      count[k]++
      if (px == "size") big[k] = "size"
      else if (px + 0 > most[k] + 0) most[k] = px
    }
    FILENAME == gone {
      if ($0 !~ /^[A-Za-z0-9._\/-]+\.png$/) next
      w = $0; sub(/\.spec\.ts-snapshots\/.*$/, "", w); sub(/^.*\//, "", w)
      p = $0; sub(/^.*\//, "", p)
      add(w, screen(p), "removed", "")
      next
    }
    /^-- / || /^== / { walk = "" }
    /^-- compare full-1 to the bases: / { walk = $0; sub(/^-- compare full-1 to the bases: /, "", walk); sub(/ .*$/, "", walk); next }
    walk != "" && /^  (moved|new) [A-Za-z0-9._-]+\.png(:| |$)/ {
      p = $2; sub(/:$/, "", p)
      px = ""
      if ($0 ~ /\.png: size /) px = "size"
      else if (match($0, /\.png: [0-9]+ px/)) px = substr($0, RSTART + 6, RLENGTH - 9)
      add(walk, screen(p), $1, px)
    }
    END {
      for (i = 1; i <= keys; i++) {
        k = order[i]
        print k "\t" count[k] "\t" (k in big ? "size" : (most[k] != "" ? most[k] " px" : "-"))
      }
    }
  ' "$log" "$gone" | awk -F'\t' -v OFS='\t' '{ print $1, $2, $4, $5, $3 }' >"$to" || return 0
  MOVED=$(awk -F'\t' '
    {
      pictures += $3
      name = $2 ($5 == "moved" ? "" : " (" $5 ")")
      if (!(($1, $2) in seen)) screens++
      seen[$1, $2] = 1
      if (!(name in named)) names = names (names == "" ? "" : ", ") name
      named[name] = 1
    }
    END {
      if (!NR) print "none"
      else printf "%d screens, %d pictures against the kept ones: %s\n", screens, pictures, names
    }
  ' "$to")
}

# search_saved <file>...: says how many lines of what was saved match a key shape
search_saved() {
  local count=0 n pat
  for pat in "$@"; do
    [ -f "$pat" ] || continue
    n=$(has_key "$pat" | wc -l | tr -d ' ')
    count=$((count + ${n:-0}))
  done
  if [ "$count" -gt 0 ]; then
    say "== !!! POSSIBLE SECRET: $count line(s) in what was saved match a key shape; read them before sharing"
  else
    say "== secret search of what was saved: 0 matching lines"
  fi
}

verdict() {
  local why='' walk_ok cancelled=no
  judge walk "$WALK_ID"
  walk_ok=$R_OK
  WALK_GREEN=$R_OK
  [ "$R_CONC" != cancelled ] || cancelled=yes
  result walk "$R_TEXT${R_RED:+; red jobs: $R_RED}"
  [ "$R_OK" = yes ] || why="walk: $R_TEXT${R_RED:+; red jobs: $R_RED}"
  if [ "$PART" = no ]; then
    judge ci "$CI_ID"
    [ "$R_CONC" != cancelled ] || cancelled=yes
    result ci "$R_TEXT${R_RED:+; red jobs: $R_RED}"
    [ "$R_OK" = yes ] || why="$why${why:+; }ci: $R_TEXT${R_RED:+; red jobs: $R_RED}"
  else
    result ci "not run (a part: the walk alone)"
  fi
  if [ "$walk_ok" = yes ] && [ ! -f "$CAND_OUT/walk-verdict/join.log" ]; then
    why="$why${why:+; }the walk's verdict artifact could not be read"
  fi
  [ "$walk_ok" != yes ] || [ "$PART" != no ] || moved_screens
  result moved "$MOVED"
  if [ "$walk_ok" = yes ] && [ "$PART" = no ]; then
    if [ ! -f "$CAND_OUT/walk-bases/bases.sha256" ]; then
      why="$why${why:+; }the walk's bases could not be read"
    elif [ "$(cat "$CAND_OUT/walk-bases/run.txt" 2>/dev/null)" != "$SHA" ]; then
      why="$why${why:+; }the walk's bases are not of this commit"
    fi
  fi
  search_saved "$CAND_OUT/walk-verdict/join.log" "$CAND_OUT/walk-failed-steps.log" "$CAND_OUT/ci-failed-steps.log"
  if [ -z "$why" ]; then
    result green yes
    say "== verdict: green"
    return 0
  fi
  [ $cancelled = no ] || why="$why; a cancelled run is not started again for the same commit: ask again with a new empty commit on the tip"
  result why "$why"
  say "== verdict: red: $why"
  return 1
}

# keep_pictures <folder>: its pictures into the Mac's copy, each named by its sum; a failure is said and changes no result
keep_pictures() {
  local to=$CAND_ROOT/pictures sum file n=0 lost=0
  mkdir -p "$to" 2>/dev/null || {
    say "== pictures: the Mac's copy $to cannot be made: none added"
    return 0
  }
  find "$1" -type f -name '*.png' -exec shasum -a 256 {} + >"$TMPD/sums" 2>>"$TMPD/gh.err" || say "== pictures: not every picture could be summed"
  while read -r sum file; do
    [ -f "$to/$sum" ] && continue
    if cp "$file" "$to/$sum.part" 2>>"$TMPD/gh.err" && mv "$to/$sum.part" "$to/$sum"; then n=$((n + 1)); else lost=$((lost + 1)); fi
  done <"$TMPD/sums"
  say "== pictures: $n added to $to$([ "$lost" = 0 ] || echo ", $lost not")"
}

# fetch_pictures: the header's "THE PICTURES", after the verdict; it changes no result
fetch_pictures() {
  local limit pid start now said rc=0
  [ "$PART" = no ] && [ "$WALK_GREEN" = yes ] || return 0
  limit=$((PICTURES_END_S - SECONDS))
  [ "$limit" -le "$PICTURES_LIMIT_S" ] || limit=$PICTURES_LIMIT_S
  if [ "$limit" -lt 30 ]; then
    say "== artifact walk-pictures: not downloaded, the run has no time left for it"
    return 0
  fi
  start=$(date +%s)
  said=$start
  say "== artifact walk-pictures: downloading, not judged: at most $limit s, until $(clock $((start + limit))); a line every ${TICK}s"
  bounded "$limit" gh run download -R "$SLUG" "$WALK_ID" -n walk-pictures -D "$CAND_OUT/walk-bases" >>"$TMPD/gh.err" 2>&1 &
  pid=$!
  while kill -0 "$pid" 2>/dev/null; do
    sleep 0.2
    now=$(date +%s)
    if [ $((now - said)) -ge "$TICK" ] && kill -0 "$pid" 2>/dev/null; then
      say "== $(date '+%H:%M:%S') artifact walk-pictures: still downloading, $((now - start)) s"
      said=$now
    fi
  done
  wait "$pid" || rc=$?
  if [ "$rc" = 0 ]; then
    say "== artifact walk-pictures: saved in $CAND_OUT/walk-bases ($(date '+%H:%M:%S'))"
    keep_pictures "$CAND_OUT/walk-bases"
  else
    say "== artifact walk-pictures: not saved (no picture changed or new, or the download failed or ran out of time)"
  fi
}

# ---------------------------------------------------------------- the review screens
# find_screens: sets SCREENS_ID to this commit's run, or leaves it empty
find_screens() {
  local i=0
  while :; do
    if find_run screens push && [ -n "$FOUND" ]; then
      SCREENS_ID=$FOUND
      return 0
    fi
    i=$((i + 1))
    [ "$i" -lt "$FIND_TRIES" ] || return 0
    say "== the screens run is not listed for this commit yet ($(date '+%H:%M:%S'), look $i of $FIND_TRIES)"
    sleep "$TICK"
  done
}

save_screens() {
  [ -n "$SCREENS_ID" ] || return 0
  save_run screens "$SCREENS_ID"
  run_ended screens || return 0
  say "== the run's log: downloading ($(date '+%H:%M:%S'), at most 5 minutes)"
  if ! bounded 300 gh run view -R "$SLUG" "$SCREENS_ID" --log 2>>"$TMPD/gh.err" | mask12 >"$CAND_OUT/screens-run.log"; then
    say "== the run's log could not be read"
    rm -f "$CAND_OUT/screens-run.log"
  fi
}

# said <job> <word>: the first line of that job in the saved log that starts with `<word>: `, its time left out; cleaned and
# cut as not_set_up does. Nothing when there is none.
said() {
  awk -F'\t' -v job="$1" -v word="$2: " '$1 == job { sub(/^[^ ]* /, "", $3); if (index($3, word) == 1) { print $3; exit } }' \
    "$CAND_OUT/screens-run.log" 2>/dev/null | tr -c '[:print:]\n' '?' | cut -c1-200
}

# not_set_up: the workflow's own line of why it publishes nothing, from the build job's lines of the saved log
not_set_up() {
  awk -F'\t' '$1 == "build"' "$CAND_OUT/screens-run.log" 2>/dev/null | sed -n 's/^.*\(not set up: the channel .*\)$/\1/p' |
    head -n 1 | tr -c '[:print:]\n' '?' | cut -c1-200
}

verdict_screens() {
  local f=$CAND_OUT/screens-jobs.json why='' pub='' url='' reason='' now='' published word job line refused
  judge screens "$SCREENS_ID"
  if [ -f "$f" ]; then
    pub=$(jq -r '[.jobs[] | select(.name=="publish") | .conclusion][0] // ""' "$f" 2>/dev/null)
    url=$(jq -r '.url // ""' "$f" 2>/dev/null | tr -c '[:print:]\n' '?' | head -n 1 | cut -c1-200)
  fi
  result run "${url:-none}"
  # shellcheck disable=SC2016 # jq's own variable
  if ! run_ended screens || ! jq -e --arg sha "$SHA" '.headSha == $sha and .conclusion == "success" and ([.jobs[].steps // [] | length] | add // 0) > 0
      and ([.jobs[] | select(.name == "build" and .conclusion == "success")] | length) == 1
      and ([.jobs[] | select(.name == "publish" and (.conclusion == "success" or .conclusion == "skipped"))] | length) == 1' "$f" >/dev/null 2>&1; then
    why="screens: $R_TEXT${R_RED:+; jobs not green: $R_RED}"
  elif [ "$pub" = skipped ]; then
    reason=$(not_set_up)
    [ -n "$reason" ] || why="screens: $R_TEXT; why it published nothing could not be read from its log"
  fi
  if [ "$pub" = success ] && [ "$(jq -r .headSha "$f")" = "$SHA" ]; then
    published=yes
  else
    published="no: ${reason:-${why:-the publish job did not succeed}}"
  fi
  for word in browser:build:check server:build:server asked:asked:asked; do
    job=${word#*:}
    line=$(said "${job%:*}" "${job#*:}")
    line=${line#*: }
    result "${word%%:*}" "$line"
  done
  refused=$(said build refused)
  [ -n "$refused" ] || refused=$(said asked refused)
  [ -z "$refused" ] || why="$refused${why:+; $why}"
  search_saved "$CAND_OUT/screens-run.log" "$CAND_OUT/screens-failed-steps.log"
  if [ -n "$why" ] && [ "$R_CONC" = cancelled ]; then
    now=$(branch_tip)
    if [ -n "$now" ] && [ "$now" != "$SHA" ]; then
      why="a newer push moved $BRANCH to $now, which cancelled this run"
      result published "no: replaced by a newer push"
      result replaced yes
      result why "$why"
      say "== verdict: replaced: $why"
      return 1
    fi
  fi
  result published "$published"
  if [ -z "$why" ]; then
    result green yes
    say "== published: $published"
    say "== verdict: green"
    return 0
  fi
  result why "$why"
  say "== verdict: red: $why"
  return 1
}

# run_screens: the screens-review item, from the commit's rules passed to its verdict
run_screens() {
  mkdir -p "$CAND_OUT" || refuse "cannot make $CAND_OUT"
  if [ "$(branch_tip)" = "$SHA" ]; then
    say "== $BRANCH is $SHA already: nothing is pushed, its run is read"
  else
    push_new screens:push
  fi
  find_screens
  wait_runs
  save_screens
  verdict_screens
}

main() {
  CAND_ROOT=${CAND_ROOT:-}
  values
  own_copy
  : >"$CAND_RESULT" || refuse "cannot write $CAND_RESULT"
  say "== candidate.sh pid $$"
  local tool
  for tool in gh jq perl; do command -v $tool >/dev/null 2>&1 || refuse "$tool is not installed"; done
  TMPD=$(mktemp -d "${TMPDIR:-/tmp}/credo-candidate.XXXXXX") || refuse "cannot make a temp folder"
  trap 'rm -rf "$TMPD"' EXIT
  trap 'exit 143' TERM
  # gh is run from a folder outside the repository, so it reads no repository's configuration
  cd "$TMPD" || refuse "cannot enter $TMPD"
  bounded 60 gh auth status >/dev/null 2>&1 || refuse "gh is not signed in (run: gh auth status)"
  make_gitdir
  commit_rules
  workflow_rule
  secret_search
  result commit "$SHA"
  [ "$CAND_ITEM" != screens-review ] || { run_screens; return; }
  PART=no
  iso cat-file commit "$SHA" 2>/dev/null | sed '1,/^$/d' >"$TMPD/msg" || refuse "the message of $SHA could not be read"
  ! grep -a -q '^Walk-only: ' "$TMPD/msg" || PART=yes
  result whole "$([ $PART = no ] && echo yes || echo no)"
  mkdir -p "$CAND_OUT" || refuse "cannot make $CAND_OUT"

  local there
  there=$(branch_tip)
  if [ "$there" = "$SHA" ]; then
    say "== candidate is $SHA already: nothing is pushed, its runs are read"
  elif [ "$PART" = yes ]; then
    push_new walk:push
  else
    push_new walk:push ci:workflow_dispatch
  fi
  [ "$PART" = yes ] || press_ci
  find_runs
  wait_runs
  save
  local judged=0
  verdict || judged=$?
  fetch_pictures
  return "$judged"
}
main "$@"; exit $?
