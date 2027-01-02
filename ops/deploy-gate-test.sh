#!/usr/bin/env bash
# ops/deploy-gate-test.sh: ops/deploy-gate.sh run whole on a stand-in gh, its waits set to nothing, and each of its
# refusals seen red by taking the line that makes it out of a copy. ops/test.sh runs it as one section; it also runs
# alone. Nothing reaches GitHub. Expected length: a few seconds.
set -uo pipefail
OPS_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
fail=0
check() { # name wanted got
  if [ "$2" = "$3" ]; then echo "  ok   $1"; else echo "  FAIL $1: wanted '$2', got '$3'"; fail=1; fi
}
T=$(mktemp -d "${TMPDIR:-/tmp}/credo-deploy-gate-test.XXXXXX")
# TESTS_ENDED is set just before the verdict: a 0 without it is a file cut short, read as 1.
TESTS_ENDED=0
tests_exit() {
  local rc=$?
  trap - EXIT INT TERM HUP
  rm -rf "$T"
  if [ "$rc" = 0 ] && [ "$TESTS_ENDED" != 1 ]; then
    echo "ops/deploy-gate-test.sh: the file stopped before its end" >&2
    rc=1
  fi
  exit "$rc"
}
trap tests_exit EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP

SHA=0123456789abcdef0123456789abcdef01234567
OTHER=89abcdef0123456789abcdef0123456789abcdef
PARENT=fedcba9876543210fedcba9876543210fedcba98
mkdir -p "$T/bin"
# The stand-in answers from $FAKE: compare (the file compare.json), the commit (commit.json), ci's runs of it
# (runs.<n>.json for the nth call, else runs.json) and of its parent (parent.json); a missing file is GitHub not
# answering, and so is a call while fail.compare or fail.runs holds a count of failures still to come. It takes exactly
# the four requests the gate makes.
cat >"$T/bin/gh" <<'STANDIN'
#!/bin/bash
echo "gh $*" >>"$FAKE/calls"
[ "$1" = api ] && [ $# = 2 ] || exit 1
failing() { # <file>: succeeds, and counts one off, while the file holds a number above 0
  local left
  left=$(cat "$1" 2>/dev/null || echo 0)
  [ "$left" -gt 0 ] || return 1
  echo $((left - 1)) >"$1"
}
case $2 in
  "repos/owner/name/compare/main...$FAKE_SHA")
    ! failing "$FAKE/fail.compare" || exit 1
    cat "$FAKE/compare.json" 2>/dev/null || exit 1
    ;;
  "repos/owner/name/commits/$FAKE_SHA")
    cat "$FAKE/commit.json" 2>/dev/null || exit 1
    ;;
  "repos/owner/name/actions/workflows/ci.yml/runs?head_sha=$FAKE_PARENT&per_page=100")
    cat "$FAKE/parent.json" 2>/dev/null || exit 1
    ;;
  "repos/owner/name/actions/workflows/ci.yml/runs?head_sha=$FAKE_SHA&per_page=100")
    ! failing "$FAKE/fail.runs" || exit 1
    n=$(($(cat "$FAKE/n" 2>/dev/null || echo 0) + 1))
    echo "$n" >"$FAKE/n"
    cat "$FAKE/runs.$n.json" 2>/dev/null || cat "$FAKE/runs.json" 2>/dev/null || exit 1
    ;;
  *) echo "stand-in gh: unknown: $*" >&2; exit 1 ;;
esac
STANDIN
chmod +x "$T/bin/gh"

# runs <event:status:conclusion[:sha]>…: ci's answer
runs() {
  local r e s c h list=''
  for r in "$@"; do
    IFS=: read -r e s c h <<<"$r"
    list="$list${list:+,}{\"event\":\"$e\",\"status\":\"$s\",\"conclusion\":\"$c\",\"head_sha\":\"${h:-$SHA}\"}"
  done
  printf '{"total_count":%s,"workflow_runs":[%s]}' "$#" "$list"
}
GREEN=$(runs push:completed:success)
# commit <parents> <filename:status>…: the commit's answer, its first parent PARENT
commit() {
  local n=$1 f name status parents="{\"sha\":\"$PARENT\"}" files=''
  shift
  [ "$n" = 1 ] || parents="$parents,{\"sha\":\"$OTHER\"}"
  for f in "$@"; do
    IFS=: read -r name status <<<"$f"
    files="$files${files:+,}{\"filename\":\"$name\",\"status\":\"$status\"}"
  done
  printf '{"parents":[%s],"files":[%s]}' "$parents" "$files"
}
LIST=walk/pictures.sha256:modified
# fresh: main holds the commit, which changes code, and ci is green
fresh() {
  rm -rf "$T/fake"
  mkdir -p "$T/fake"
  echo '{"status":"behind"}' >"$T/fake/compare.json"
  printf '%s' "$GREEN" >"$T/fake/runs.json"
  commit 1 ops/lib.sh:modified >"$T/fake/commit.json"
}
# pictures: the commit is the pictures' list alone, its own ci running and its parent's green
pictures() {
  fresh
  commit 1 "$LIST" >"$T/fake/commit.json"
  runs push:in_progress: >"$T/fake/runs.json"
  runs "push:completed:success:$PARENT" >"$T/fake/parent.json"
}
# gate <ref> [VAR=value…]: the gate of $GATE_OPS on the stand-in; RC, OUT and GOT (what it gave the workflow)
GATE_OPS=$OPS_DIR
gate() {
  local ref=$1
  shift
  : >"$T/output"
  rm -f "$T/fake/n" "$T/fake/calls"
  RC=0
  OUT=$(env PATH="$T/bin:$PATH" FAKE="$T/fake" FAKE_SHA="$SHA" FAKE_PARENT="$PARENT" GITHUB_REF="$ref" GITHUB_SHA="$SHA" GITHUB_REPOSITORY=owner/name \
    GITHUB_OUTPUT="$T/output" DEPLOY_GATE_TICK=0 "$@" bash "$GATE_OPS/deploy-gate.sh" 2>&1) || RC=$?
  GOT=$(tr '\n' ' ' <"$T/output" | sed 's/ $//')
}
# refused <name> <text the refusal names> <ref> [VAR=value…]: exit 1, the text said, and nothing given to the workflow
refused() {
  local name=$1 text=$2
  shift 2
  gate "$@"
  check "$name" "1 1 none" "$RC $(grep -cF -- "$text" <<<"$OUT") ${GOT:-none}"
}
passed() { # <name> <what the workflow is given> <ref> [VAR=value…]
  local name=$1 want=$2
  shift 2
  gate "$@"
  check "$name" "0 $want" "$RC $GOT"
}
REF=refs/heads/deploy/fjord
FJORD="env=fjord region=ap-southeast-7"

echo "== the gate passes a commit main holds with ci green"
fresh
passed "deploy/fjord with a green ci gives fjord and its Region" "$FJORD" "$REF"
echo '{"status":"identical"}' >"$T/fake/compare.json"
passed "  and main's own tip" "$FJORD" "$REF"
runs workflow_dispatch:completed:success >"$T/fake/runs.json"
passed "  a press's green counts" "$FJORD" "$REF"

echo "== the ref"
fresh
refused "deploy/production, which has a Region and is not in the table, is refused" "'production' is not deployed from GitHub" refs/heads/deploy/production
refused "deploy/nowhere is refused" "'nowhere' is not deployed from GitHub" refs/heads/deploy/nowhere
refused "deploy/ with no name is refused" "names no environment" refs/heads/deploy/
refused "deploy/a/b is refused" "names no environment" refs/heads/deploy/a/b
# shellcheck disable=SC2016 # the ref's text, never run
refused "  a name with a shell's characters is refused, unrun" "names no environment" 'refs/heads/deploy/fjord$(touch${IFS}x)'
refused "main is refused" "not from 'refs/heads/main'" refs/heads/main
refused "a tag is refused" "not from 'refs/tags/deploy/fjord'" refs/tags/deploy/fjord
check "  and a refused ref asks GitHub nothing" 0 "$(cat "$T/fake/calls" 2>/dev/null | wc -l | tr -d ' ')"

echo "== main holds the commit"
for st in ahead diverged; do
  fresh
  echo "{\"status\":\"$st\"}" >"$T/fake/compare.json"
  refused "a commit main lacks ($st) is refused" "main does not hold" "$REF"
done
fresh
echo '{"message":"Not Found"}' >"$T/fake/compare.json"
refused "an answer with no status is refused" "main does not hold" "$REF"
echo 'not json' >"$T/fake/compare.json"
refused "an answer that is not JSON is refused" "main does not hold" "$REF"
rm "$T/fake/compare.json"
refused "no answer is refused" "did not answer whether main holds" "$REF"

echo "== ci is green on the commit"
for conc in failure timed_out startup_failure; do
  fresh
  runs "push:completed:$conc" >"$T/fake/runs.json"
  refused "ci ended $conc is refused" "ci is red" "$REF"
done
runs push:completed:success workflow_dispatch:completed:failure >"$T/fake/runs.json"
refused "  a red beside an older green is refused" "ci is red" "$REF"
runs pull_request:completed:success >"$T/fake/runs.json"
refused "a pull request's green is not counted" "no run of ci is listed" "$REF" DEPLOY_GATE_NONE_S=0
runs "push:completed:success:$OTHER" >"$T/fake/runs.json"
refused "another commit's green is not counted" "no run of ci is listed" "$REF" DEPLOY_GATE_NONE_S=0
runs >"$T/fake/runs.json"
refused "none listed is refused, naming the press" "press ci on main, then deploy on deploy/fjord" "$REF" DEPLOY_GATE_NONE_S=0
runs >"$T/fake/runs.1.json"
printf '%s' "$GREEN" >"$T/fake/runs.json"
passed "  none yet, then green, passes" "$FJORD" "$REF"
fresh
runs push:in_progress: >"$T/fake/runs.1.json"
passed "running, then green, passes" "$FJORD" "$REF"
check "  after a line that it waits" 1 "$(grep -c '^waiting for ci on 0123456: not ended green yet' <<<"$OUT")"
fresh
runs push:in_progress: >"$T/fake/runs.json"
refused "running past the limit is refused" "ci is not green on" "$REF" DEPLOY_GATE_LIMIT_S=0
runs push:completed:cancelled >"$T/fake/runs.json"
refused "  and a cancelled run is no green" "ci is not green on" "$REF" DEPLOY_GATE_LIMIT_S=0
fresh
echo '{"total_count":101,"workflow_runs":[]}' >"$T/fake/runs.json"
refused "a list cut short is refused" "could not be read" "$REF"
echo '{"message":"Not Found"}' >"$T/fake/runs.json"
refused "an answer with no runs is refused" "could not be read" "$REF"
: >"$T/fake/runs.json"
refused "an empty answer is refused" "could not be read" "$REF"
rm "$T/fake/runs.json"
refused "no answer is refused" "did not answer with ci's runs" "$REF"

echo "== a call that fails is tried 3 times, and an answer that cannot be read is not"
for what in compare runs; do
  fresh
  echo 2 >"$T/fake/fail.$what"
  passed "two failures of the $what call, then an answer, pass" "$FJORD" "$REF"
  check "  after a line a try" 2 "$(grep -c '^GitHub did not answer (try [12] of 3' <<<"$OUT")"
done
fresh
echo 3 >"$T/fake/fail.compare"
refused "three failures of the compare call refuse" "did not answer whether main holds" "$REF"
fresh
echo 3 >"$T/fake/fail.runs"
refused "three failures of the runs call refuse" "did not answer with ci's runs" "$REF"
fresh
echo '{"message":"Not Found"}' >"$T/fake/runs.json"
refused "an unread answer refuses at once" "could not be read" "$REF"
check "  asked once" 1 "$(grep -c 'actions/workflows' "$T/fake/calls")"

echo "== the pictures' list alone: the parent's green passes"
pictures
passed "the parent green and the commit's own ci running passes" "$FJORD" "$REF" DEPLOY_GATE_LIMIT_S=0
check "  after a line that says whose green it is" 1 "$(grep -cxF "ok   ci is green on $PARENT, and $SHA differs from it by walk/pictures.sha256 alone; its own ci goes on beside the deploy" <<<"$OUT")"
runs >"$T/fake/runs.json"
passed "  the same with none listed yet" "$FJORD" "$REF" DEPLOY_GATE_NONE_S=0 DEPLOY_GATE_LIMIT_S=0
check "  said as a commit with no run of its own" 1 "$(grep -cxF "ok   ci is green on $PARENT, and $SHA differs from it by walk/pictures.sha256 alone; it has no ci run of its own (a push of main starts none)" <<<"$OUT")"
pictures
printf '%s' "$GREEN" >"$T/fake/runs.json"
passed "the commit's own green passes" "$FJORD" "$REF"
check "  said as its own, the parent not asked" "1 0" "$(grep -cxF "ok   ci is green on $SHA" <<<"$OUT") $(grep -c "head_sha=$PARENT" "$T/fake/calls")"
pictures
runs push:completed:failure >"$T/fake/runs.json"
refused "the commit's own ci red beside a green parent is refused" "ci is red" "$REF"
# waits <name>: the commit's own ci running, the gate does not take the parent's word and runs to its limit
waits() { refused "$1" "ci is not green on" "$REF" DEPLOY_GATE_LIMIT_S=0; }
pictures
runs "push:completed:failure:$PARENT" >"$T/fake/parent.json"
waits "a red parent is waited past"
runs "push:in_progress::$PARENT" >"$T/fake/parent.json"
waits "a running parent is waited past"
runs "pull_request:completed:success:$PARENT" >"$T/fake/parent.json"
waits "a parent green from a pull request alone is not counted"
runs push:completed:success >"$T/fake/parent.json"
waits "a green of another commit in the parent's answer is not counted"
rm "$T/fake/parent.json"
waits "the parent's runs unanswered leave the wait"
pictures
commit 2 "$LIST" >"$T/fake/commit.json"
waits "two parents wait"
commit 1 "$LIST" ops/lib.sh:modified >"$T/fake/commit.json"
waits "a second file waits"
commit 1 ops/lib.sh:modified >"$T/fake/commit.json"
waits "another file waits"
for st in renamed removed; do
  commit 1 "walk/pictures.sha256:$st" >"$T/fake/commit.json"
  waits "the list $st waits"
done
echo '{"message":"Not Found"}' >"$T/fake/commit.json"
waits "an answer with no parents and no files waits"
echo 'not json' >"$T/fake/commit.json"
waits "an answer that is not JSON waits"
rm "$T/fake/commit.json"
waits "the commit's answer unread waits"
check "  after one line that says its own ci alone counts" 1 "$(grep -c '^note: .*its own ci alone counts$' <<<"$OUT")"

echo "== each refusal is the work of its line: without it, on a copy, the case goes through"
# without <text of the one line> <file of ops/> [<what stands there>]: a copy of the gate with that line gone, as GATE_OPS
without() {
  rm -rf "$T/copy"
  mkdir -p "$T/copy"
  cp "$OPS_DIR/lib.sh" "$OPS_DIR/deploy-gate.sh" "$OPS_DIR"/*.service "$T/copy/"
  FIND=$1 PUT=${3:-:} awk 'index($0, ENVIRON["FIND"]) && !d { d = 1; print ENVIRON["PUT"]; next }; { print }; END { exit !d }' "$OPS_DIR/$2" >"$T/copy/$2" || {
    echo "  FAIL no line of $2 holds: $1"
    fail=1
  }
  GATE_OPS=$T/copy
}
fresh
# shellcheck disable=SC2016 # the scripts' source text is searched, not expanded
{
  without '*) die "a deploy runs from a branch' lib.sh '    *) name=fjord ;;'
  passed "the branch's shape" "$FJORD" refs/heads/main
  without '*) die "'"'"'$name'"'"' is not deployed from GitHub' lib.sh '    *) ;;'
  passed "the table" "env=production region=ap-southeast-1" refs/heads/deploy/production
  without "die \"'\$1' names no environment" lib.sh
  gate refs/heads/deploy/a/b
  check "the one plain name: the table is then what refuses" 1 "$(grep -c 'is not deployed from GitHub' <<<"$OUT")"
  without 'env_region_of "$name" >/dev/null || die' lib.sh
  sed 's/^DEPLOY_ENVS="\(.*\)"$/DEPLOY_ENVS="\1 harbour"/' "$T/copy/lib.sh" >"$T/lib.tmp" && mv "$T/lib.tmp" "$T/copy/lib.sh"
  gate refs/heads/deploy/harbour
  check "the Region: with its line gone the gate's own read of the Region still stops, with no words" "1 0" "$RC $(grep -c 'no Region' <<<"$OUT")"
  echo '{"status":"ahead"}' >"$T/fake/compare.json"
  without '*) die "main does not hold' deploy-gate.sh '  *) ;;'
  passed "main's hold" "$FJORD" "$REF"
  fresh
  runs push:completed:success push:completed:failure >"$T/fake/runs.json"
  without 'red) die "ci is red' deploy-gate.sh '    red) break ;;'
  passed "the red" "$FJORD" "$REF"
  runs pull_request:completed:success >"$T/fake/runs.json"
  without 'select(.head_sha == $sha and' deploy-gate.sh '    else [.workflow_runs[]] as $r'
  passed "the events" "$FJORD" "$REF"
  runs >"$T/fake/runs.json"
  without '"no run of ci is listed for' deploy-gate.sh
  refused "the none-listed refusal: without it only the long wait ends it" "ci is not green on" "$REF" DEPLOY_GATE_NONE_S=0 DEPLOY_GATE_LIMIT_S=0
  runs push:in_progress: >"$T/fake/runs.1.json"
  printf '%s' "$GREEN" >"$T/fake/runs.json"
  without 'die "ci is not green on' deploy-gate.sh
  passed "the limit" "$FJORD" "$REF" DEPLOY_GATE_LIMIT_S=0
  fresh
  echo '{"total_count":101,"workflow_runs":[]}' >"$T/fake/runs.1.json"
  without '*) die "ci'"'"'s runs of $sha could not be read' deploy-gate.sh '    *) ;;'
  passed "the unread answer" "$FJORD" "$REF"
  for what in compare runs; do
    fresh
    echo 3 >"$T/fake/fail.$what"
    without '[ "$n" -lt 3 ] || return 1' deploy-gate.sh
    passed "the third failure of the $what call: without its line a fourth try goes through" "$FJORD" "$REF"
    fresh
    echo 2 >"$T/fake/fail.$what"
    without '[ "$n" -lt 3 ] || return 1' deploy-gate.sh '    return 1'
    gate "$REF"
    check "  and with no retry at all two failures of it refuse" "1 none" "$RC ${GOT:-none}"
  done
  # the parent's green: each condition's line gone, what it held back goes through
  only() { # <name> <text of the line> [<what stands there>]: the fixture is already laid
    without "$2" deploy-gate.sh "${3:-    | .}"
    passed "$1" "$FJORD" "$REF" DEPLOY_GATE_LIMIT_S=0
  }
  pictures
  commit 2 "$LIST" >"$T/fake/commit.json"
  only "one parent" 'select((.parents | length) == 1)'
  commit 1 "$LIST" ops/lib.sh:modified >"$T/fake/commit.json"
  only "one file" 'select((.files | length) == 1)'
  commit 1 ops/lib.sh:modified >"$T/fake/commit.json"
  only "that file the pictures' list" 'select(.files[0].filename =='
  commit 1 walk/pictures.sha256:renamed >"$T/fake/commit.json"
  only "modified" 'select(.files[0].status =='
  pictures
  runs "push:in_progress::$PARENT" >"$T/fake/parent.json"
  only "the parent's green" '[ "$(runs_say "$runs" "$parent")" = green ]; then' '    true; then'
  pictures
  runs push:completed:failure >"$T/fake/runs.json"
  only "the commit's own red before the parent's green" 'red) die "ci is red' '    red) ;;'
}
GATE_OPS=$OPS_DIR

echo "== a next environment is its name in the two lists (an invented one, on a copy of lib.sh and nothing else changed)"
rm -rf "$T/copy"
mkdir -p "$T/copy"
cp "$OPS_DIR/lib.sh" "$OPS_DIR/deploy-gate.sh" "$OPS_DIR"/*.service "$T/copy/"
sed -e 's/^DEPLOY_ENVS="\(.*\)"$/DEPLOY_ENVS="\1 harbour"/' -e 's/^ENV_REGIONS="/ENV_REGIONS="harbour=eu-west-1 /' "$OPS_DIR/lib.sh" >"$T/copy/lib.sh"
GATE_OPS=$T/copy
fresh
passed "deploy/harbour passes, with its Region" "env=harbour region=eu-west-1" refs/heads/deploy/harbour
sed 's/^DEPLOY_ENVS="\(.*\)"$/DEPLOY_ENVS="\1 harbour"/' "$OPS_DIR/lib.sh" >"$T/copy/lib.sh"
refused "  a listed name with no Region is refused" "'harbour' has no Region" refs/heads/deploy/harbour
GATE_OPS=$OPS_DIR
# names_in <deploy.yml>: the lines, comments aside, that name an environment of either list: a next one is no edit there
# shellcheck disable=SC2016 # lib.sh's own text, expanded in the shell that sources it
names=$(bash -c '. "$1"; for p in $ENV_REGIONS; do echo "${p%%=*}"; done; for e in $DEPLOY_ENVS; do echo "$e"; done' _ "$OPS_DIR/lib.sh" | sort -u | tr '\n' '|' | sed 's/|$//')
names_in() { grep -vE '^[[:space:]]*#' "$1" | grep -cwE "$names|harbour"; }
YML=$OPS_DIR/../.github/workflows/deploy.yml
check "  and deploy.yml, comments aside, holds no environment's name" 0 "$(names_in "$YML")"
sed 's/^    environment: .*$/    environment: fjord/' "$YML" >"$T/named.yml"
check "  one named there is found" 1 "$(names_in "$T/named.yml")"
mkdir -p "$T/next/ops" "$T/next/.github/workflows"
cp "$T/copy/"*.service "$T/next/ops/"
sed 's/^DEPLOY_ENVS="\(.*\)"$/DEPLOY_ENVS="\1 harbour"/' "$OPS_DIR/lib.sh" >"$T/next/ops/lib.sh"
cp "$YML" "$T/next/.github/workflows/"
# shellcheck disable=SC2016 # expanded in the shell that sources lib.sh
reached() { bash -c '. "$1"; workflows_of harbour' _ "$1/ops/lib.sh" 2>&1 | tr '\n' ' ' | sed 's/ $//'; }
check "  and the destroy and the remake find harbour's deploys in deploy.yml" deploy.yml "$(reached "$T/next")"

TESTS_ENDED=1
[ "$fail" = 0 ] || { echo "ops/deploy-gate-test.sh: a check failed"; exit 1; }
echo "ops/deploy-gate-test.sh: all checks passed"
