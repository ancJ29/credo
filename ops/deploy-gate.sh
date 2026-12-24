#!/usr/bin/env bash
# usage: bash ops/deploy-gate.sh
# A workflow's step alone: .github/workflows/deploy.yml's job gate runs it, before any role is taken. It reads GITHUB_REF,
# GITHUB_SHA, GITHUB_REPOSITORY and GH_TOKEN, writes env= and region= to GITHUB_OUTPUT, and writes no log.
#
# It refuses, in this order: a ref that is not the branch deploy/<name>; a name DEPLOY_ENVS does not list or with no Region
# (ops/lib.sh); a commit main on GitHub does not hold; a commit on which ci is not green. An answer it cannot read is a
# refusal. ci is read on this very commit, from a push or a press alone (a pull request's run tests a merge, not the
# commit): a red or timed-out run refuses; else one success passes; else it waits, 30 minutes at most. No run listed after
# 3 minutes refuses. A call to GitHub that fails is made up to 3 times, a tick apart, before it refuses. DEPLOY_GATE_TICK, DEPLOY_GATE_NONE_S and DEPLOY_GATE_LIMIT_S (seconds) are the tests'.
set -euo pipefail

# shellcheck source=lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

[ $# = 0 ] || { echo "usage: bash ops/deploy-gate.sh" >&2; exit 2; }

ref=${GITHUB_REF:-}
sha=${GITHUB_SHA:-}
repo=${GITHUB_REPOSITORY:-}
tick=${DEPLOY_GATE_TICK:-30}
none_s=${DEPLOY_GATE_NONE_S:-180}
limit_s=${DEPLOY_GATE_LIMIT_S:-1800}

name=$(deploy_env_of "$ref")
region=$(env_region_of "$name")
[[ $sha =~ ^[0-9a-f]{40}$ ]] || die "GITHUB_SHA is not a commit's 40 hex digits"
[[ $repo =~ ^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$ ]] || die "GITHUB_REPOSITORY is not owner/name"
[ -n "${GITHUB_OUTPUT:-}" ] || die "GITHUB_OUTPUT is not set: this runs in a workflow's step alone"

# asked <path>: GitHub's answer, printed, from the first of up to 3 tries a tick apart that gh ends well; fails when none does
asked() {
  local n=1 out
  while :; do
    if out=$(gh api "$1"); then
      printf '%s\n' "$out"
      return 0
    fi
    [ "$n" -lt 3 ] || return 1
    echo "GitHub did not answer (try $n of 3, $(date '+%H:%M:%S'))" >&2
    n=$((n + 1))
    sleep "$tick"
  done
}

# main holds the commit: compared from main, it is main's tip ('identical') or an ancestor of it ('behind')
body=$(asked "repos/$repo/compare/main...$sha") || die "GitHub did not answer whether main holds $sha"
status=$(jq -r '.status // empty' <<<"$body" 2>/dev/null) || status=''
case $status in
  identical | behind) ;;
  *) die "main does not hold $sha (GitHub's comparison says '$status'): only a commit of main is deployed" ;;
esac
echo "ok   main holds $sha"

# runs_say <the answer>: red, green, wait or none, over ci's runs of this commit; anything else when it cannot be read
runs_say() {
  jq -r --arg sha "$sha" '
    if (.total_count | type) != "number" or (.workflow_runs | type) != "array" or .total_count > (.workflow_runs | length)
    then "unread"
    else [.workflow_runs[] | select(.head_sha == $sha and (.event == "push" or .event == "workflow_dispatch"))] as $r
      | if any($r[]; .status == "completed" and (.conclusion == "failure" or .conclusion == "timed_out" or .conclusion == "startup_failure")) then "red"
        elif any($r[]; .status == "completed" and .conclusion == "success") then "green"
        elif ($r | length) > 0 then "wait"
        else "none" end
    end' <<<"$1" 2>/dev/null || echo unread
}

started=$SECONDS
end=$(($(date +%s) + limit_s))
echo "ci on $sha is waited for at most $((limit_s / 60)) minutes, until $(date -d "@$end" '+%H:%M:%S %Z' 2>/dev/null || date -r "$end" '+%H:%M:%S %Z')"
while :; do
  body=$(asked "repos/$repo/actions/workflows/ci.yml/runs?head_sha=$sha&per_page=100") || die "GitHub did not answer with ci's runs of $sha"
  say=$(runs_say "$body")
  case $say in
    green) break ;;
    red) die "ci is red on $sha: a red commit is not deployed; fix forward" ;;
    wait) ;;
    none)
      [ $((SECONDS - started)) -lt "$none_s" ] || die "no run of ci is listed for $sha: press ci on main, then deploy on deploy/$name"
      ;;
    *) die "ci's runs of $sha could not be read from GitHub's answer" ;;
  esac
  [ $((SECONDS - started)) -lt "$limit_s" ] || die "ci is not green on $sha after $((limit_s / 60)) minutes: press deploy on deploy/$name once it is"
  echo "waiting for ci on ${sha:0:7}: $([ "$say" = none ] && echo "no run listed yet" || echo "not ended green yet") ($(date '+%H:%M:%S'))"
  sleep "$tick"
done
echo "ok   ci is green on $sha"

printf 'env=%s\nregion=%s\n' "$name" "$region" >>"$GITHUB_OUTPUT"
echo "ok   deploying to $name in $region"
