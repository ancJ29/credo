# ops
Stack: bash 3.2 and Ubuntu's, plus hand-written CloudFormation YAML · Gate: rows 3 to 5 of [the gate](../CLAUDE.md#the-gate) (ShellCheck, cfn-lint, `bash ops/test.sh`), which CI's job `ops` runs; `pnpm check` runs `ops/gate.sh` from this folder and reads none of the rest · Ship: a push of `deploy/<env>`, or a press of `deploy` on it, passes the gate, wakes the box, then runs the release, the app's ship and the check in the job `deploy` of `deploy.yml`

What a person or CI runs against fjord and the hosting account. Not product code.

## What belongs here, and what does not

- **OP1. A step is here when it is a CLI call on an environment, the box or a hosting account** (`aws`, `ssh`, `gh`, `wrangler`), or a template. A step that must run the product's own code is a `scripts/` command, called through `ops/lib.sh`'s `ridge_cli`. A walk is `walk/run.sh`'s. A piece's `one-off/` calls a script here, never copies one ([the full run](README.md#the-full-run)).
- **OP2. A script a person runs has a row in `ops/README.md`'s table** and its steps in the runbook. The filters a workflow calls (`ops/walks-digest.sh`) have none; `ops/test.sh` holds them.

## The file to copy

- **A script that acts on an environment:** `ops/keys.sh`, on `ops/lib.sh`'s `log_start`, `step`, `ok` and `die`; for the verdict, `ops/check.sh`'s last line.
- **A script a person runs on this Mac, no environment:** `ops/pages-preview.sh`, with its own `refuse` and `say`.
- **A filter, no log:** `ops/walks-digest.sh`.
- **A wrapper that runs another command with a log, a beat and one exit line:** `ops/logged.sh`, on `lib.sh`'s `log_start` and `on_exit`; its reader is `ops/watch-log.sh`, and its tests are `ops/logged-test.sh`, which `ops/test.sh` runs ([the logged runner](README.md#the-logged-runner)).
- **A one-off the human runs (in the credo root's `one-off/`, outside git):** copied from `ops/one-off-template.sh`, which holds the gate lock under the script's own `ONE_OFF_ID` through `lib.sh`'s `one_off_lock`, released by its EXIT trap, never `exec`ing a command while it holds it; its cases are `ops/lock-test.sh`, which `ops/test.sh` runs ([the gate lock](../docs/conventions/qa.md#the-gate-lock)).

## This package's own rules

An `ops/` change needs the three gate rows, as [the ops job](README.md#the-ops-job) lists them.

- **OP3. `actionlint` is no gate row;** a workflow change is read with it by hand ([the walks plan](../docs/plans/2026-10-28-walks-share.md#the-upload-from-github-actions)). CI's pinned ShellCheck is the verdict, not yours.
- **OP4. A bad call exits 2:** `usage: ops/<name>.sh …` on stderr in every script that prints one (`logged.sh` and `watch-log.sh` also say `== refused: <why>` first), a refusal (OP6) in the hand-run ones. `gate.sh` is outside that rule: it prints `usage: bash ops/gate.sh [<pkg>]` and exits 2. Line 2 of a file is that usage.
- **OP5. A script that acts under the AWS session sources `lib.sh`, opens with `log_start <name> <env>` and calls `main_synced` in its first step**, so only reviewed scripts act. The log's name and closing `== exit <n>` are `lib.sh`'s ([the receipt](../docs/conventions/qa.md#the-log-is-the-receipt)).
- **OP6. A stop before the first act is, in a `lib.sh` script, `die`: `error:` on stderr, exit 1; in a hand-run script, `== refused: <why>` in the log, exit 2.** `root-password.sh` redefines `die` to say both and misreads where the first write was (open item 47 in [`docs/open-items.md`](../docs/open-items.md)), and `company-restore.sh` redefines it too, for a refusal before its first write; the next file copies `keys.sh`.
- **OP7. A run ends in a verdict.** A `lib.sh` script ends `== green` (`verdict`) or on a line naming what was done (`released <sha>`); a hand-run one ends `== verdict: green` or `red: <why>`, then `== done`. A long-lived runner ends `== verdict: the runner ended: <why>` then `== done` (`ops/check-queue.sh`), and a read-only mode (`--request`, `--status`) ends `== done` with no verdict, since it ran nothing. Two say `good`; the next file says `green`. A way back that a script tells a person to run is a case of `ops/test.sh`: the state it leaves, then that command.
- **OP8. A value that must not reach a log goes to `mask` as it is read;** the exit searches the log for it.
- **OP9. A script that calls `main_synced` also says its answer on production, in one call between `log_start` and `main_synced`:** `refuse_real <env> <why>` to stop on an environment not listed in `INVENTED_ENVS`, or `real_ok <env> <why>` to go on with a reason (both in `ops/lib.sh`). `ops/test.sh`'s section "every script that reaches an environment says what it does on production" holds it over the glob, so a script written later meets it; the answers are [on production](README.md#on-production).

## Non-obvious facts

- **`ops/gate.sh` is the one gate command:** every package's `check` script and the root's call it, it takes the gate lock and writes `logs/<stamp>-gate-<pkg>.log`, and `ops/test.sh`'s gate section holds its cases ([the gate](README.md#the-gate)).
- **`ops/check-queue.sh`'s runner runs outside the sandbox, with the human's rights, from a frozen copy of its own committed code, and a request is data, never a command:** `key=value` lines read with `read -r`, every value checked again by the runner, every command an array; its two items that reach GitHub, `candidate` and `screens-review` (`ops/candidate.sh`, run from the copy), push to the branches `candidate` and `screens/review` and no other; its cases are `ops/check-queue-test.sh`, which `ops/test.sh` runs ([the check queue](README.md#the-check-queue)).
- **`.prettierignore`'s `# the environments' infrastructure` entry (`ops/`) keeps the formatter off this folder;** only the three rows read it.
- **A script stops when its code differs from `origin/main`** (`main_synced`): a branch's edit runs only after it merges; the paths compared are in [before any step](README.md#before-any-step).
- **Each script's local port is its `*_PORT` default** (`grep -n '31[89][0-9]' ops/*.sh`), but for `ops/tunnel.sh`'s fixed `TUNNEL_PORT` (3192) and `ops/check.sh`'s added-box check on `LOCAL_PORT + 5` (3196, the root password's port too); the box port of `ops/company-restore.sh` (3182) is the box's, not this machine's. A new script takes a number none of them holds. 3190 and 3191 are also the activity log's local `dev-up.sh`, whose `dev-down.sh` frees them by force.
- **Open item 160 in [`docs/open-items.md`](../docs/open-items.md) asks a check to hold one `refuse()`, one log opener and one shebang;** until it does, OP6 and OP7 are per kind.

## Where the rest is

- The big picture: [`architecture.md`](../docs/architecture.md#at-a-glance).
- The cross-package rules: [`code.md`](../docs/conventions/code.md).
- The sibling to copy: [`scripts/CLAUDE.md`](../scripts/CLAUDE.md), the same jobs in the other language; its SC5 is OP4's.

Revised 2026-12-03, the human's words "all yes" to the week's review (OP7 says how a runner and a read-only mode end).
Revised 2026-12-24, the human's words "yes to both, as recommended" to the week's review (OP7, a way back a script names is tested, R19).
