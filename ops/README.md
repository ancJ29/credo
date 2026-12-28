# ops: the runbook

This page is for the operator who needs the reason behind a step, and for whoever works on the ops scripts. It assumes you type commands in a terminal. After it you can pick the right script for a job, run it in the right order, and read its log to know it worked.

Most scripts here act on [ridge](../docs/partners/words.md#ridge), our shared test copy of credo on AWS. Ridge is one [box](../docs/partners/words.md#box), a machine that holds companies, inside one [stack](../docs/partners/words.md#stack), everything one environment is made of, made and removed together. A push of the branch `deploy/ridge` ships, from [main](../docs/partners/words.md#main), the version of the code we have checked and rely on, the middle server ([BFF](../docs/partners/words.md#bff)) and the screens, and releases the storage service ([c-storage](../docs/partners/words.md#c-storage)), all by itself; a push of main deploys nothing; see [the deploy job](#the-deploy-job). Run every script from a [worktree](../docs/partners/words.md#worktree), a folder that holds one version of the code, at main. Work still waiting for review sits on [pre-merge](../docs/partners/words.md#pre-merge); the [gate](../docs/partners/words.md#gate) is one package's check, or every package's, that work must pass, and a [walk](../docs/partners/words.md#walk) is one person's day through the screens, which we judge yes or no on each screen.

Each script writes a log to the logs folder in the credo root, the folder that holds the bare clone, and the log's last line tells you whether it worked. The machine reads the log, so paste nothing. You will see:

```
== exit 0
```

A number other than 0 means it stopped. Read the lines above it, and start with any line that says RED.

If you only want to do a task and see what happens, [the operator guide](../docs/operator-guide.md) has the commands and the "you will see" line for each; this page is for why.

## At a glance

| You want | Run | Takes |
| --- | --- | --- |
| the network, once | `ops/stack.sh network` | about 5 minutes |
| GitHub's provider, once | `ops/stack.sh github` | about a minute |
| an environment's box and deploy role | `ops/stack.sh env <name>` | about 5 minutes |
| to see a change before it happens | add `--plan` to any of the above | about a minute |
| a release | push of `deploy/<env>`, or a press of `deploy` on it ([the deploy job](#the-deploy-job)) | under 10 minutes |
| a release, when GitHub Actions is down | `ops/release.sh <env> [<sha>]` | about 4 minutes |
| the BFF and the UI, when GitHub Actions is down or a key changed on the box | `ops/app.sh <env> [<sha>]` ([the app](#the-app)) | about 5 minutes by hand, 2 in the job |
| one of the four keys replaced (the front door's, the store's internal key or super-admin key, the back end's own service key) | `ops/keys.sh <env> <key>` ([the keys](#the-keys)) | under a minute; the front door's about 5 minutes |
| the operator and their join link on ridge | `ops/operator.sh ridge [--replace] [<name>]` ([the operator](#the-operator)) | about a minute |
| the plain key, which lets a call to the back end go plain JSON where the body encoding is on (shown on your terminal once) | `ops/plain-key.sh <env>` ([the plain key](#the-plain-key)) | under a minute |
| an environment of `INVENTED_ENVS` destroyed, from your terminal | `ops/destroy.sh <env>`, then type its name ([ridge down and back](#ridge-down-and-back)) | about 5 minutes |
| an environment of `INVENTED_ENVS` made again from `main`, and `deploy.yml` turned on (with `CREDO_DOMAIN`, `CREDO_CERTIFICATE_ARN` and the two Slack IDs in the environment where it had a domain and a channel; a new box stops at the check until its photo store's file is written) | `ops/remake.sh <env>`, then `ops/operator.sh <env>` ([ridge down and back](#ridge-down-and-back), [the photo store's file](#the-photo-stores-file)) | about 15 minutes |
| the delivery photos' bucket and its key put on an environment's box (it asks four values and shows none) | `ops/photo-store.sh <env>` ([the photo store's file](#the-photo-stores-file)) | under a minute |
| ridge's box put to sleep or woken at any hour, by hand | `ops/night.sh ridge stop`, then `ops/night.sh ridge start` ([ridge asleep at night](#ridge-asleep-at-night)) | about 2 minutes each |
| the nightly sleep switched on or off for ridge (22:00 to 9:00 +07) | `ops/stack.sh env ridge --night on` (or `off`), then a release ([ridge asleep at night](#ridge-asleep-at-night)) | about 5 minutes, then a press of `deploy` |
| a demo copy's root, given a new password | `ops/root-password.sh ridge <code>…` ([the root password](#the-demo-copies-root-password)) | about a minute, plus the typing |
| the password of the walks page and the docs site, set or changed (run in `pre-merge`'s worktree; it writes only `ops/site-password.sha256`, which the machine then commits there, checks, moves `main` over and hands you the push for; the push publishes the two pages and runs no app checks) | `cd <the credo root>/pre-merge && bash ops/site-password.sh` ([the site's password](#the-sites-password)) | under a minute, plus the typing |
| your own preview of a walks page built here | `ops/walks-preview.sh [<built folder>]` ([previews](#previews-on-cloudflare-pages)) | about 2 minutes |
| your own preview of a committed folder (such as the app frame's mock) | `ops/pages-preview.sh --worktree … --sub … --branch …` ([previews](#previews-on-cloudflare-pages)) | about 2 minutes |
| every commit bound for `main` checked on GitHub: the whole of `ci` and the day's final walk, all twelve walks, the bases Linux's | the check queue's `candidate` item, asked by a session: the runner pushes the commit to GitHub's branch `candidate`, which starts `.github/workflows/walk.yml`, presses `ci` there and reads both ([the check queue](#the-check-queue)) | about 16 to 25 minutes on GitHub's clock, none of this Mac's |
| a piece's full run of the walks: retired on the Mac, its run 1 refuses; the day's walk and every base change are the `walk` workflow's (the row above) | `ops/full-run.sh --worktree … --branch … --walks …` ([the full run](#the-full-run)) | refuses at run 1 |
| a piece's fake look in the middle of the day: each walk's fake pass and its tests, never a verdict; on the Mac no picture is read against a base ([the fake look](#the-fake-look)) | `bash <the piece's worktree>/walk/run.sh <walks…> --fake-look` ([the fake look](#the-fake-look)) | about 4 minutes for all twelve walks |
| one failed test of a walk run again, never the verdict: on the fake alone, or on every pass (compared only with the walk's own passes) | `bash <the piece's worktree>/walk/run.sh <one walk> --only '<test title>' [--fake-look]` ([the fake look](#the-fake-look)) | about 1 minute on the fake, about 3 on every pass, for one piece-2 test |
| one failed test of a walk run again on GitHub's runners, never the verdict: the red verdict's last lines are ready `Walk-only:` lines (also `only.txt` in the `walk-verdict` artifact); the session puts them in an empty commit's message on the tip, and `candidate` on that commit walks only those tests on their three passes (a part: `ci` is not started, and its verdict says `lands: no`) | the check queue's `candidate` item; its last lines are `== only: …` and `== done`, and no base is written ([the walk's header](../walk/run.sh)) | about 8 minutes on GitHub's clock and about 14 runner minutes for one test |
| ridge's acts on one page of copy-and-paste blocks: deploy, check, down, back, the operator, the demo copies | [the operator guide](../docs/operator-guide.md), which draws on this runbook | the page's own, per act |
| a copy of the app on this Mac that stays up between commands | [the quick start](../docs/quick-start.md), which holds the five commands, what each prints and which two print a password | the build, then seconds |
| a partner's returned words read in and landed on `pre-merge`, one paste | `ops/words-in.sh <returned file> p1` ([the section](#a-partners-returned-words), which also holds making the file to send) | about 2 minutes, plus the question |
| a package's gate (typecheck, eslint, prettier, tests, knip), or the whole repository's | `pnpm --filter @credo/<pkg> check`, or `pnpm check` for every package `pnpm-workspace.yaml` lists; each runs `ops/gate.sh`, which waits for the load and the gate lock and writes `logs/<stamp>-gate-<pkg>.log` ending `== exit <code>` (each Go service's own gate is `make check` in `services/<name>/`) | about 30 seconds a package, about 6 minutes for all |
| any long command run for the machine, with a log, a beat every 30 seconds and one exit line | `bash /abs/ops/logged.sh --name <stem> --expect <minutes> [--quiet <minutes>] [--dir <worktree>] -- <command…>` ([the logged runner](#the-logged-runner)) | the command's own, plus nothing |
| a check from the menu (a package's gate, the whole gate, the pins, `ops/test.sh`, a Go service's `make check`, a walk's failed tests, `candidate`) asked for by a session and read from its verdict, with no command handed for each | the human starts the runner once: `cd <credo root>/pre-merge && bash <credo root>/pre-merge/ops/check-queue.sh`; the session queues and reads with `check-queue.sh --request`, `--wait`, `--status`, `--lands` ([the check queue](#the-check-queue)) | the runner lives at most 16 hours; a gate as its own, with the wait for the locks |
| a log read from another place, only the lines that change the next action | `ops/watch-log.sh (<log> \| --name <stem> [--dir <logs folder>]) [--silence <seconds>]` ([the logged runner](#the-logged-runner)) | until the log's `== exit` line |
| to check an environment | `ops/check.sh <env> [--reads-only]` ([on production](#on-production)) | about 3 minutes |
| pictures of a legacy app's screens, for setting beside the walks' | `ops/legacy-capture.sh --url <address> --screens <file> --tunnel-seed-from <file>`, in your terminal ([the legacy capture](#the-legacy-capture)) | about 1 to 3 minutes |
| to read ridge's c-storage from this Mac, with Bruno or curl | `ops/tunnel.sh ridge` ([the tunnel](#the-tunnel)) | until Ctrl-C, an hour at most |
| the records back from the copy, to a new file, or onto the live one | `ops/restore.sh <env> [--at <time>] [--onto-live | --onto-blank] [--box <name>]` ([restoring the records](#restoring-the-records)) | about a minute |
| one company back to a moment (the newest copy, or `--at <time>`), alone, on any environment | `ops/company-restore.sh <env> <code> [--at <time>]` ([restoring the records](#restoring-the-records)) | about two minutes |
| the alarms and their Slack channel | your Slack steps, then `ops/stack.sh env ridge` with the two IDs ([the watch](#the-watch)) | about 5 minutes, plus the Slack steps |
| the crash and reboot drill | `ops/drill.sh <env>`, then `ops/check.sh <env>` | about 5 minutes |

A new environment from nothing, step by step: [make a new environment](../docs/partners/new-environment.md); this runbook holds the reasons.

## Before any step

Use this when you are about to run any script here: it lists what to hold first, so the script does not stop.

1. Work in a clean worktree at `main`. Each script fetches `origin/main` itself and stops when any file under
   the paths `ci.yml` checks, or the root `.gitignore`, differs from it (`ops/lib.sh`'s `ops_match_main`; an
   untracked file there counts), so only reviewed scripts act under your AWS session.
2. Hold an AWS session for the account, in the terminal you run the script from.
   - The Region is `ops/lib.sh`'s `CREDO_REGION`, `ap-southeast-5` unless `CREDO_REGION` is set in your shell
     (never set it for a run on ridge); the script stops if the account has it disabled.
3. Have `jq`, `ssh`, and `gh` logged in with rights on the repository (`stack.sh env` needs them).
   - `check.sh` also needs Bruno CLI 4.2.0: `npm install -g --ignore-scripts @usebruno/cli@4.2.0`.
4. With ridge's night on, between 22:00 and 9:00 (+07) its box sleeps, and every script here that reaches the box
   (`release.sh`, `app.sh`, `check.sh`, `keys.sh`, `root-password.sh`, `tunnel.sh`,
   `drill.sh`, `restore.sh`, `company-restore.sh`, `operator.sh`) reads it only as "the box does not answer through
   the endpoint". Run `ops/night.sh ridge start` first ([ridge asleep at night](#ridge-asleep-at-night)); only the
   deploy job does it by itself.

## On production

Use this when an environment might hold a real company's records: it says which scripts may touch it and what each refuses.

Production is every environment not listed in `INVENTED_ENVS` in `ops/lib.sh`, today `ridge` and `fjord`:
a script knows an environment only by its name, so any other name (a taiga, a crest, the production
stack, whatever its plan calls it) may hold a real company's records. The network and GitHub stacks
sit under every environment, production's included. Each script that reaches an environment says its
answer first, in its first step: `refuse_real` stops it with the script's own words, `real_ok` prints
one `ok   <env> may hold real data; this script is safe there: <why>` line. `ops/test.sh` holds that
every such script calls exactly one of the two (the section "every script that reaches an environment
says what it does on production"), so a new script meets the same rule. The production plan must never
give its stack a name of that list.

Production takes only a commit that an environment of `INVENTED_ENVS` already runs: each is asked in its own
Region, and none running it, or none readable, refuses the release (`ops/lib.sh`'s `real_release_guard`).

Every deployed environment, ridge included, has the body encoding `on`: `ops/lib.sh`'s `body_encoding_of` ignores the
environment's name. `app.sh` and `keys.sh` write it into the function's `BODY_ENCODING` and, by `app.sh`, into the
`index.html` it sends. A `BODY_ENCODING=on` or `off` in the run's own environment wins, for one deploy (readable calls
in devtools); `check.sh` reads the function's value back against its own `body_encoding_of` and is red on an `off`
until a plain deploy puts `on` back, unless the check is run with the same `BODY_ENCODING`. What the encoding is:
[the BFF's memo](../docs/memo/bff.md#on-every-deployed-environment-every-call-is-one-sealed-post-and-a-plain-call-is-refused).

`app.sh` and `keys.sh` also write the environment's own name, the first argument they were run with (`ridge`), into the function's `ENV_NAME`, the first part of every photo's key (`<env>/<tenant-code>/<type-of-photo>/<date>/<photo-name>.<ext>`); the Lambda refuses to start without it, and `check.sh` is red where the function lacks it. With it the function holds ten variables, thirteen with the photo store's three.

| Script | On production | Why |
| --- | --- | --- |
| `ops/stack.sh` | works | a change set is shown first, and a removal or replacement is refused unless named; the network and GitHub stacks sit under every environment |
| `ops/release.sh` | works | it ships main's commits alone, never backwards, above the box's floor |
| `ops/app.sh` | works | it ships main's commits alone, never backwards, and changes nothing else |
| `ops/keys.sh` | works | it replaces one key and reads the old value back refused, and changes nothing else |
| `ops/operator.sh` | works | production's first operator comes from it, and it refuses GitHub's job |
| `ops/plain-key.sh` | works, reads only | it reads one key from the box and writes nothing; the key is shown on the terminal once and is in no log, and it refuses GitHub's job and a run without a terminal |
| `ops/check.sh` | works, reads only | no key off the box, none of the function's keys read (only its variables' names and two non-secret values), no Bruno file, no collection, no client made or swept; every AWS read, the box's facts, `/health`, the copy's status (read on the box; its key stays there) and the bucket's listing, layer four's reads and the six reads that need no client stay |
| `ops/restore.sh` | works, to a new file | by default it writes a new file beside the live one and touches nothing live; `--onto-live` is refused there |
| `ops/fire-alarm.sh` | works | it writes one test line to a log stream of its own in the matching group and reads the alarm's own history; it changes nothing else (the alarm rings and its message reaches the channel) |
| `ops/company-restore.sh` | works | it writes only the named company's records, after its code is typed; it refuses GitHub's job and a run with no terminal; its proof reads and writes nothing |
| `ops/drill.sh` | refuses | it kills the store and reboots the box; an invented environment's drill proves the same template and unit |
| `ops/tunnel.sh` | refuses | another stack's admin keys would land on this disk, and the collection would write test records into it |
| `ops/root-password.sh` | refuses | a client's own stack is the console's; a terminal path to a client's root password does not exist (open item 132) |
| `ops/destroy.sh` | refuses | it deletes by name in an account that holds other stacks, a client's among them; it destroys an environment of `INVENTED_ENVS` alone |
| `ops/remake.sh` | refuses | it makes the stack, ships and turns `deploy.yml` on for an environment of `INVENTED_ENVS` alone |
| `ops/photo-store.sh` | works | it writes one file on the box from what you type, reads it back and asks the bucket twice; nothing typed is in the log, and it refuses a run with no terminal |
| `ops/night.sh` | works | `start` anywhere; `stop` is refused, box by box, while the box's records hold a company, one being deleted or a waiting sign-up (read on the box, no key leaving it), so only a real environment's empty box (production before its first client) is parked by it |

`ops/walks-preview.sh` and `ops/pages-preview.sh` are not credo's environment: they send a folder to
Cloudflare Pages and refuse that service's own production branch. `ops/legacy-capture.sh` writes
nothing to the legacy app ([the legacy capture](#the-legacy-capture)). On a real environment `real_ok` also refuses `RIDGE_SCRIPTS_DIR` and `OPS_TEST_NO_TTY`, the
tests' two switches, so the code run there is the reviewed tree's.

`ops/check.sh <env> --reads-only` gives ridge the production run, which is the way to rehearse it
there; the flag can only narrow, and the deploy job's check on ridge passes none. A save is proved
by ridge's full check, on the same commit, before a production check reads.

## Bootstrap, once, in this order

Use this when you set credo up on a new AWS account: it gives the order of the first stacks, each made once.
Every command of it, with what you will see, for a new environment: [make a new environment](../docs/partners/new-environment.md).

Plan steps 9 to 11. Each stack is made from the template in `origin/main`, never from your
working copy.

1. `ops/stack.sh network`. Read the log for the stack made, its outputs and `internet gateways on
   the VPC: 0`.
2. `ops/stack.sh github`.
   - The log says "found already there" when the account has the provider: no stack is made, and
     that is the answer.
3. `ops/stack.sh env ridge`, on the day the first deploy is merged.
   - A run ends on `ok   no key in this log` or on a `RED` line. `RED  the box's private address is in
     this log` is not a key: redact it in this log, nothing is replaced ([the check](#the-check)).
   - The log reads the box over the tunnel (arm64, swap on, the SSM agent stopped), then GitHub's
     environment admitting `main` alone, and its secret `AWS_ROLE_ARN`.
   - A stack that stays in `ROLLBACK_COMPLETE` (its creation did not complete and was rolled back, so
     it holds nothing) is deleted by hand in the console before the script is run again; the script
     stops and says so. A rolled-back creation's box is terminated, and `DeleteOnTermination: false`
     (`ops/env.yml`'s `Box`, its root disk) leaves its empty root disk behind as an `available` volume, a few cents a
     month: remove it. *Reasoned, not seen:* CloudFormation's deletion of the instance terminates it,
     so EC2's attribute governs (high confidence, never tried).

## A change to a template

Use this when a stack's template has changed: it reads each change before it is applied, then applies it.

1. Merge the change into `main` after its review.
2. `ops/stack.sh <network | github | env name> --plan`: read each change. On a stack not yet made
   the plan changes nothing either: it deletes the empty stack CloudFormation keeps for the change
   set, so the next run is a creation.
   - A stack left in `REVIEW_IN_PROGRESS` by a failed or interrupted creation is created again, with
     fresh parameters.
   - An update keeps the stack's `Repository` and stops if your clone's `origin` is another
     repository, such as a fork.
   - **GitHub's subject prefix ... but the stack's SubjectPrefix is ...:** one of two causes. Your
     clone is a fork's (its ids differ): run from a clone of the stack's repository. Or the
     repository's OIDC subject setting changed on GitHub (the immutable subject switched on or off,
     or the repository deleted and made again): the role's trust is not moved by a plain update;
     see [the trust in the plan](../docs/plans/2026-10-28-ridge.md#deploys-from-github-actions).
   - A `--plan` the guard refuses prints `REFUSED` and one line per change, deletes the change set and
     changes nothing (exit 1). A `replacement=Conditional` line is the property's class, taken from
     `RequiresRecreation`, not a verdict on this change: read AWS's update behaviour for that property,
     and see `docs/plans/2026-11-08-backup-policy-conditional-memo.md`. Naming the resource with
     `--take <id>` passes the guard; do it only deliberately.
   - `env` reads the deploy role's subject from GitHub (`gh api repos/<owner>/<name>/actions/oidc/customization/sub`),
     prints it as `subject prefix:` in the log, and keeps the stack's. It stops if GitHub's differs
     from the stack's, if the settings use custom claim keys, or if it cannot read them.
3. Run it again without `--plan`. CloudFormation takes a template body of at most 51,200 bytes; `ops/test.sh` holds each
   template under it (so the `ops` job is red first) and `stack.sh` refuses a longer one by name before the change set.
   The way past it is a shorter template (a long comment moves to this page, see "The template's long notes"), never a
   body sent another way.
   - **REFUSED:** the change set removes or replaces something and nothing changed. If the plan's
     step names that change on purpose, run again with `--take <LogicalId>`; otherwise change the
     template. `--take Box` leaves the old box running with the records' live file while the
     new box comes up empty: read [Reading what the fence kept](#reading-what-the-fence-kept) first.
   - **no changes:** the stack already matches the template.

### The template's long notes

What `ops/env.yml`'s comments said before the template was cut under CloudFormation's 51,200-byte limit; each is a note on the resource named, moved here whole.

- **The box and its records.** No key pair (each run pushes a key of its own through Instance Connect), no public address, IMDSv2 alone. The instance role (BoxProfile) lets the box put, get and list its own copy in CopyBucket and nothing else. IamInstanceProfile is not create-only on an instance, so adding it modifies the box in place; every create-only property below stays as it was (the guard in ops/test.sh pins the property names and the first-boot script), since one change there replaces the box and its records stay behind on the old one. The records are one SQLite file; its disk is RecordsVolume, attached below, and CopyBucket holds the copy. The box's root disk holds nothing of the records once the release has moved the file. Retain on a stack delete and on a replacement; DeleteOnTermination false on the root disk for a termination outside CloudFormation, which neither attribute reaches. DeletionPolicy is RetainExceptOnCreate, not Retain: plain Retain also keeps a box whose creation rolled back, outside the stack, holding the subnet and the group the stack's delete must then remove (a DELETE_FAILED stack and a box nobody sees). A rollback of the creation deletes a box that never served; every other act retains. Not Snapshot: an instance is not a type that can snapshot, and the UpdateReplacePolicy page documents that CloudFormation then reverts to Delete.
- **The BFF's group.** The function's side of the hop to the box: c-storage's port and the activity log's writing port on the box's group, and https out (tcp 443 to 0.0.0.0/0, the watch's way to S3: the subnet's only route out is S3's gateway endpoint), and nothing else; `ops/check.sh` reads exactly these three rules and no ingress. Naming an egress rule here removes the default allow-all rule. The rules are inline because BoxGroup holds no rule that names this group (BoxFromBff and BoxFromBffActivity are their own resources), so the two groups do not depend on each other. Adding the second rule is expected to update this group in place; the change set is read before it is run, and stack.sh refuses a replacement.
- **The distribution.** CloudFront's own name and certificate, or with a Domain every name under it (*.<Domain>) under CertificateArn, SNI only. The files come from the bucket, under the managed CachingOptimized policy (658327ea-f89d-4fab-a63d-7e88639e58f6); /api/* goes to the HTTP API under CachingDisabled (4135ea2d-6df8-44a3-9df3-4b5a84be39ad), with every viewer header but Host (AllViewerExceptHostHeader, b689b0a8-53d0-40ab-baf2-68738e2966ac). No custom error responses: they apply to the whole distribution.
- **The deploy role's VPC keys.** ForAllValues passes a request whose lists are absent or empty, so the role could detach the function from the VPC. Both keys must be present: every settings change from ops/app.sh sends the VPC settings. AWS's Lambda guide, "Using IAM condition keys for VPC settings", denies a function without a VPC the same way, by Null on the keys.

### The comments moved from `ops/env.yml` (2026-12-22)

Each is a comment of the template, moved whole, under the resource it stood in (its first key after it).

- **BoxGroup, before `Box`.** No key pair, no public address, IMDSv2 alone; the instance role reaches only its own copy. Create-only properties stay as they are (ops/test.sh pins them): a change there replaces the box. Retained on a stack delete and a replacement: why, in ops/README.md, "The template's long notes".
- **Box, before `CopyBucket`.** The copy of the records, one path a box (Box/records). Kept on a stack delete and a replacement; public access blocked; copies expire after thirty days by this rule, Litestream's own deleting off.
- **BoxProfile, before `RecordsVolume`.** The records' own disk, in the box's zone. Kept on a stack delete (a snapshot is taken) and on a replacement. A disk attached after launch is kept when the instance terminates unless its attachment says otherwise; the attachment below does not.
- **BffGroup, before `GroupDescription`.** The text is no longer the whole truth (the group also sends to the activity log's port) and stays as it is: a change to GroupDescription replaces the group, and with it the function's network interface.
- **BffRole, before `Bff`.** The code is a stub that answers 503 until the first deploy (ops/app.sh), and the function has no Environment: the deploy sets its variables from the box's files, so no key is in the template, the change set or git. An update of this resource may put the stub or an empty environment back; the next deploy sets them again.
- **Bff, before `WatchRole`.** The watch (ops/README.md, "The watch"): the back end's own function is handed a `watch` event every 10 minutes (9:00 to 21:50 +07 with the night on, so a sleeping box raises nothing) and reads the copy's two folders of daily full copies, the records disk and the system disk (bff/src/watch.ts). The box reaches neither CloudWatch nor Slack; this function reaches the box and S3's free door. No retry: the next run is ten minutes away, and a late retry would stand for a watch that did not run.
- **WatchSchedule, before `Api`.** Payload 2.0, the one catch-all route, the one stage, throttled: 25 a second, bursts of 100. The API's own address answers only a call that carries the front door's key (the origin's header below), which the BFF checks first; the throttle bounds the rest. The stage's access log is ApiLogs (AccessLogSettings below); the function's own log is BffLogs.
- **UiBucketPolicy, before `UiRewrite`.** A path whose last segment has no dot is a page of the app: it is served as /index.html. A file is itself. The query string is kept. Only the files' behaviour carries it, so the BFF's own 404 under /api/ stays a 404 (error pages would turn it into the app's page, with 200). On a host whose first label is `app` or `www` (LANDING_LABELS of shared/src/landing.ts, which this code repeats: a function imports nothing), / is the landing page in Vietnamese and /en and /en/ the same in English; no slug of a later page is read here yet. Any other host is the app's.
- **Distribution, before `DeployRole`.** What GitHub's runs for this environment may do, and nothing else: no change to any stack, no IAM, no CloudFront write (one read of its own distribution), nothing on the network stack or any other environment's box. The BFF's code, and its settings held to ridge's subnet and the BFF's group; the UI's bucket, to put and list (no delete).
- **DeployRole, before `- Sid`.** Any instance of this environment, by the Env tag its stack puts on every box, so a box added needs no change here. The key push has no subnet condition (the service reference lists the instance's tag keys and ec2:osuser alone), so the tag is what holds it to this environment's boxes.
- **DeployRole, before `- Sid`.** A push that finds the box asleep starts it before it releases (ops/night.sh ridge start, the deploy job's first act on the box): this one action, on this environment's boxes by the same tag, and no stop.
- **DeployRole, before `- Sid`.** The shared endpoint, to an address in this environment's subnet on port 22 alone, which every box of the environment sits in: it never reaches another environment's or a client's box.
- **DeployRole, before `- Sid`.** The BFF, and no other function: its code, its settings (its variables are set at each deploy), and the read of both. The VPC keys hold a settings change to ridge's subnet and the BFF's group.
- **Alerts, before `BffCallErrorsFilter`.** A deployed page's calls are sealed in a 200 (docs/README.md, "where the system answers faster than any file"), so the door's own 5xx hides a store that stopped, a full disk or a list that cannot be read: those are a 503 or a 500 inside it. The back end's own "request completed" line (Fastify's, one a call) holds the status the call answered with, in `res.statusCode`; the filter counts the lines at 500 or above, and the alarm reads that count. The line holds no name, no code and no person (its `company` is a minted id), and the alarm sends its own text. The door's own 5xx loses nothing: its causes are AlarmErrors (the function ended in an error) and AlarmRefusals (the function turned a request away). ops/test.sh holds the words to what the back end writes. No calls is no failure: missing data does not breach.
- **AlarmCalls, before `ApiGateFilter`.** The front gate turns calls away when too many come at once (ApiStage's throttle): the access log's status is 429, a call the back end never saw, so no other alarm counts it. The access log writes the status as a string (ApiStage's Format).
- **AlarmGate, before `WatchFaultFilter`.** The watch's own lines (bff/src/watch.ts; ops/test.sh holds these words to the back end's): `watch fault`, one a fault, and `watch`, one a run, faults or none. A fault in ten minutes raises AlarmWatch; no run in thirty raises AlarmWatchSilent, since a watch that does not run says nothing. With the night on (HasNight) the schedule is silent from 22:00 to 9:00, so the silence is not read as down.
- **AlarmBox, before `BffLostEntryFilter`.** A change whose entry the log did not take stands (the decision of 2026-11-10) and the back end says so in one warning line in its own log. The filter counts those lines, both of app.ts's `audit entry lost` messages (the write failed or timed out; the log is not configured), by the line's `msg` and not by a word another line could hold; ops/test.sh holds these words to the words bff/src/app.ts logs. No lost entry is no failure: missing data does not breach.
- **AlarmLostEntry, before `BffSignUpFilter`.** A company asks to start: the sign-up route writes one fixed line once a request is saved (bff/src/sign-up-log.ts: no name, no code, no phone), and the filter counts it by its `msg`; ops/test.sh holds these words to the back end's. The alarm sends its own text, so it holds nothing of the company, and no "return to normal": one message when a minute with a request follows a minute with none, a second company within the minutes after it raising no second message.
- **RecordsVolumeId, before `Fn`.** One id, one address and one records disk for each box added, named for it (MoreBoxb2Id, MoreBoxb2Address, MoreRecordsVolumeb2Id); the scripts read a box's by its name. None, for the word none.
- **RecordsVolumeId, before `NightStop`.** on or off: the release switches the box's stop timer on or off by it (ops/release.sh), so a push that lands before the stack run ships the timer off, and no box stops with nothing to start it.

## The first deploy was refused at the role

Use this when the first deploy stops at the role with "Not authorized": it fixes the trust and lists the steps in order.

GitHub issues this repository the immutable subject (the owner and the repository each followed by
`@<id>`), so a trust built from the name alone refuses every deploy ("Not authorized to perform
sts:AssumeRoleWithWebIdentity"). The template now takes the prefix from GitHub. In this order:

1. This change merges into `main`, and `main` and `deploy/ridge` are pushed. That push's `deploy` is red at "Take the deploy
   role" unless step 2 lands first: the trust in AWS is still the old one, and the step retries for
   a while.
2. Run `ops/stack.sh env ridge --plan`; read the one line
   `Modify DeployRole (AWS::IAM::Role) replacement=False` and the `subject prefix:` line (the ids).
   Then run `ops/stack.sh env ridge`.
3. Re-run the `deploy` run of the push that brought this fix, not the older failed run: it deploys
   `main`'s tip, so one re-run is enough (`gh run rerun <id> --failed`). If step 2 landed before
   that job's role step stopped retrying, the job is green and nothing is re-run. The job compares the deployed paths
   with its own commit, so the re-run is valid.

## A release by hand

Use this when GitHub Actions is down and a release must still go out: it ships one commit of main from your terminal.

Only while GitHub Actions is down: its concurrency group cannot see a run made here.

1. `ops/release.sh ridge` for `main`'s tip, or `ops/release.sh ridge <sha>`.
   - **is not a commit of main:** the sha is refused; use one `main` holds.
   - **superseded: ridge runs <sha>:** green, nothing sent. ridge never moves backwards, so a sha
     behind what runs is not released. To go back, revert the commit on `main` and release that.
   - **below the floor:** the box has too little free disk, memory or swap; free it before releasing. Disk and swap stop the release at once; memory is read again every `FLOOR_WAIT_PAUSE` seconds, `FLOOR_WAIT_TRIES` times at most (a box just woken may still be settling) and, never enough, the log names the box's eight largest programs (names and MiB, never their arguments) before it stops.
   - **release of <sha> failed: the new binary is installed, c-storage did not name it:** read the
     journal lines the log prints (20 of them), then revert the bad commit on `main` and release `main`'s tip
     to put the last good tree back.
   - **the activity log's half stopped:** the message begins `c-storage <sha> is released and runs; the
     activity log's half stopped` and names the step: its gate or build failed (by hand the release
     builds it with `make check` then `make dist`; the job hands it the binary it built, and a job that
     names none is refused), the binary arrived with a different checksum than was sent, the key could not
     be made, the unit could not be installed or started, or the log did not name <sha> on its `/health`.
     c-storage is as it was; read the journal lines the log prints, fix forward, and release again. The
     log's write key is made by the first release and never rewritten by a later one.
   - **the log's folder holds no `audit-backbone.db` and the bucket holds its copy:** the release exits 4 and starts nothing, since a fresh
     start would copy an empty file over the real one; run `ops/restore.sh <env> --log --onto-blank` ([the log's restore](#restoring-the-records)),
     then release again.
   - **the night stop's half stopped:** the message begins `c-storage <sha> and the activity log are released and
     run; the night stop's half stopped, and both are as they were` and names the step: the script, service or timer
     could not be sent or installed, or the timer does not read as the stack's `NightStop` output wants. c-storage and
     the log run as they were; read the line, fix forward, and release again.
2. Read the log's last lines: `released <sha>`, printed only after c-storage, the activity log and the night stop's
   timer all read as wanted. Without `--box`, the run then releases each box added, each in its own run and log; a
   failure there ends the home run red (`the release of box <name> failed: its own log says why`).

c-storage listens on the box's private address, the stack's `BoxAddress`, and on no other interface.
Each release writes `/etc/c-storage/listen.env` from it and the unit reads that file. The first
release that carries this change reads `/health` on that address before sending anything, which the
old loopback listener does not answer: the log then finds no running commit, and the release goes on
(the same as a first release). The check, the drill and the tunnel read the same address.
3. `ops/check.sh ridge`.

## The deploy job

Use this when you want to deploy, or to know why a deploy stopped.

Each environment is deployed from its own branch, `deploy/<env>`; a push of `main` checks and publishes the docs and
deploys nothing. The environments are `DEPLOY_ENVS` in `ops/lib.sh` (today `ridge` and `fjord`), and a GitHub ruleset on `deploy/*` (`ops/deploy-ruleset.json`)
is what lets the repository's admin alone create, move, delete or rewrite those branches. To send `main`'s tip to ridge:

```sh
git fetch origin && git push origin origin/main:refs/heads/deploy/ridge
```

Never with `--force`: git then refuses to move the branch backwards. To deploy the commit the branch already holds
again, press **Run workflow** on the workflow `deploy` with `deploy/ridge` chosen (`gh workflow run deploy.yml --ref
deploy/ridge`); a press on any other branch is refused.

The job `gate` runs first, with no environment and no role (`ops/deploy-gate.sh`). It refuses a ref that is not
`deploy/<name>`, a name `DEPLOY_ENVS` does not list or `ENV_REGIONS` gives no Region, a commit `main` on GitHub does not
hold, and a commit on which `ci` is not green: a red or timed-out run of `ci` on that very commit refuses; else one
success passes (a pull request's run does not count); else it waits, 30 minutes at most. With no run listed after 3
minutes it refuses: press `ci` on `main` while `main`'s tip is that commit, then `deploy` on `deploy/<env>`.

The job `deploy` then builds the binary, the BFF's bundle and the UI (before it holds the
role, since those run third-party code), takes the deploy role (environment `ridge`, secret
`AWS_ROLE_ARN`), then runs `ops/night.sh ridge start` (nothing for a running box; a red here is the box not
starting, see [ridge asleep at night](#ridge-asleep-at-night)), `ops/release.sh ridge`, `ops/app.sh ridge` and
`ops/check.sh ridge` over the tunnel. It also builds the activity log's binary from the same commit and names it to the release (`RELEASE_AUDIT_BINARY`). It changes no stack: a template change stays your change set. After a change set on ridge,
re-run the latest deploy: the template's `Bff` is a stub with no environment, and a change to it may
put that back (the BFF then answers 503 until the next deploy).

A next environment is its name in `DEPLOY_ENVS`, its Region in `ENV_REGIONS`, and its GitHub environment admitting
`deploy/<name>` with its `AWS_ROLE_ARN` (`ops/stack.sh env <name>` makes both); no job is copied. While
`DEPLOY_ENVS` holds another name, `ops/destroy.sh` leaves `deploy.yml` on for it and says so; the last name listed has
the workflow switched off.

The UI's build step also reads the environment `ridge`'s secrets `WALKS_URL` and `DOCS_URL` (the walks page and the docs site, each an `https://` address), which the console links to in the user's menu and in More; the human sets them, and an unset one draws no link. An app shipped by hand or by a remake (`ops/lib.sh`) is built without the two addresses, so its links go until the next deploy from GitHub. One command a secret sets one (it asks for the value; nothing is typed on the command line): `gh secret set WALKS_URL --env ridge`, and the same for `DOCS_URL`. `ops/stack.sh env ridge` reads the environment's secret names and accepts `AWS_ROLE_ARN` with either or both of the two, no other.

1. Read the run's log in GitHub; the scripts' lines end `released <sha>` and `== green`.
   - **superseded: ridge runs <sha>, then == green:** a newer commit of `main` is already on ridge
     (its gates finished first); nothing was sent, and the app's ship and the check are skipped: that
     commit's own deploy shipped them. ridge never moves backwards.
   - **skipped: ridge's stack holds no layer four yet:** `app.sh` and the check's new reads wait for
     the human's change set (`ops/stack.sh env ridge`, plan step 15); the job is green without them.
   - **shown cancelled:** a newer push of the branch, or a newer press of `deploy` on it, took its place in the queue; that
     run's own deploy carries it.
   - **red:** a defect, never a run to repeat. Fix forward, or revert the bad commit on `main`; push `main`, then the deploy
     branch: the deploy that follows ships the reverted tree. Re-running an older run
     does not go back; it ends superseded.
   - **never re-run a deploy that started before the private-address change reached `main`, and push
     no deploy branch while one is queued:** it runs the old scripts, reads `/health` on loopback,
     is not seen as superseded, installs the old unit and moves c-storage back to 127.0.0.1, so every
     BFF call answers 503 though its own check reads green. No script can refuse it, since the old
     run uses the old scripts. The way back is to re-run the latest deploy
     ([plan hazard](../docs/plans/2026-10-28-ridge-app.md#hazards-no-gate-catches)).
   - **the activity log's first landing on ridge: one push, one red deploy, a stack run, a rerun.** The
     template's half and the code reach `main` in one push together with the front door's keys, and that deploy runs
     before ridge's stack has the log's rule and port, and before it names a distribution: it ends red once, at
     `app.sh`'s refusal (the stack's `DistributionId` is missing, [the app's order](#the-app)), and the check is
     not reached. The release has finished by then (the log runs on the box, its key is made); the function holds
     neither the log's address and key nor the door's key, and keeps answering on the old code. That red is expected;
     nothing is half-changed. Then, in this order: `ops/stack.sh env ridge --plan`, read it, `ops/stack.sh env ridge`
     (it reads its template from `origin/main`, so only after the push), then re-run the latest `deploy` run with
     "Re-run all jobs"; a rerun of the same commit is not superseded. The rerun's `app.sh` sets the function's
     `AUDIT_URL`, `AUDIT_KEY` and the door's key and ships its code, and the check's three reads of the log (the box
     group's rule, the back end group's, the customer's entry found) end `== green`.
   - **the credentials step fails:** the environment `ridge` or its secret is missing; run
     `ops/stack.sh env ridge` (plan step 11).
   - The job checks the deployed paths against its own commit, not the newer `main`, so a push that lands
     during the run turns nothing red.
2. It runs on a branch `deploy/<env>` alone, never in a pull request and never under `act`: each of its steps is
   skipped there (`ops/test.sh` holds this).
3. While Actions is down, do the same by hand: [a release by hand](#a-release-by-hand).

## The app

Use this when the middle server and the screens must be shipped without a stack change: it sends the code and nothing else.

`ops/app.sh ridge` ships the BFF's bundle to the one function and the UI's files to the one bucket,
code only: the deploy role holds no stack, IAM or [CloudFront](../docs/partners/words.md#cloudfront) right. The job passes it what it built
(`APP_BUNDLE`, `APP_UI_DIR`); by hand it builds the commit in a throwaway worktree (needs pnpm).

1. Read the log's last line: `shipped <sha>`. Before it: `service registered` (the first time) or
   `service present`, the function's checksum, and the bucket.
   - **skipped:** the stack holds no layer four yet.
   - **nothing sent: <sha> is behind what ridge runs:** the function already runs a newer commit.
   - **the function runs code of checksum ...:** what the function runs is not what was sent; run it again.
   - **the box holds a bff.env:** the BFF's service code and key, made once by the first run, 0600, root's.
     The function holds a copy, set again at each run: after a key changes on the box, run
     `ops/app.sh ridge`, or the BFF answers 503. A leaked service key is replaced by
     `ops/keys.sh ridge service` ([the keys](#the-keys)); the records stay.
   - **a key is in this log:** as in [the check](#the-check).
   - **the stack names no distribution (its `DistributionId` output is missing):** the deploy reads the front door's
     key from the distribution, and a stack made before this output has none. `ops/stack.sh` reads its template
     from `origin/main`, so on ridge the order is: the pushes of `main` and `deploy/ridge` (the piece lands whole); its deploy ends red once,
     at this refusal, before `app.sh` changes anything on the function, and the app keeps answering on the
     old code; then `ops/stack.sh env <env>`; then a rerun of the deploy job; then `ops/check.sh <env>`.

### The photo store's file

The delivery photos' bucket and key live in `/etc/c-storage/photo-store.env` on the box (0600, written by
`ops/photo-store.sh <env>`, which asks for the four values with no echo; never in a committed file). It makes the
folder when the box has none yet, so it can run before the first release, then asks the bucket for a signed read and
for the browser's permission to send a photo from a company's address (skipped where the stack names no domain). `ops/app.sh` and `ops/keys.sh` copy its three settings,
`PHOTO_STORE_URL`, `PHOTO_STORE_KEY_ID` and `PHOTO_STORE_KEY_SECRET`, into the function (`ops/lib.sh`'s
`photo_store_read`); with no file `app.sh` prints `photo-store.env: absent, photos off` and sets none, and a file
holding some but not all three is refused. `ops/check.sh` is red without them ("the function holds the photo store's
three settings"). `ops/destroy.sh` deletes the box's root disk, which holds the file, so a remake stops at its check
step on the new box: write the file with `ops/photo-store.sh <env>`, then run `ops/remake.sh <env>` again
(every step can be run again). For an environment that already runs, a press of `deploy` on its branch
(`gh workflow run deploy.yml --ref deploy/<env>`) hands the function the new values.

## The keys

Use this when a key must be replaced: it makes the new one on this Mac, swaps it and reads the old one back refused.

`ops/keys.sh <env> <key>` replaces one of the four keys by a new one made on this Mac from the kernel, in the
order that keeps calls answered as long as the key allows, then reads the old value back refused and the new one
accepted. The new key travels on pipes and 0600 files: no command line, log or terminal holds it, and the end of
the run searches its log for the old and the new. Run it from a worktree at `main` with `pnpm install` done, in a
terminal holding an AWS session; the deploy job never runs it. Take the key as `front-door`, `internal`, `admin`
or `service`:

| Key | The order | Calls refused meanwhile |
| --- | --- | --- |
| `front-door` | the back end takes the old key and the new; a change set (`ops/stack.sh`, with the new key in a 0600 file) sends the new to the distribution and is refused when it changes anything else; the stack's update, then the distribution's own deploy (`aws cloudfront wait distribution-deployed`), are waited for; then the back end takes the new alone | none |
| `internal` | a new `keys.env` on the box, the store restarted and answering, then the function's copy set | from the store's restart to the function's update; the seconds are printed |
| `admin` | a new `keys.env` on the box, the store restarted | the seconds the store takes to restart; the back end never holds this key |
| `service` | the new `bff.env` beside the old, the store's `rekey`, the new file in place, then the function's copy set | from the rekey to the function's update; the seconds are printed. A second cost of the same act: the back end derives its sign-in waits' record names and its operator challenges' signing key from this key, so **every sign-in wait restarts (each name has five fresh tries) and every open operator challenge is void** (a 5-minute token; an operator mid-sign-in signs in again) |

1. Read the log's last lines: `== green`, then `replaced the <key> key`. Before them, the read-backs: `the store
   refuses the old internal key: 401` and `and accepts the new: 200` (internal); `the store refuses the old
   super-admin key: 401` and a 404 for a service that is not there (admin); `the store refuses the old service
   key: 403` and a 404 for a record that is not there (service); `the API's own address refuses the old door
   key: 403` and a 404 for a call with the new one (front door). Every kind then ends on `the app's address,
   through the door, answers a call with no key of its own: 404`, the back end at work with the keys it holds
   now. The service run's closing lines add the cost above (the sign-in waits and the challenges).
   The front door's run of `ops/stack.sh` prints on the terminal and in its own log in `logs/`, not in this one.
   - **the store refuses the internal key the box's file holds:** nothing was changed; the box's file and the
     store disagree, which a restart of c-storage on the box settles.
   - **the store does not answer with the new key after 40 seconds:** the box's keys file holds the new key and
     the function still the old; read the journal on the box (`journalctl -u c-storage`), then run it again.
   - **the store did not replace the BFF's service key:** the store has no service of that code (the first app
     deploy makes it) or refused the call; the waiting `bff.env.new` was removed and nothing changed.
   - **the stack's key run did not finish:** the function still takes both door keys, which answers every call.
     `REFUSED: a key run changes the distribution alone` names the other change; make it with
     `ops/stack.sh env <env>` first. Run it again, or `ops/app.sh`, which sets the distribution's key alone.
   - **STOPPED:** a run that stops after its first change prints a `STOPPED` line saying what it left and the
     command that mends it (most often `ops/app.sh <env>`, which sets the function's copy from the box's files
     and the distribution); read it before running anything again.
   - **the store refuses the service key the box's `bff.env` holds:** an earlier service run stopped half way
     (the store rekeyed, the file not moved); nothing was changed. Move `/etc/c-storage/bff.env.new` over
     `bff.env` on the box if it is there, or run the service key again.
   - **the app's address does not answer 404 at the end:** the back end at work does not hold the keys the run
     set, most likely a deploy that ran meanwhile; run `ops/app.sh <env>` and then `ops/check.sh <env>`.
   - **a key is in this log:** as in [the check](#the-check); the key was printed by a bug, replace it again.
2. **Push no deploy branch while a key run runs.** A push of one starts the deploy job, whose `ops/app.sh` reads
   `bff.env` a minute before it sets the function and can set an old key over the new one; the run's last read
   then ends red, and the mend is `ops/app.sh <env>`. Otherwise the deploy follows a replaced key on its own: it
   reads the box's files and the distribution at each run. After a key run nothing else is owed; run
   `ops/check.sh <env>` to read the whole environment.

## The plain key

Use this when a person or a test needs to call the back end of a deployed environment in plain JSON, where its body encoding is on and a plain call is otherwise refused.

Run `ops/plain-key.sh <env>` by hand in a terminal, from a worktree whose `ops/` is `origin/main`'s and where `pnpm install` is done; it refuses GitHub's job and a run without a terminal. It reads the environment's internal key from the box, works the plain key out from it, and writes nothing. It prints its steps (`main, and the terminal`, `the box's internal key`, `the plain key`), then the key itself, 64 hexadecimal characters on one line, and the line `shown once on the terminal; it is in no log (searched for at the end of this run)`. The key is in no log and appears only on the terminal, once: copy it then, because a second run shows the same key but nothing else holds it.

Put the key in the page's local storage under the name `credo.plainKey` (browser tools, Application, Local Storage), or in Bruno as the variable `plainKey`. It opens the plain calls and nothing else: the sign-in, the rights and the door are checked as before. A renewed internal key (`ops/keys.sh <env> internal`) makes a new plain key, and the old one stops working.

## The operator

Use this when an environment has no operator yet: it makes the first one and shows their one-time join link.

`ops/operator.sh ridge` makes the operator (the name `operator`, or the one given) and shows their
one-time join link, `<the app's address>/operator/join#<token>`, on your terminal once. It is never
written in the log: the script writes it past the log, then searches the log for it. It refuses in
GitHub's job and without a terminal.

1. Run it from a worktree at `main` with `pnpm install` done, after the first app deploy (which makes
   the BFF's service and sets `APP_ORIGIN` in its environment). Read the link from the terminal, not
   the log, and give it to the operator: they open it and make their first [passkey](../docs/partners/words.md#passkey). It works once,
   within 24 hours.
   - **the operator ... exists:** it will not make one over another; add `--replace` for a
     new-passkey link, the way back from lost passkeys. Using it replaces every passkey the operator
     held and ends their sessions.
   - **the run was killed with `kill -9`:** the trap that deletes the scratch folder did not run, and
     the link stays in `$TMPDIR` (`credo-ops.*/shown`). Delete that folder, then run again with
     `--replace`.
2. The link opens at the app's address, which a passkey is bound to for good: CloudFront's own name, or
   `operator.<domain>` once the stack names a domain ([a company's own address](#a-companys-own-address)).
   The address is in the local log of `ops/stack.sh env ridge` (never in a committed file or a
   public log).

## A company's own address

Use this when each company should open at its own web address: it sets the domain and the certificate together.

With a domain set, each company opens at `https://<its code>.<domain>/login` and the operator at
`https://operator.<domain>/operator`; with none set, the stack is as it was (CloudFront's own name).
The domain and the certificate are two settings of the stack, taken together or not at all, and never
written in a committed file.

1. The certificate, once, in `us-east-1` (CloudFront takes none from another Region):
   `aws acm request-certificate --region us-east-1 --domain-name '*.<domain>' --validation-method DNS`.
   Put its validation record in Cloudflare as DNS only (no proxy), then
   `aws acm wait certificate-validated --region us-east-1 --certificate-arn <the certificate>`.
2. `CREDO_DOMAIN=<domain> CREDO_CERTIFICATE_ARN=<the certificate> bash ops/stack.sh env <env> --plan`:
   read one `Modify` of `Distribution` and nothing removed or replaced; then the same without `--plan`.
   It prints CloudFront's own name. Later runs keep both settings; one alone, or a certificate outside
   `us-east-1`, is refused before any change set.
3. In Cloudflare, one wildcard record, `*.<the domain's first part>`, to CloudFront's own name, DNS only.
4. Deploy the app (`ops/app.sh <env>`, or any push's deploy) after the stack run: the function's
   `APP_ORIGIN` is set only there, and a passkey made at the operator's name is refused until it is.
5. `ops/operator.sh <env> --replace` if an operator already holds passkeys at the old address.
   [The check](#the-check) then reads a fresh company through its own address and is red on that pass
   until the record in step 3 exists.

## Ridge asleep at night

Use this when ridge's box is to sleep from 22:00 to 9:00 (+07), or when it is to be put to sleep or woken by hand at any hour: two commands, and a switch in the stack.

Ridge's box stops itself at 22:00 and AWS starts it at 9:00, the human's hours (+07, which has no daylight saving, so both are fixed in UTC: the box's timer at 15:00, the stack's start schedule at 02:00, eleven hours after it). While it sleeps the app shows the screen it already has, "Service temporarily unavailable. Please try again shortly.", because the BFF answers 503 to a store that does not answer; a page already open shows its own "Unable to load page" with a retry. Nothing is backed up anew, since Litestream copies each second; what is new is the proof.

**The proof.** Right before each stop (the timer's, and `ops/night.sh ridge stop`'s) the box reads c-storage's `/api/status`, waits until the last write is five seconds old, lists its own path in the copy's bucket and takes the newest object's time; it powers off only when that time, in whole seconds, is no earlier than the last write's. A write that comes meanwhile runs the proof once more; a second one refuses. A c-storage that has seen no write since it started is said with its start time and counts as nothing new to copy. The line, `night-stop: proved: ...` or `night-stop: refused: ...`, goes to the journal under the tag `night-stop` and, with its time, to `/var/log/night-stop.last` on the box's system disk, which a stop keeps and `ops/check.sh` reads: a refused last night is red there only when the same run's own copy reading is red too (the box stayed up, so the copy kept going); with a sound copy it is one note line naming the refusal and its reason, so a refusal no longer turns every check and deploy red until the next stop. A release is never cut off by a stop: `ops/release.sh` writes `/run/credo-release` on the box (a tmpfs, gone at boot) before it sends anything, so before c-storage restarts, and removes it at every end, green or red; the proof refuses first, naming the release, while that file is under 30 minutes old (a release takes under 10; the marker of a release that died stops holding the night after 30). A refused stop leaves the box up for the night, about five cents. What the proof does not cover: a write inside the last second before the power-off rests on Litestream's own exit, as every release's restart does; and a last write made before a release's restart, with none after, is not re-read (the check's copy line says it was not read).

**The two commands**, from the worktree at `main`, in a terminal signed in to AWS. Both take any environment: `start` works anywhere, and `stop` is refused, box by box, while a real environment's box holds a company ([on production](#on-production)).

- `ops/night.sh ridge stop`, about 2 minutes: the proof over the tunnel (`ops/night-stop.sh`, sent from here, so it works before any release ships it), then it waits for the box to read stopped, each box of the stack in turn. A refused proof ends red with the box running.
- `ops/night.sh ridge start`, about 2 to 3 minutes: a stopped box is started and the run waits for c-storage's `/health`; a running box gets no call. The deploy job's first act on the box (after the role is taken, before the release) is this command, so a deploy after 22:00 wakes the box and it then stays up until the next 22:00.

**The switch** is the stack's `NightStop`, `on` or `off`, default `off`: `ops/stack.sh env ridge --night on|off` (a run without the flag keeps the stack's value). On makes the start schedule of each box (a box added has its own), their group, the role they take (it can start this environment's boxes by their `Env` tag and nothing else) and `AlarmStart`, which sends one message to the alarms' topic when the 9:00 start fails. The release (`ops/release.sh`) installs the timer beside c-storage's unit and enables it when the stack's `NightStop` output reads `on`, disables it otherwise, so a push that lands before the stack run ships the timer off and no box stops with nothing to start it. With the night on, the box alarm keeps its state through missing data (`ignore`), so a stop sends no message; what that gives up is that a box stopped in the day by a person raises nothing, and every such stop is now this command's. With the night off nothing stops the box at night, so the alarm reads missing data as down (`breaching`, its value before the night stop) and a box stopped by hand or gone still warns; `ops/night.sh` says so, too, when it ends a stop on a stack with the night off. The calls alarm is unchanged: at night it fires only when someone calls a stopped ridge.

**The order of the acts** (`ops/` scripts run only at `origin/main`): the push of `main` with the piece, then of `deploy/ridge` (its deploy ships the timer switched off; `night.sh ridge start` in the job does nothing to a running box); then `ops/stack.sh env ridge --night on`, about 5 minutes; then a press of `deploy` on `deploy/ridge`, whose release reads `NightStop` as `on` and switches the timer on. Ridge sleeps from that evening. Switching off is the same two acts with `--night off`, on one day before 22:00, and it removes the start schedule, its group, the role and the alarm, which the fence refuses until each is named: `ops/stack.sh env ridge --night off --take NightGroup --take NightStartRole --take BoxStart --take AlarmStart`, and `--take MoreBoxStart<name>` for each box added (the template's own logical ids, those its `HasNight` holds; the guard in `ops/test.sh` reads them from the template). If a morning start was missed (`AlarmStart`), `ops/night.sh ridge start` is the answer; it is also the first step before any script here that reaches the box in the night's hours ([before any step](#before-any-step)).

**Litestream's daily full copy.** The 24-hour boundaries fall at 00:00 UTC (7:00 +07, asleep); Litestream's own start makes the full copy that is due (read in `store.go` at the pinned 0.5.18), so the 9:00 start makes the day's, and `ops/test.sh` holds the interval at a day or less and the pin where it was read.

**What the template's night-stop comments said** (`ops/env.yml`, moved here whole):

- **The schedule.** The box stops itself at 22:00 (ops/night-stop.timer on the box, after the proof that the copy holds the last write); AWS only starts it, at 9:00, since a schedule in AWS can call EC2's stop but cannot run the proof first. Everything here is made only when NightStop is on. Both times are UTC (+07 has no daylight saving): the timer at 15:00, this schedule at 02:00, which ops/test.sh holds eleven hours apart. AWS: "EventBridge Scheduler ... universal target", arn:aws:scheduler:::aws-sdk:ec2:startInstances, input {"InstanceIds": [...]} https://docs.aws.amazon.com/scheduler/latest/UserGuide/managing-targets-universal.html
- **The schedule's role.** The one thing the schedule may do: start this environment's boxes, found by the Env tag every box carries (the deploy role's key push is held the same way), so a box added needs no change here. The account holds the trust, as AWS's guide for an execution role.

## Ridge down and back

Use this when ridge is to be taken down for a while or brought back: two commands, the one taking it down asking you to type its name first.

Two commands, each from the worktree at `main` (its `ops/` must match `origin/main`), in a terminal signed
in to AWS with `gh` logged in. Each takes the environment's name, refuses one not in `INVENTED_ENVS`, and
refuses a stack that is not that environment's by its tags and parameters. The steps below are ridge's; for another
name, put it where they say `ridge`. The destroy asks for a typed name and cannot run from GitHub: the deploy role
can only read its stack, so no scheduled run of it exists either (the night stop's timer is on the box and only stops it: [ridge asleep at night](#ridge-asleep-at-night)). Each log is the newest `<stamp>-<script>-ridge.log`
in the credo root's `logs/`.

1. Down, about 5 minutes. It reads the account, prints what will go, asks you to type `ridge`, switches
   off `deploy.yml` when `DEPLOY_ENVS` lists no other name (else it stays on for the others, and the log says so;
   `ci.yml`'s checks stay on, and `walks.yml` is never touched), then
   deletes the box and its root disk, the UI bucket's files, the copy bucket's files and the bucket, the stack
   (its records disk goes with it, after the stack's own snapshot of it, which stays) and the two log groups,
   each read back as gone. `RIDGE_KEEP_DISK_SNAPSHOT=1` takes one more snapshot of the records disk first.

   The command to paste is in [the operator guide, "Take ridge down (Friday night)"](../docs/operator-guide.md#take-ridge-down-friday-night).

2. Up, about 15 minutes. It runs `ops/stack.sh env ridge`, `ops/release.sh ridge`, `ops/app.sh ridge` and
   `ops/check.sh ridge` in that order, then turns the workflow on and reads it back active. A red
   stops it at that step with no workflow turned on; run it again. On a new box the check is red until
   the photo store's file is written ([the photo store's file](#the-photo-stores-file)): write it, then run
   the remake again. Where ridge had a domain, run it with `CREDO_DOMAIN` and `CREDO_CERTIFICATE_ARN` in its
   environment ([a company's own address](#a-companys-own-address)), and where it had a Slack channel, with
   `CREDO_SLACK_WORKSPACE_ID` and `CREDO_SLACK_CHANNEL_ID` too: a stack made fresh without them has no channel.

   The command to paste is in [the operator guide, "Bring ridge back (Monday morning)"](../docs/operator-guide.md#bring-ridge-back-monday-morning).

3. The operator, whose one-time link you open at the new address to make your passkey (see
   [the operator](#the-operator)).

   The command to paste is in [the operator guide, "Make the first operator on ridge"](../docs/operator-guide.md#make-the-first-operator-on-ridge).

What each log's last lines read:

- The destroy's log has `== verdict: ridge is destroyed, deploy.yml stays on for fjord` (`is off` when no other name
  is listed), then
  `== CLOSING, in plain words:` with the two commands above, and ends `== exit 0`. With no stack and no box
  it reads `== verdict: ridge's stack and box were already gone, so nothing was destroyed by this run, and no workflow was changed`.
- The remake's log ends `== ridge is remade from main and checked. It is empty: it holds no operator and no demo copy.`,
  the operator's command, a line that the address may be new, then `== green` and `== exit 0`. A stop reads
  `== stopped at step <n>/<total>, ops/<script> (exit <code>). No later step ran and the workflows stay off.`
  (with another name in `DEPLOY_ENVS` it ends `No later step ran and no workflow was changed (deploy.yml stays on for <names>).`)

Ridge is empty after the remake. Nothing makes the demo copies again, and the records are gone with
the disk; empty clients are made at `/operator`. The app's address may be new, and a DNS record that points at the old one is repointed by hand.
The address lane's two settings, `CREDO_DOMAIN` and `CREDO_CERTIFICATE_ARN`, are read by `ops/stack.sh` from your
environment and passed through unchanged; a stack made fresh after the destroy holds neither, so without them the
new distribution answers only at CloudFront's own name, and each company's address and the operator's passkeys
stop working until a stack run sets them. The certificate, outside the stack, survives the destroy.

## The demo copies' root password

Use this when a demo copy's main user needs a new password: it asks twice, never shows it and ends every session of that user.

`ops/root-password.sh ridge <code>…` gives the root of each named demo copy a new password: typed
here twice, never shown, never in the log and never kept. Every session of that root ends at its next
click; nothing else of the copy changes. The six demo copies of `scripts/src/demo/mapping.ts` only: a
client's own stack is the console's. The why is
[the plan](../docs/plans/2026-11-02-ridge-root-password.md).

1. Run it from a worktree at `main` with `pnpm install` done, in a terminal, naming the codes of the copies one person holds, for example
   `ops/root-password.sh ridge <code> <code>`. Type the password at each prompt (8 to 128 characters, a
   capital, a small letter, a digit, one of `@$!%*?&`, no space at either end). Send it to the person
   by your own channel; the script never shows it again.
2. Read the log: each code's company, then `<code>: set` and `<code>: signs in` per root,
   `ok   no key in this log` and `== exit 0`.
   - **== refused: ...:** nothing was changed. The line names why: another environment, GitHub's job,
     no terminal, no code, `ops/` or this commit not `origin/main`'s, the two typings differ, the
     password breaks the rule, a code outside the six, a taken port, a box below its floor, or `/health`
     naming no commit of main.
   - **error: the run stopped:** the lines above name the roots set and the roots not reached; those
     keep their old password. Run it again for the same codes.
   - **<code> is not on this service:** that copy is not on ridge; nothing was written.
   - **the new password is in this log:** redact the log; nothing to replace.

## The demo copies

The six demo copies on ridge (two invented companies, three copies each, the codes in
`scripts/src/demo/mapping.ts`) were made once, under their partners' passwords, and keep their records as last
written; no script or job fills or remakes them, and no day is added. Partners still sign in to them, and
`ops/root-password.sh` ([the root password](#the-demo-copies-root-password)) and `ops/company-restore.sh`
([restoring the records](#restoring-the-records)) still act on them (the second acts on any company). After a destroy they are gone with the records,
and nothing makes them again: the operator makes empty clients at `/operator`. The demo's dated data (stock, orders,
deliveries, day closes) is made on a local stack alone (`pnpm local up`, `DEMO_FILL=around-today pnpm stack`), never on ridge: each
builds its own stack on this Mac and writes straight into that stack's storage, so it cannot reach ridge. What reaches a ridge
company is `pnpm seed`: it signs in as the company's root through the app's own API and fills it with a kind of shop, `--kind demo`,
`cloth`, `flowers`, `hardware` or `sportswear`: its settings, staff, customers, products, first stock and steps
([the operator guide](../docs/operator-guide.md#fill-a-company-with-a-kind-of-shop-the-demo-or-a-trades)); the root's
password is the one the sign-up's approval showed once, or the one the operator gave.

## The site's password

The walks page and the docs site each open on a password box drawn by the page itself (`visual/site/gate.ts`); it keeps
a curious outsider out and nothing more, since the repository is public and so is the hash. `bash ops/site-password.sh`
reads the password with no echo, twice from a terminal or one line from a pipe, and writes only its SHA-256 (with the
fixed prefix `credo-site-gate:`) into `ops/site-password.sha256`, replacing what was there. Run it again to change the
password, always in `pre-merge`'s worktree (`cd <the credo root>/pre-merge && bash ops/site-password.sh`); it touches nothing else and never commits or pushes. After it
the machine commits that one file alone there, runs the site's gate and the walks page's build, moves `main` and hands you the
push; the push starts the docs and walks workflows alone (`ci.yml` leaves `ops/site-password.sha256` out of its trigger by a
negative pattern after `ops/**`, so no app checks or deploy run for it), and the new password takes effect once they have published. A browser that remembered the old password is asked again, because it
remembers the hash, not a flag. Both builds (`pnpm report` and the docs site's build) stop, naming the command,
when the file is missing or is not one 64-digit hash. A preview of the walks page (`ops/walks-preview.sh`) carries
the box too, since its address is open to anyone with the link.

## Previews on Cloudflare Pages

Use this when a preview of the walks page or the app frame's mock must be sent to Cloudflare Pages for others to open.

`ops/pages-preview.sh` is the one body of every preview deploy: it sends a static folder to the Pages project as a
preview at a branch, never production; a preview is open by its link, with no sign-in, as the page is. Two cases call it.
For both, set `CLOUDFLARE_PAGES_PROJECT` (the Pages project's name) and either `CLOUDFLARE_API_TOKEN` with
`CLOUDFLARE_ACCOUNT_ID` (the walks workflow's secrets) or neither after a `wrangler login`;
`CLOUDFLARE_PAGES_PRODUCTION_BRANCH` only if it is not `main`. It needs Node 26, `npm`, `jq` and `tar`, and
installs wrangler 4.151.0 (the workflow's) into a temp folder. Its parameters: `--folder <dir>` (a folder on disk) or
`--worktree <dir> --sub <path>` (that worktree's folder as committed at its HEAD, by `git archive`; a dirty tree is
refused); `--branch <name>` (the preview's branch); `--commit <sha>` and `--stem <log name>` (optional).

**The walks page.** `ops/walks-preview.sh [<built folder>]` puts the walks page you built on this Mac up as a preview of
the branch its build line names. It refuses a page built on `main` or on the production branch. The folder defaults to
the newest under `walks/` in the credo root that does not end in `-changes`. Log:
`logs/<YYYYMMDD-HHMM>-walks-preview.log`.

**The app frame's mock.** The mock at its committed HEAD, previewed at the branch `app-frame-mock`:

```
bash <credo root>/pre-merge/ops/pages-preview.sh --worktree <credo root>/pre-merge --sub ui/frame-mock --branch app-frame-mock --stem frame-mock-preview
```

Run it from a clean worktree that holds `ui/frame-mock`, such as `pre-merge`. Uncommitted files are not sent.

Read the terminal, where the two addresses show (never in the log, `logs/<YYYYMMDD-HHMM>-<stem>.log` in the credo
root). A good ending is `project found`, `== verdict: good` and `== done`.
- **== refused: ...:** nothing was changed; the line names why (no folder or no `index.html`, a dirty worktree, no
  project name, no credential, a missing tool, the production branch, or a project not in the account).
- **== verdict: bad: ...:** the line names what failed (wrangler did not install, its deploy exited non-zero, or the
  deployment's address was not in its output).

## The legacy capture

Use this when pictures of the legacy app's screens are wanted, to set beside the new app's walks: it signs in, opens each screen a file names and takes a picture of it, reading only.

`ops/legacy-capture.sh --url <the legacy app's address> --screens <file> --tunnel-seed-from <file> [--out <dir>] [--stem <log name>] [--check]`
signs in to the legacy app as a client's root and takes one picture of each screen the screens file names, at the PC width
(1280x800) and on a phone (Playwright's emulated iPhone). It opens a headless Chromium, so it runs in your terminal, on
non-production data. It opens screens only: it never saves, submits, deletes or switches anything in the legacy app, and
after the sign-in aborts every call that is not a read. `--url`, `--screens` and `--tunnel-seed-from` are required;
`--url` is given on the command line only and never written or logged. The script's own header holds the screens file's
format (the top of `walk/legacy-capture.ts`) and the seed file (a legacy source file holding the constant
`SCRAMBLE_SEED`, read at run time and never written down).

1. Run `--check` first: it parses the refusals and the screens file and stops, with no prompt, no browser and nothing
   written but the log. Then run it without, and type the root's name and password at the prompt (the password is not shown).
2. Read the log, `logs/<YYYYMMDD-HHMM>-<stem>.log` (default stem `legacy-capture`): `== screens file parsed`,
   `== pc: signed in`, a `== <screen>-pc: picture taken` line each, then `== verdict: good` and `== done`. About 1 to 3
   minutes. The pictures, `<screen>-pc.png`, `<screen>-phone.png` and `calls.json`, are in
   `<credo root>/captures/<YYYYMMDD-HHMM>-legacy-<screens file name>/` (or `--out`, which must be new or empty and
   outside the repo).
   - **== refused: ...:** nothing opened (exit 2); the line names why: a bad or missing flag, a screens file or seed file
     that is missing or does not parse, no Node 26, a pictures' folder inside the repo or not empty, no terminal, or an
     empty name or password.
   - **== verdict:** names each screen that failed (exit 1).

## The fake look

Use this in the middle of the day, when a piece has moved screens and you want to see them before the evening's walk.
`bash <the piece's worktree>/walk/run.sh <walks…> --fake-look` runs only each walk's fake pass (no stack is built or started),
on the same refusals, strays and lanes as a full run. The bases are GitHub's runners' (`-linux`), so on the Mac no
picture is read against a base: the look is the fake passes' tests alone, its folder (`walks/run-<date>-<sha>/look/`)
holds no pairs, and the run says so in one line (`the bases are linux's and this machine is darwin: not compared
here, the look is its tests alone`). The comparison against the bases is the `walk` workflow's, on a push of
`candidate` ([the walk's header](../walk/run.sh)). After about 4 minutes on four lanes it prints `== done`. It is a look,
never a verdict: it prints no `== verdict:` line, writes no base and no record, and is
refused with `--write`, `--bytes` and `--steady`. A walk with no fake (piece-1) is named as left out. It exits 0 when every fake
pass took all its tests, whatever moved, and 1 when a fake pass is red (`walk/run.sh`'s header).

After a red walk, `--only '<test title>'` (one named walk) runs just the matching tests: with `--fake-look` on the fake alone,
about a minute for one piece-2 test; without it on the fake and both stack passes, about 3 minutes, and a picture is
compared only with the walk's own passes (fake to full-1, full-1 to full-2). It is a part of a walk, so
it ends `== only: <n> of <m> tests green, <k> screens moved (…); a part of <walk>, not the verdict` and `== done`, never a
verdict, and writes no base and no record; then the walk whole, on GitHub.

## The full run

Retired on the Mac: the day's walk and every base change are the `walk` workflow's (a push of `candidate`, [the walk's header](../walk/run.sh)), and `ops/full-run.sh` refuses at run 1 here, since the bases are GitHub's runners' and `walk/run.sh` refuses `--write` and the verdict on a machine that is not linux. The script stays in place; what it does is below.

`ops/full-run.sh` is the one body of a piece's full run, in your terminal on the Mac: it runs the walk and visual package
checks first (`pnpm --filter @credo/walk check`, then `@credo/visual`'s, each verdict its exit code, a red refusing run 1),
unless a whole green gate just passed this tree, and then runs `walk/run.sh` twice in the
piece's worktree, run 1 with `--write` (the new and moved bases), run 2 plain (`--bytes <run 1's folder>`: run 1's pictures against the committed bases byte for byte, no browser, no stack), every count 0. Run 1 builds the stack and the
fake once, then four lanes take the passes in turn, the longest first (`walk/run.sh`'s header: `--lanes`, `--serial`). A walk's
second stack pass runs only when its pictures moved or are new against its bases, or a cause of steadiness changed since it last
read 0 (`walk/run.sh`'s header: the causes, the record, `--steady`); the others are named apart in the
verdict. Between them it makes one
local commit of the base pictures alone (`walk/specs/*-snapshots/*.png`; anything else in the tree is a stop), since
`walk/run.sh` refuses a dirty tree. Nothing is pushed. A piece's one-off in `one-off/` only calls it:

```
bash <credo root>/main/ops/full-run.sh --worktree <credo root>/wip-<piece> --branch <branch> --walks operator,passkeys,team --moved tm-1-list --subject "test(walk): the team walk's bases" --stem <piece>-full-run
```

Parameters: `--worktree`, `--branch` and `--walks` (comma separated, as `walk/run.sh` names them) are required;
`--moved <screens|all>` is run 1's (default none); `--subject` the bases commit's subject; `--stem` the log's name
(`logs/<YYYYMMDD-HHMM>-<stem>.log`, each run's text beside it as `…-run-<n>.out`); `--node` the Node it needs (default
v26.12.1, from nvm); `--lock` the gate lock it refuses on (default `<credo root>/.gate-lock`); `--run-lock` its own lock (default
`<credo root>/.full-run-lock`); `--check` runs the refusals and shows the two commands, then stops, taking no lock. It never
takes the gate lock: `walk/run.sh` refuses while it exists, and the gate waits while `.full-run-lock` exists. It takes `.full-run-lock` after the refusals, so two full runs
cannot overlap, and releases it on green, red and interrupt. A lock left behind (a run killed hard) is refused on, never
cleared by the script: the refusal names the owner and prints the `rm -rf` that clears it. A gate lock whose owner's pid
is `GATE_HOLDER` (a one-off that holds it and calls this script) is the caller's, and is not refused on.
- **The package checks, run or skipped:** one line says which, and why. They are skipped when the worktree's code tree
  is in `gated-trees.txt` in the credo root's logs folder, where a whole green `ops/gate.sh` (`pnpm check`, no package named) appends
  one line, the code tree's id, the commit and the time ([the gate](#the-gate)); the code tree is the commit's files
  without the walks' base pictures, so the bases commit between the two runs keeps it. Any other file changed, a record
  that is missing or unreadable or a dirty tree runs them, as the day's one-offs ran them. They run before the run lock
  is taken (a gate waits while a full run holds it), print how long they may take and until when, then a line every 30
  seconds; their text is `logs/<stamp>-<stem>-check-<package>.out`. `--check` says which without running them.
- **== refused: ...:** nothing ran; the line names why (a missing parameter, no worktree, the wrong branch, a dirty tree,
  the gate lock held with its owner, another full run's lock held with its owner, the wrong Node). It is in the log too.
- **== verdict: red: ...:** the run and its failure are named (run 1 not green, more than base pictures in the tree, run 2
  with a count not 0); bring the log and the walk logs back. A good ending is `== verdict: green` and `== done`. The green verdict names, from run 1's compare lines, the screens that moved, the screens that are new and the named screens that moved nothing, beside the list that was asked.

## A partner's returned words

Use this when a partner is to review the app's words: you send one spreadsheet, read their changes back in, and they land on pre-merge.

For when a partner (`p1`, `p2`: a label, never a name) is to review the app's words: you send one spreadsheet file, they
change words in it, you read it back in and it lands on `pre-merge`, one paste, no session needed. Every block below runs in
a terminal opened in any folder of the project (any worktree); each finds the project's folder itself. The why is in
[the plan](../docs/plans/2026-11-17-words-paste.md); the import's own rules are `scripts/src/words.ts`.

1. **Make the file to send, once for each partner.**

   ```sh
   R=$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)") && mkdir -p "$R/words-sent" "$R/words-returned" && cd "$R/main" && pnpm words out "$R/words-sent/p1.csv"
   ```

   You will see `wrote` and the path of `p1.csv`, in the folder `words-sent` of the project; the folder `words-returned` beside it is
   where a returned file goes (step 3). Send that file to `p1` as it is, and
   nothing else. Keep your copy and never open it to change it: every return is read against it, so a changed copy
   would show words as changed that the partner never touched. For another partner write `p2` for `p1`.
   - **`refused: … already exists; the file you sent is kept, name a new one`:** you already made that partner's file.
     Send the one that is there; do not delete it. A second round with the same partner is for the orchestrator.

2. **What the partner does.** They open the file in a spreadsheet, change English or Vietnamese cells, save it as **CSV
   UTF-8** and send it back. They must leave as it is:
   - the first row's column names (`key`, `English`, `Vietnamese`) and the whole `key` column: no new row, none twice;
   - every placeholder, such as `{{box}}`: the same ones, spelled the same, in a changed word as in the old one, and
     no other `{` or `}`;
   - each English and Vietnamese cell filled, on one line (no line break inside a cell).
   - The `Note` column is theirs: a note is shown to you and written nowhere. A row they leave out is left alone.

3. **The file comes back: paste this.** Save the returned file as `p1.csv` in the `words-returned` folder of the project's folder, beside
   `words-sent` (not in Downloads or Documents: macOS guards both, and your terminal may be refused there), then:

   ```sh
   R=$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)") && cd "$R/main" && bash "$R/main/ops/words-in.sh" "$R/words-returned/p1.csv" p1
   ```

   You will see, after `== 1 refusals`, when `p1.csv` in `words-sent` was written, then `== 3 the import`: a `change` line for
   each word with `now:` and `theirs:`, a `clash` line where the app's word moved since you sent the file (not written), a
   `gone` line for a key no longer in the app, a `note` line each, and `N changes, N clashes, N keys gone, N notes`. Then
   the question `Write these N changes? (y/N)`: **`y` writes them; anything else writes nothing and ends clean.** After
   a `y`: `committed`, `== 5 the checks` (it prints how long it waits for the machine and until when; a check takes about
   a minute and a half), and last `landed: pre-merge is now …`, `== verdict: landed p1's returned words on pre-merge`,
   `== done`. The log is in the project's `logs/` folder, ending `== exit <n>`.

4. **A refusal or a stop: the line, what it means, what you do.** `== refused:` lines change nothing (exit 2).

   | The line | It means | You do |
   | --- | --- | --- |
   | `refused: usage: ops/words-in.sh …` | a value missing or one too many | paste the block above again whole |
   | `the label '…' is not p and a number (p1)` | a name was typed in the label's place | type `p1` or `p2` |
   | `cannot read the returned file …` | no file at that path, or the system's `Operation not permitted`: the file sits in a folder macOS guards (Downloads, Documents, Desktop) | move the file into `words-returned/` in the project's folder, named `p1.csv`, paste again |
   | `no …/words-sent/p1.csv: the file you sent p1 is kept there` | that partner has no sent copy | step 1; if you sent a file before, put that exact file there |
   | `needs a terminal to answer the import's question on` | not run in a terminal of yours | run it in your own terminal |
   | `the branch or folder words-p1-… already exists` | the same paste twice in one minute, or a leftover | wait a minute and paste again; if it stays, tell the orchestrator |
   | `no worktree of pre-merge was found` | the project's folder is not as the script expects | tell the orchestrator |
   | `refused, nothing read in: N problems`, then a line a row | the partner broke a rule of step 2 (`the key is there twice`, `not in the file you sent`, `the English cell is empty`, `holds a line break`, `has a { or } outside a placeholder`, `the English placeholders were {{box}}, now none`); nothing written | send the lines to the partner for a corrected file |
   | `… is not UTF-8` or `has no … column` | saved in another encoding, or the first row changed | the partner saves CSV UTF-8 again, first row as it was |
   | `verdict: nothing written, nothing to land` | no change, or you answered other than `y` | nothing; paste again to answer `y` |
   | `verdict: the import's read-back failed … a tool fault` | the word files would not read back as intended; nothing written | tell the orchestrator |
   | `a file beyond the two word files changed` | the import touched something else; nothing committed | tell the orchestrator |
   | `the ui check is red` or `the citation test is red`, `verdict: stopped, a check is not green` | a check failed; the branch is kept | step 5 |
   | `the ui check did not run: it gave up waiting for the machine's lock; that is not red` | the machine was busy, the branch is kept | later, step 7 |
   | `verdict: stopped, the locks were still held after 300 s`, `pre-merge moved again`, `pre-merge's worktree is not clean`, `the merge on pre-merge failed` | not landed; the branch is kept | later, step 7; if it stops the same way again, the orchestrator |
   | `taking pre-merge in conflicts`, `the landing would conflict` | the words clash with newer work; the branch is kept | tell the orchestrator |
   | `could not remove …` or `could not delete …` | landed, one leftover kept | tell the orchestrator |

5. **A check is red: tell the orchestrator this, with the branch name from the line `the branch … is kept`:**

   ```text
   The words check is red for p1; the branch words-p1-MMDD-HHMM is kept.
   ```

   A red `ui` check is often an English word a test looks for by its text; a session fixes that on the kept branch.

6. **The pictures.** A words change moves the walk's base pictures on each screen whose words changed. They are compared
   by the walk on GitHub alone, never by the quick check the script runs. Today the script lands on `pre-merge` straight after the ui check, so the pictures are retaken after the
   landing, not before it: they stay old on `pre-merge` until then, which no check reads before the full run. After
   `landed`, tell the orchestrator:

   ```text
   p1's words landed on pre-merge, retake the pictures.
   ```

   The next walk on GitHub retakes them ([the walk's header](../walk/run.sh)); `ops/full-run.sh` refuses at run 1 on the Mac ([the full run](#the-full-run)).

7. **The landing again, when a stop kept the branch** (the lock was busy, `pre-merge` moved, the merge failed). The script printed
   `to land it again, paste: …`, a line you can paste as it stands; the same block, with the branch's name:

   ```sh
   R=$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)") && cd "$R/main" && bash "$R/main/ops/words-in.sh" --land words-p1-MMDD-HHMM
   ```

   You will see the same `== 5 the checks` to `landed: pre-merge is now …`, and `== done`. It lands only a `words-p<n>-…`
   branch, and refuses (`== refused:`, nothing changed) one whose worktree is gone or not clean, that changes more than the two
   word files, or that `pre-merge` already holds: tell the orchestrator.

## The gate

Use this when you want one package's check, or every package's, run the way the machine runs it, with its log.

`ops/gate.sh [<pkg>]` is the five steps of one package's check, or of every package `pnpm-workspace.yaml` lists: typecheck and test of each
package (its own scripts, so the coverage and the 100 % thresholds are the package's), then eslint, prettier
and knip once over the whole tree, because their configs are repo-wide. It runs all five whatever any one
does, takes `.gate-lock` once the one-minute load is under 8, waits for the load under 8 a second time (at most
`GATE_SCRIPTS_WAIT_MAX`, 300 seconds, one logged line a poll, then goes on) just before the `scripts` package's tests
(the stack tests that end at 120 seconds), and writes `logs/<stamp>-gate-<pkg>.log` ending
`== exit <code>`. Read the `== steps:` line: `skip` is a step that ran nowhere (a package with no `test`
script, `walk`), `0+1skipped` is one that skipped a package, and neither is a pass. A red names its step and
the other four still show. It does not cover c-storage: that gate is `make check` in `services/c-storage/`.

- **The lock is held by someone:** the log says by whom and waits; after 30 minutes it gives up. A lock left behind
  by a killed run clears itself: with no owner file in a folder older than a minute, with a dead owner pid, with a pid
  that is alive but whose command line does not name the owner's script, or with an owner that started over three hours
  ago, the gate logs one `old lock … cleared` line naming the old owner, then takes it (`lib.sh`'s `lock_orphan`;
  nothing is killed). The owner file is one line, `pid=<pid> id=gate-<pid> started=… epoch=… script=… log=…`. A lock
  whose owner's pid cannot be read is still refused on, with the one `rm -rf` that clears it; a live owner is told to
  be waited for, since a healthy full run (6 to 35 minutes) outlasts the 30-minute wait.
- **A one-off script holds the same lock** under its own `ONE_OFF_ID` (`lib.sh`'s `one_off_lock` and
  `one_off_unlock`; the rule is [the gate lock](../docs/conventions/qa.md#the-gate-lock); `ops/one-off-template.sh` is the
  script to copy; `ops/lock-test.sh` holds its cases, which `ops/test.sh` runs). It exports `GATE_HOLDER`, and the gate,
  `ops/full-run.sh` and `walk/run.sh` take a lock whose owner's pid is that for the caller's.
- **A full run is going:** `ops/full-run.sh` holds `.full-run-lock` for its whole time, and `walk/run.sh` stops its
  lanes and ends red when `.gate-lock` appears mid-run. So the gate waits (same loop, same 30 minutes, same refusal
  naming `.full-run-lock`) while that lock exists, and a short check never reddens a long run. A bare
  `walk/run.sh` takes no lock, so a gate cannot wait for it: start the gate when no walk is running.
- **The record of a green whole gate:** a run with no package named that ends green, on a tree clean at its start and at its
  end (not under CI), appends `<code tree id> <commit> <time>` to `gated-trees.txt` in the credo root's logs folder and says so; a red
  run, a package's gate and a changed tree write nothing. [The full run](#the-full-run) reads it to skip the walk and
  visual package checks it would otherwise run first.
- **No package list, or a package.json that cannot be read:** `pnpm check` refuses when `pnpm-workspace.yaml` yields
  no package, and a `package.json` it cannot parse (or no `node`) is a red step, never a skip.
- **A forced red, to see the gate catch it:** break one line in one position, run `pnpm --filter @credo/shared
  check`, put it back. A new export in a file `shared/src/index.ts` re-exports is not a knip red (it is the
  package's public entry); one in a file only the app uses is.

## The logged runner

`ops/logged.sh --name <stem> --expect <minutes> [--quiet <minutes>] [--dir <folder>] -- <command> [<args>…]` runs one command, as given (no `eval`; several steps are `bash -c '…'`), in `--dir` (default the current folder), and the command can no longer go silent. Output goes to the terminal and to `logs/<stamp>-<stem>-logged.log` in the credo root, through `lib.sh`'s `log_start` and `on_exit`, so the log ends on `== exit <n> after <time>`, also after Ctrl-C (130). It prints the expected end as a clock time and the log's path, then every 30 seconds `== still running, 4m30s in, last output 12s ago` (the command's own lines only count, never the beat's); `== quiet for 3m: may be stuck` once the command has printed nothing for the quiet limit (default 3 minutes; it re-arms after the next line); `== past its expected 15 minutes` once. The beat is a background loop that the exit ends along with the command and everything it started, and that ends by itself if the runner's process is gone. When the command ends, a child it left running that still holds its output is waited for 3 seconds, then the command's whole process group is ended and the runner says so on one line; the exit line and the command's own code still come. Ctrl-C ends the group too, at any moment (TERM, then KILL after 3 seconds). The `== run:` line shows every argument after a flag whose name says key, token, password or secret (`--password=x`, `--token x`) as `***`; a secret inside a `bash -c` string is not seen, so a command that needs one takes it on its own pipe, never a prompt on the terminal: the command runs with stdin `/dev/null` and with SIGTTIN and SIGTTOU ignored, so reading the terminal fails with an error instead of stopping it (bash 3.2's `wait` does not return for a stopped job). A command stopped by another means (SIGSTOP) holds the runner, which waits for it, until it is continued or killed; Ctrl-C ends it. The log is written apart from the screen: a follower copies it to the terminal line by line, so a terminal that takes nothing (paused, a pipe nobody reads) delays only the screen, never the log or the command, and the follower is ended 3 seconds after the exit line if the terminal still has not taken it. The watcher ends only on the runner's own `== exit <n> after <time>` line, not on a gate's `== exit <n>` inside the output. A bad call (no name, no expect, no command, `--dir` not a folder) says `== refused: <why>` and exits 2 before anything runs. `ops/logged-test.sh` holds its cases, `ops/test.sh` runs them as one section; `LOGGED_TICK`, `LOGGED_QUIET_S`, `LOGGED_EXPECT_S`, `LOGGED_DRAIN_S` and `LOGGED_GRACE_S` shorten the beat and the limits to seconds for the tests only.

`ops/watch-log.sh (<log> | --name <stem> [--dir <logs folder>]) [--silence <seconds>]` reads such a log and writes nothing, for a session's Monitor. It waits for the log to exist; with `--name <stem>` in place of a path it can be armed before the run, and takes the first `*-<stem>-logged.log` in the logs folder (the credo root's, or `--dir`) that was not there when it started, counting no silence until it comes. It then prints the start line and the expected-end line, then only the `RED` lines, the `FAIL` step lines, `== quiet`, `== past` and `== exit`; when no line has come for the silence (default 90 seconds, three beats) it prints `== watcher: no line for 90s, the runner may be dead`, and when it sees that twice with no line between it exits 3. It exits 0 after the `== exit` line.

## The check queue

Use this when a session is to start a check from the menu below and read its verdict, with no command handed to you for each.

The menu, one table in `ops/check-queue.sh` (`item_plan`); each item's command is an array built from checked values and runs in the named worktree at its tip, under the gate lock, the shared test lock and the load. A check ends at twice its expected minutes and at least 15; a key an item does not use, or needs and lacks, is a refusal.

| Item | Values | Command | Expect | Green adds |
| --- | --- | --- | --- | --- |
| `gate` | `--pkg` `bff` `scripts` `shared` `site` `ui` `visual` `walk` | `bash <worktree>/ops/gate.sh <pkg>` | 1 to 8 by package | nothing |
| `whole` | none | `bash <worktree>/ops/gate.sh` | 12 | nothing: the gate's own record of a green whole gate is kept as today |
| `pins` | none | `pnpm --filter @credo/visual exec vitest run src/resolved.test.ts`, with `RESOLVED_WRITE=1` for this item alone | 3 | nothing changes but `visual/src/resolved.pinned.txt` (any other change reads `void`); the verdict's `pins:` line counts the lines added and removed, and the session reads the diff and commits it |
| `ops-test` | none | `bash <worktree>/ops/test.sh` | 13 | the line `ops/test.sh: all checks passed`: exit 0 without it is `red`, "ended early" |
| `go` | `--service` `c-storage` or `audit-backbone` | `make check` in `<worktree>/services/<service>` | 4 | nothing |
| `walk-only` | `--walk`, `--pass` `fake` or `stack`, `--title` | `bash <worktree>/walk/run.sh <walk> [--fake-look] --only <title>` | 2 on the fake, 5 on the stack | the walk's own `== only: n of m tests green` line beside exit 0; the walk's refusal (exit 2 with a `== refused:` line) reads `refused` with that line |
| `candidate` | none | `bash <the runner's copy>/ops/candidate.sh`, in the runner's own lane | 35 | both GitHub runs ended `success` and were read; the verdict adds `walk:`, `ci:`, `saved:`, `code-tree:` and `lands: yes` or `no` |

The walk is one plain word (`[a-z0-9-]`, at most 40, not starting with a dash) that `walk/run.sh`'s own table judges. The title is one argument of at most 200 bytes with no control character (a tab would break the walk's job list) and not starting with a dash; quotes, `$(…)`, backticks, `;` and spaces are text. Never on the menu: a push of any branch but GitHub's `candidate`, a deploy, the demo, a capture, a one-off, anything else a credential signs. A request's format stays 1: a runner started before an item was added refuses it as "not on the menu", so restart the runner after a change to the menu.

1. Start the runner once, in a terminal of its own that stays open: `cd <credo root>/pre-merge && bash <credo root>/pre-merge/ops/check-queue.sh`. It refuses (exit 2) unless it is started from `<credo root>/pre-merge` on branch `pre-merge` with `ops/` committed and clean, or while another runner lives. It copies `ops/check-queue.sh`, `ops/lib.sh`, `ops/logged.sh`, `ops/candidate.sh` and the two unit files `lib.sh` reads out of git at that tip into `<credo root>/.check-queue/runner-<commit>/` and runs from the copy, so an edit of the working files never reaches it; a change to the runner reaches it only when you start it again. It prints the commit it runs, the versions of node, pnpm and go, and when it ends, then `== idle, <n> queued` every 30 seconds. It ends by itself after 16 hours, idle or not (idle it holds no lock), at `<credo root>/.check-queue/stop` (`check-queue.sh --stop`) or at Ctrl-C, with every lock released, on one `== verdict: the runner ended: <why>` line and `== done`. Its log is `<credo root>/logs/<stamp>-check-queue-runner.log`.
2. The session's three commands, each ending in seconds: `check-queue.sh --request --id cmd-<6 hex> --check <item> <the item's keys> --worktree <credo root>/pre-merge or <credo root>/wip-<slug> --commit <sha>` (exit 0 queued, 2 refused; one line with how many are ahead and the runner's last beat), then one Monitor on `check-queue.sh --wait cmd-<6 hex>` (it prints how long it may wait and until what clock time, then nothing until the verdict whole, exit 0; exit 3 when the runner has not beaten for 90 seconds; exit 4 at its bound of 60 minutes; exit 2 for an unknown id), and `--status` (the beat, the check in hand, the queue, the last five verdicts). `--cancel <id>` drops a queued request or stops the running check; `--stop` ends the runner after the check in hand.
3. The runner takes the oldest request, checks every value again, the copy's checksums (held in its memory since its start; the file beside the copy is a record, never read back) and that the worktree's tip is the asked commit and its tree clean, takes the gate lock and then the machine's shared test lock (`/tmp/claude-<uid>/test-run.lock`) with the one-minute load under 8 (each wait prints its bound and clock time, then a line every 30 seconds, at most 30 minutes, a live holder never cleared), and runs `caffeinate -i bash <worktree>/ops/gate.sh <pkg>` through `ops/logged.sh`, with the switches of your shell unset, Ctrl-C's signal at its default as in a terminal, and its standard input `/dev/null`. A check ends at twice its expected minutes (at least 15), at a cancel or at Ctrl-C, its whole process group with it.
4. The verdict is `<credo root>/.check-queue/done/<id>.verdict`, about ten lines: `exit` is `logged.sh`'s, never a line of the output; `verdict` is `green`, `red`, `refused` (nothing ran, `why:` says why), `stopped` (limit, cancel, Ctrl-C) or `void` (it ran, but the tree moved under it); `read:` names the red step's lines in the log and `seen:` at most ten matching lines, an aid to reading, never the verdict. A request the runner cannot take still gets its verdict file, so `--wait` always ends.
5. The trust, in three lines: the code that runs is the code you run today from the commands page, unread, with your rights; what goes is your presence at each start, so every run is a named commit on a clean `pre-merge` or `wip-<slug>` worktree (never `orch`, never your own), checked again at the end; a request is data (`key=value` lines read with `read -r`, never sourced, never `eval`ed), every command an array of checked values, git run with hooks and fsmonitor off.

**`candidate`, GitHub's check.** It runs in a second loop beside the check in hand, one at a time, taking no lock and no load wait; `--stop` waits for it and `--cancel` stops it. The commit is the tip of a clean `pre-merge` or `wip-<slug>` worktree, or one empty commit on that tip, and holds `main`. The runner's frozen copy of [`ops/candidate.sh`](candidate.sh) then:

- **Pushes** that commit to GitHub's branch `candidate`, by one command written once: `git push --force --no-verify --no-follow-tags --no-recurse-submodules <address> <40 hex>:refs/heads/candidate`, from an empty git folder of its own with no global or system configuration. A `candidate` already at the commit is read, not pushed, so asking again after a lost wait, a sleeping Mac or a dead runner costs nothing.
- **Refuses before the push** (`refused`, nothing sent) a tree not clean, a commit that is neither the tip nor an empty commit on it, one without `main`, a `.github` that differs from that of the commit the runner was started at (restart the runner after a workflow change), and a key shape in the lines or commit messages added since GitHub's own `main` (read at each run; unread, or not in the commit, is a refusal too) (the file is named, never the line; a line holding `EXAMPLE` is left out).
- **Presses** `ci` on `candidate` (the push itself starts `walk`), waits for both runs for up to 45 minutes and saves them in `<credo root>/logs/<stamp>-<id>-candidate/`: each run's jobs, the failed steps' log, the walk's verdict and traces, and on a green whole walk its base pictures (`walk-bases`). A run missing, unread, cancelled or with no step run is never green. A commit whose message holds `Walk-only:` lines is a part: the walk alone, `lands: no`.

The address it may push to and the ssh command are read once, as you start the runner, and printed; a `url.*.insteadOf` setting, a `pushurl`, an address of another shape than `git@github.com:<owner>/<repository>.git` or a `core.sshCommand` in the repository's own config refuses `candidate` for that runner.

`check-queue.sh --lands <id> --worktree <path>` (files only, seconds) says whether `main` may move to that worktree's commit: the verdict is green and whole, the tree is clean, holds `main`, its code is the verdict's (all but the walks' base pictures), and the pictures are exactly GitHub's. The push of `main` stays yours.

**The local demo beside a gate.** While a `gate` or `whole` check runs, the runner pauses the demo's UI watcher (`pnpm local up --watch`, whose rebuilds loaded the Mac) with SIGSTOP once it holds both locks, and resumes it with SIGCONT on every way out of the check (its end, a refusal, a cancel, the limit, Ctrl-C, the stop file), one logged line each naming the pid. It reads only the keeper's pid from `<credo root>/.local-env/handle.json` (the file holds keys: it is never printed), goes on only when that pid is alive and runs `local-main.ts keep <credo root>`, and pauses only a process whose first word is `node`, whose last three words are `local-main.ts up --watch` and whose folder is under the credo root. No demo, a dead keeper or no watcher is one logged line. The demo's servers are never touched and serve their last build; the watcher catches up at the resume. A runner killed hard cannot resume it: its log names the pid, and `kill -CONT <pid>` does.

`ops/check-queue-test.sh` holds its cases on a stand-in credo root (its length is said in the file's own head; `CQ_TEST_ONLY=demo bash ops/check-queue-test.sh` runs the demo's watcher cases alone, about 20 seconds, `CQ_TEST_ONLY=candidate` the candidate cases); `ops/test.sh` runs them as one section. `QUEUE_DIR`, `QUEUE_SHARED_LOCK`, `QUEUE_TICK`, `QUEUE_POLL`, `QUEUE_LIFE_S`, `QUEUE_IDLE_S`, `QUEUE_LIMIT_S`, `QUEUE_WAIT_S`, `QUEUE_STALE_S`, `QUEUE_CAND_TICK`, `QUEUE_CAND_TRIES` and `QUEUE_CAND_LIMIT_S` are for the tests only.

## The check

Use this when you want to know whether ridge is healthy: it ends green, or names each red.

1. `ops/check.sh ridge` (or `ops/check.sh <env> --reads-only`, [on production](#on-production)); it ends `== green`, or names each red. Once the stack holds layer four it also
   reads the BFF's group, the function (its subnet, group and the names of its variables, never the
   values), the UI's bucket and the one commit in `/health`, the function and `index.html`, then makes a
   fresh client `check-<time>` through the tunnel and signs it in through the app's address, as a
   partner would, with no cache in front of `/api/*`. The run deletes that client at its end, green or red; a delete that fails is a `WARN` line, not a red.
   - **needs pnpm install done:** the client is made by `scripts/`, run under Node.
   - **no services/c-storage/bruno, or the wrong Bruno CLI:** merge `main` in, or install 4.2.0.
   - **something already answers on the check's local port:** free it, or set `CHECK_LOCAL_PORT`.
   - **a key is in this log:** delete the log, then replace the key the line names with
     `ops/keys.sh <env> <key>` ([the keys](#the-keys)); never by deleting `keys.env`, which leaves the function on the
     old key.
   - **the activity log's copy:** on the home box it also reads the log's newest entry (the first ten characters of the last
     row's id, a ULID's time part, minted at the insert and not the caller's `created_at`; read on the box from the live
     file, read-only, no content) against its own path in the bucket; a restart changes the file with no entry, so the
     file's own change is not read. A red names the fault: the newest entry not read, no copy, the newest copy behind the
     newest entry by over five minutes, an entry five minutes old or more that the copy does not hold (newer than the
     newest copy by over ten seconds: "the last entry, N s ago, is not in the copy"; the records' copy says the same of the
     last write), no full copy, or the newest full copy over six days old. A log with no entry yet is no lag, and the green
     line says the lag was not read. A box added is skipped: it runs a log nobody writes.
   - **the function does not hold the photo store's three settings:** the box's `/etc/c-storage/photo-store.env` is
     missing or incomplete ([the photo store's file](#the-photo-stores-file)).
   - **the box's private address is in this log:** the line names what matched, and it is not a key:
     redact it in this log (nothing is replaced), and find which step printed the address.

## The tunnel

Use this when you must reach ridge's storage service from this Mac with test data only: it holds a local door open until you stop it.

Holds `http://127.0.0.1:3192` open to ridge's c-storage, in your own AWS session, until Ctrl-C or the
endpoint's hour. Only test data goes to ridge through it, never a client's, and the command accepts no environment but
`ridge`, until the guard that refuses a client's stack exists. The why is
[the plan](../docs/plans/2026-10-28-ridge-tunnel.md).

1. `ops/tunnel.sh ridge`, from a worktree at `main`. Wait for the `ready:` lines; the run says ready
   only once `/health` names a commit of `main`, and writes
   `ridge-tunnel.yml` in the folder `services/c-storage/bruno/environments/` (0600, git-ignored) with ridge's keys and a fresh
   service's.
2. In Bruno, open the collection `services/c-storage/bruno`, pick the environment `ridge-tunnel`: Health, then
   the collection once. Or `curl http://127.0.0.1:3192/health`. Use `127.0.0.1`, not `localhost`.
   - A second collection run in the same session answers 409 at its register; run the tunnel again
     for a fresh service.
   - Records saved stay on ridge, and no one can read them after the run: the service's key leaves
     with the file.
3. Ctrl-C. The log ends on `ok   no key in this log` and `== exit 130`, and `environments/` holds no
   `ridge-tunnel.yml`.
   - **something already answers on 127.0.0.1:3192:** another run is open, or a killed one left its
     ssh: `lsof -nP -iTCP:3192 -sTCP:LISTEN`, then stop that ssh (its endpoint ends it within the
     hour anyway).
   - **a keys file left by a killed run (`kill -9`):** the next run replaces it and says so; delete
     `ridge-tunnel.yml` by hand if there is no next run. The same kill leaves the run's scratch folder
     `credo-ops.*` in your temp folder, holding the Instance Connect private key it pushed (valid 60
     seconds after the push, so already useless); delete the folder.
   - **/health names no commit, or a commit main does not hold:** nothing was written; release
     `main` (push `deploy/<env>`, [the deploy job](#the-deploy-job)) and run again.
   - **the tunnel dropped:** the endpoint's hour ended, or the box rebooted (the drill does); run it
     again. The keys are already gone.
   - **a key is in this log:** as in [the check](#the-check).
   - `channel N: open failed: connect failed` while c-storage restarts is harmless.

## Adding a box

Use this when a stack needs another box, or one must be taken out: a box is added by naming it, and taken out with its records disk snapshotted first.

A box is added to the environment's one stack by naming it, never by a stack of its own: `ops/env.yml` holds the home
box (`Box`) and one block for each name in the list `MoreBoxes` (`Fn::ForEach`), and `ops/test.sh` holds that block equal
to the home box's but for its names ([the plan](../docs/plans/2026-11-11-pooled-shape.md#the-steps), decision 10). A name
is a lowercase letter, then lowercase letters and digits, 16 at most, never `home`, none twice; it is also the box's path
in the copy's bucket (`<name>/records`).

1. `ops/stack.sh env <env> --more-boxes b2 --plan`, and read it as [a change to a template](#a-change-to-a-template): it
   adds the box (`MoreBoxb2`), its role and profile, its records disk and the disk's attachment, and three outputs
   (`MoreBoxb2Id`, `MoreBoxb2Address`, `MoreRecordsVolumeb2Id`), and leaves the home box and everything else as they are. Anything
   changed or replaced, stop. The flag names the **whole** list: `--more-boxes b2,b3` on a stack holding `b2` adds `b3`,
   and a run without the flag keeps the list the stack has. A name that comes back may find the copy an earlier box of
   that name left under `<name>/records/` in the bucket; the run deletes it before the change set executes (a blank disk
   beside a copy is a restore, never a fresh start, so a release would refuse), and `--plan` shows the path, its count and
   its newest time first.
2. Run it again without `--plan`. The new box is empty: no release has been to it.
3. `ops/release.sh <env>` goes to the home box and then to each box added, each its own run with its own log
   (`...-release-<env>-b2.log`); `ops/release.sh <env> --box b2` is that one box alone.
4. `ops/app.sh <env>` opens each box in turn, makes the BFF's service in its c-storage and hands the back end every box in
   `STORAGE_BOXES` (names, addresses and keys, never printed). A box that does not answer stops it before any setting of
   the function is written. **A key run (`ops/keys.sh`) sets the function's environment without `STORAGE_BOXES`**, so
   after one on an environment that holds a box added, run `ops/app.sh <env>` again (open item 448).
5. `ops/check.sh <env>` reads the home box whole and then each box added, alone; `ops/check.sh <env> --box b2` is one box
   alone. `ops/tunnel.sh <env> --box b2`, `ops/drill.sh <env> --box b2` and `ops/restore.sh <env> --box b2 --onto-blank` take the box in the same way.
6. Taking a box out is a removal. First write down the box's id and zone (the stack's output `MoreBox<name>Id`, which
   goes with the box). Then `ops/stack.sh env <env> --more-boxes none --plan` (or the list as it should be): **never a
   blank list**, which AWS reads as one empty name, so no box is the word `none`. The fence refuses the removal and
   names the five (`MoreBoxb2`, `MoreBoxProfileb2`, `MoreBoxRoleb2`, `MoreRecordsAttachmentb2`, `MoreRecordsVolumeb2`),
   and a sixth, its start schedule `MoreBoxStartb2`, while the night is on;
   it passes when each is named with `--take`. What is left: the instance and its root disk are kept, and the records
   disk is **snapshotted and then deleted** (its policy is `Snapshot`: AWS, "CloudFormation creates a snapshot for the
   resource before deleting it"), so a snapshot stays and bills until `aws ec2 delete-snapshot` removes it. A company
   still on the box is not moved by this: move the companies off first. **The box's copy goes in the same run:** once the
   stack's update completes, every object under `<name>/records/` in the copy's bucket is deleted and the path is read
   back empty (a delete that fails ends the run red, naming the path, and the next add of that name clears what is
   left), and `--plan` shows the path, its count and "is deleted after the update" first; the bucket's own rule would
   have expired it only seven days after its last write. The snapshot of the records disk is not part of this and
   stays until you delete it. To find the instance left, look it up by **its
   own tag**, `aws ec2 describe-instances --region ap-southeast-5 --filters Name=tag:Name,Values=credo-<env>-<name> --query 'Reservations[].Instances[].[InstanceId,Placement.AvailabilityZone,State.Name]' --output text`;
   the tag `credo-<env>` alone is the home box, which is running in the stack and is never the one to stop or remove.
   Then follow [a retained box](#a-retained-box) from its step 2, with that instance's id, and
   [a left-behind volume](#a-left-behind-volume) for the disk.

The deploy role needs no change for a box added: it pushes a key to any instance tagged for its environment and opens the
tunnel to its subnet's range. No alarm watches a box added (open item 447).

**What the template's comments on the added boxes said** (`ops/env.yml`, moved here whole):

- **The loop's boxes.** The box (Box), its role and profile, its records disk and the disk's attachment, once for each name in MoreBoxes: ops/test.sh holds the body equal to the home box's block but for its names (case 12). A box added joins BoxGroup, so the rules into it already hold. The box's path in the copy's bucket is its name, and its role reaches that path alone. The ids have a stem of their own (More), so no name, an empty one included, makes one equal to the home box's, and the word none (no box) keeps them all out (HasMoreBoxes).

## Reading what the fence kept

Use this when a box or a disk survived a delete or a replacement: it says what was kept and how each path would go.

`Box` carries `RetainExceptOnCreate` on a stack delete (it retains on every act but the rollback of its own creation, which deletes a box that never served) and `Retain` on a replacement, and its root disk carries
`DeleteOnTermination: false` (`ops/env.yml`, the comment above `Box`). That keeps a disk. It does not
make the records come back, and **nobody has done either path below**: every step is written from
what `ops/lib.sh`, `ops/release.sh`, `ops/c-storage.service` and `ops/env.yml` show, and a step marked
*untested* is a guess from AWS's or systemd's documented behaviour, not something seen on a box. Whether
the continuous copy has run on ridge is in [`docs/products.md`](../docs/products.md); the paths below are for a
bad day before a client's records have a copy read back. The
first real run of either path is a drill, and until then treat these as notes for a bad day, not a
rehearsed procedure. Region `ap-southeast-5`, your own AWS session, every `aws` line yours to run.

The file to read in both is `/var/lib/c-storage/c-storage.db` (`DB_PATH`, `ops/c-storage.service`); on a box
that has had a release with the copy it sits on the records disk, mounted where the state directory resolves.
The unit is `DynamicUser=yes` with `StateDirectoryMode=0700`, so only root reads it: `sudo` on the
box (`ops/release.sh` uses `sudo` for everything). *Untested:* systemd documents that a dynamic-user
service keeps its state under `/var/lib/private/c-storage`, with `/var/lib/c-storage` a link to it.

### A retained box

The stack was deleted (or a replacement set the old box aside) and the instance is still running,
outside any stack.

1. Find it. `BoxId` was a stack output and went with the stack, so look the instance up by the tag
   `ops/env.yml` gives it, `Name` = `credo-<env>` (for a box added, `credo-<env>-<name>`, and only that: `credo-<env>` is the
   home box, which a stack still holds):
   `aws ec2 describe-instances --region ap-southeast-5 --filters Name=tag:Name,Values=credo-<env> --query 'Reservations[].Instances[].[InstanceId,Placement.AvailabilityZone,State.Name,LaunchTime]' --output text`.
   After a replacement two boxes carry the name: the older `LaunchTime` is the retained one. *Untested:*
   that the tag survives on a retained instance (the tag is the template's own property, so it should).
2. Do not use `ops/tunnel.sh`, `check.sh` or `release.sh` on it: `box_open` reads `BoxId` from the
   stack and stops with "stack <env> does not exist" (`ops/lib.sh`). Do by hand what `box_open` does:
   a throwaway key (`ssh-keygen -t ed25519 -N '' -f <keyfile>`), then
   `aws ec2-instance-connect send-ssh-public-key --instance-id <id> --availability-zone <zone> --instance-os-user ec2-user --ssh-public-key file://<keyfile>.pub`,
   then within 60 seconds
   `ssh -i <keyfile> -o IdentitiesOnly=yes -o ProxyCommand="aws ec2-instance-connect open-tunnel --instance-id %h" ec2-user@<id>`.
   *Untested:* that the endpoint (the network stack's, which an environment's delete leaves) still
   reaches it. The way in is `BoxGroup`'s port-22 rule, and `BoxGroup` is in the stack that went:
   the kept instance still uses it, so a delete is expected to stop there, but nobody has seen it.
   If the group is gone, the box has no way in, and the way to read it is to stop the instance, detach its disk and follow the left-behind volume below.
3. On the box, stop the service so the file is whole (`sudo systemctl stop c-storage`): the memo
   says a copy taken while it runs can miss commits held in the `-wal` file
   ([the memo](../services/c-storage/docs/memo/c-storage.md#a-second-copy-follows-the-file-within-a-second)). Then
   `sudo ls -la /var/lib/c-storage/` and expect the `.db` file with no `-wal` beside it. *Untested:*
   that a clean stop leaves it so; if a `-wal` is there, copy the whole folder and keep all three files.
4. Copy it out over the same connection, the way `ops/release.sh` sends files the other way:
   `ssh <the options above> ec2-user@<id> 'sudo cat /var/lib/c-storage/c-storage.db' > <local file>`,
   then `sudo sha256sum` on the box against `shasum -a 256` here. Both sums equal is the only proof
   the copy is the file.
5. Reading the copy is *untested and unwritten*: `DB_PATH` is the one setting that names the file, so
   pointing a local c-storage at the copy is the expected way, but the keys in
   `/etc/c-storage/keys.env` (root's alone, on the box) are what a client of it needs, and no step here
   has been tried.
6. Only after step 5 has read real records, remove the box. Nothing removes it for you, and it bills.

Running `ops/stack.sh env <name>` again does **not** bring the old records back: it makes a new box
and a new, empty database beside the retained one.

### A left-behind volume

The instance was terminated (console, or any act outside CloudFormation) and its disk is still there,
status `available`.

1. Find it: `aws ec2 describe-volumes --region ap-southeast-5 --filters Name=status,Values=available --query 'Volumes[].[VolumeId,Size,AvailabilityZone,CreateTime]' --output text`.
   The records are on the **records disk**, a separate whole-disk XFS volume tagged `Name` = `credo-<env>-records`
   (`RecordsVolume`, `ops/env.yml`; a stack delete snapshots it too). The root disk, picked by the stack's
   `VolumeSize` and a `CreateTime` close to the box's launch, holds only `c-storage.db.moved`, the records as
   they stood before the copy began, which is old.
2. Launch any instance in the same zone and attach the volume to it as a second disk
   (`aws ec2 attach-volume --volume-id <id> --instance-id <new> --device /dev/sdf`). The disk is
   encrypted under the account's default EBS key (`ops/env.yml` sets `Encrypted: true` and no key id),
   so the same account reads it. *Untested:* a way in to that instance: the repository only shows a box
   reached through the endpoint with `BoxGroup`'s port-22 rule, so the easy case is a new instance in
   the same subnet with that group, which exists only while the environment stack does.
3. On it, find the disk with `lsblk`. The records disk has no partition table: mount the whole device
   read-only, `sudo mount -o ro,nouuid /dev/<device> /mnt` (XFS refuses a second filesystem with the
   running root's id, hence `nouuid`). *Untested, expected.* A root disk is mounted the same way on its root
   partition, for the old file only.
4. Stop at `/mnt/c-storage.db` on the records disk (`/mnt/var/lib/private/c-storage/c-storage.db` on a root
   disk from before the move): copy and compare as in the retained box's step 4. Nothing was running on it, so
   no `-wal` is expected beyond what the last stop left.
5. Remove the volume and the helper instance when the copy has been read, not before.

## The drill

Use this when a new box is in, or its unit or templates changed: it breaks the known state on purpose and checks it comes back.

Once on a new box, and again when the unit, the templates or the box change. It breaks the known
state, so release first.

1. Break the known state on purpose:

   ```
   ops/drill.sh ridge
   ```

   You will see three checks read green: the store killed and back, the box rebooted and back, and a restore of the newest copy holds the code registered seconds before, and a restore to a moment before it does not. Then `next: ops/check.sh ridge`.
   - **the box did not come back:** wait, then run `ops/check.sh ridge`; the reboot may be slow.
2. `ops/check.sh ridge` reads green again.

## Restoring the records

Use this when records are lost or wrong, or before you trust a copy: it brings the newest copy back to a new file, or onto the live one.

The records are copied to the bucket a second at a time ([the plan](../docs/plans/2026-11-11-continuous-copy.md)), and the activity log's file the same way, to its own `<box>/activity` path in that bucket (`ops/litestream-log.yml`).
The check (`ops/check.sh`) reads both copies, the log's on the home box alone, on the same limits. It goes red when the newest copy lags the last write by over five minutes, when a write five minutes old or more is not in the copy at all, or when the records disk has under 1 GiB free. It also goes red when the newest full copy is over six days old. c-storage keeps the time
of its last write in memory only, so right after a restart (every release is one) there is none to compare
with: the check then says plainly that **the lag was not read** and does not say the copy holds the last write.
The drill reads the copy for real.

1. `ops/restore.sh <env>` writes the newest copy to a new file, `restored-<stamp>.db`, on the records disk, and
   touches nothing live. `--at <time>` (such as `2026-11-12T10:00:00Z`) restores the records as of that moment.
2. To put a restore in place, `ops/restore.sh <env> [--at <time>] --onto-live`: c-storage stops, the live file and
   its companions are moved aside (`c-storage.db.aside-<stamp>`, never deleted), the restored file takes the live
   path and c-storage starts again. Refused on an environment that may hold real data ([on production](#on-production)):
   restore to the new file there, look at it, and swap it in by hand from the box, with c-storage stopped.
   - **a records disk that holds no `c-storage.db`, while the bucket holds a copy** (a replacement box, or a
     disk made blank): a release refuses it, blank or mounted by hand alike, and names the one path:
     `ops/restore.sh <env> [--at <time>] --onto-blank [--box <name>]` (on a box added, the refusal names the
     box). It formats a disk with no filesystem, mounts it at the
     records path and restores the newest copy (or the copy as of `--at`) onto it, with c-storage stopped and
     never started in between; it runs on any environment, since nothing live exists there, and refuses a
     c-storage that is running, a filesystem other than XFS and a disk that already holds a `c-storage.db`.
     Then release again. **Never release before the restore, and never format the disk by hand first:** a
     c-storage started over an empty disk makes an empty database, and [Litestream](../docs/partners/words.md#litestream) then saves it over the newest
     copy. Not yet walked on a real blank disk.
   - **no file written:** the role may list and read the bucket; read the log's last lines for Litestream's words.
   - **the activity log:** `ops/restore.sh <env> --log [--at <time>] [--box <name>]` does the same for the log's file from its own
     path in the bucket: by default a new file, `restored-<stamp>.db`, beside the live one in the log's folder, touching nothing
     live, with the restored file's count of entries and its newest entry's time printed; swapping it in is by hand, from the box,
     after looking at it (`--onto-live` is the records' alone). After a lost box, a log folder with no `audit-backbone.db` while the
     bucket holds its copy is refused by a release (nothing started): `ops/restore.sh <env> --log --onto-blank [--box <name>]`
     restores onto the empty folder before the log ever starts, then release again (a folder that holds `audit-backbone.db`, or a leftover `-wal` or `-shm` of it, is refused: move it aside first). The restored file is owned as its folder is (the unit's user's where the folder was kept from an earlier start, root's in a folder just made; systemd re-owns a state folder's contents at a start only when the folder's own owner is not the unit's user, so a root-owned file in a kept folder would stay root's and the log could not open it); `--onto-blank` for the records does the same on the records path.
3. To put **one company** of any environment back to a moment and leave its neighbours as they are now,
   `ops/company-restore.sh <env> <code> [--at <time>]` (`--at` an RFC 3339 time within the last 30 days; without it, the newest
   copy): it reads the named company's and its first neighbour's records and fingerprints them, prints what goes (the named
   company's records since that moment are replaced, its people, passwords, sign-ins and sessions go back with them, it is held with a `copying` mark so every call of the company is answered 503 until the copy ends (a run cut off leaves the company closed until the command its `WARN` line prints is run), its activity log keeps every entry, its photos are untouched) and asks for the
   company's code typed, then restores the box's file to a new file, serves it with a second c-storage on
   the box's loopback for the run alone (ended by a `timeout` of 15 minutes and at the run's end), copies the named company
   back (`copy-company`), and reads the compare at 0 and the neighbour's fingerprint as it was. Nothing is written to prove it.
   The restored file is removed at the end; if the connection is gone by then, a `WARN` line in the log names the file and the time the second c-storage ends by itself. A neighbour whose own people write during the run reads as changed: read its count.
## The watch

Use this when an alarm has gone to the topic, or you set up where alarms go: it names the alarms and what each means.

The alarms of an environment all go to one topic, `Alerts`: the app's calls failing inside (`AlarmCalls` counts the back end's own `request completed` log lines answered at 500 or above, in `BffCallErrorsFilter`: a deployed page's calls are sealed in a 200, so the API's own `5xx` never sees a handled 503 or a route's 500, as [the index](../docs/README.md#where-the-system-answers-faster-than-any-file) says; each line of a company's call names the company by its minted `company` id, so the log says whose calls failed), the front gate refusing calls (`AlarmGate`: `ApiGateFilter` counts the access log's `429`s, calls the back end never saw),
the back end's own errors, the back end refusing work under load (its function's `Errors` and
`Throttles`), the box failing its health check (`StatusCheckFailed`), and `AlarmLostEntry`: one or more
activity entries the back end could not write in five minutes (the change stands, its entry is missing from
the history; the metric counts the function's `audit entry lost` log lines), and `AlarmSignUp`, which tells credo that a company
asks to start (below); and the watch's `AlarmWatch` and `AlarmWatchSilent` (below). While the stack's `NightStop` is on,
`AlarmStart` sends one message when the morning start fails: start the box with `ops/night.sh ridge start`
([ridge asleep at night](#ridge-asleep-at-night)). Each alarm, and its return to
normal (`AlarmSignUp` sends none), goes to the topic. With a Slack workspace ID and a channel ID the stack also makes AWS's Slack
app's channel configuration, which carries the topic into your channel; with neither, the topic and the
alarms exist and tell no one, and the output `Watch` says `alarms reach no one: no Slack channel`.
Neither ID is a credential, and neither is written into any committed file.

**The watch of the copy and the two disks** (`AlarmWatch`, `AlarmWatchSilent`). The back end's own function is the watch: AWS's scheduler (`WatchSchedule`) hands it a `watch` event every 10 minutes (9:00 to 21:50 +07 with the night on, so a sleeping box raises nothing), and `bff/src/watch.ts` reads c-storage's `/api/status` (the records disk and the system disk, each warned under twice the release's floors, `FLOOR_RECORDS_MB` and `FLOOR_DISK_MB`, held equal by a test) and lists the two folders of the daily full copies in the copy's bucket (`Box/records/0009/`, `Box/activity/0009/`, signed with the function's own role, which may list those two folders and read nothing). It writes one `watch` line a run with the numbers and one `watch fault` line a fault, in `ops/check.sh`'s words; a store that does not answer, a listing refused or a watch past 6 seconds is a fault. `AlarmWatch` rings on a fault in ten minutes (run `ops/check.sh <env>`); `AlarmWatchSilent` rings when no `watch` line came in 30 minutes (with the night on a silence is ignored, since the schedule sleeps with the box). A full copy not made for 26 hours is a copy that stopped (the daily heartbeat gives each file one a day), so this alarm sees a stopped copy within a day; the five-minute lag stays `ops/check.sh`'s, read at every deploy. The box reaches neither CloudWatch nor Slack, and AWS's own agent would need two paid endpoints: this function reaches the box (its two ports) and S3 (tcp 443 out, `BffGroup`'s third rule: the subnet's only route out is S3's free gateway endpoint, so nothing else answers) instead. Cost: under a dollar a month an environment. Not covered: the log's own lag, the box's processor credits, an added box's disks.

**Proving an alarm on an environment.** `ops/fire-alarm.sh <env> calls|gate|lost-entry|watch` writes one test line shaped as the back end's finished call answered 503, the access log's 429, the lost entry or the watch's fault, into a log stream of its own in the matching group, then reads the alarm's own history every 30 seconds until it changes to ALARM (at most 8 minutes, 16 for `watch`, whose alarm reads ten-minute periods, a line each 30 seconds). An alarm already in ALARM is refused before any line is written; it turns OK by itself some 15 to 20 minutes after its last line. Its message should reach the Slack channel.

1. Your Slack steps, once (from AWS's page "Tutorial: Get started with Slack"):
   1. In Slack, make a **private** channel: the alarms are yours, and the workspace may hold the
      partners who post their answers there. Name it as you like.
   2. In Slack's left pane choose **Automations** (or **More**, then **Automations**), **Browse Apps
      Directory**, find **Amazon Q Developer in chat applications**, choose **Add**.
   3. In the channel, type `/invite @Amazon Q`, then choose **Invite Them**.
   4. In AWS's console, open **Amazon Q Developer in chat applications**; under **Configure a chat
      client** choose **Slack**, then **Configure**. Slack's authorisation page opens: pick your
      workspace at the top right, choose **Allow**. You will see the **Workspace details** page.
   5. Copy the workspace ID from **Workspace details**, and the channel ID from Slack (right-click the
      channel, **Copy Link**: the ID is the end of the link). Make no channel configuration in the
      console; the stack makes it.
2. The stack run, from a worktree at `main`, with both IDs in the environment of that one command
   (`CREDO_SLACK_WORKSPACE_ID` and `CREDO_SLACK_CHANNEL_ID`): `ops/stack.sh env ridge --plan`, read
   the change (a topic, its alarms, a channel and its role added, nothing changed or removed), then
   the same without `--plan`. The log ends `== exit 0` and its outputs read `Watch = alarms reach
   Slack`.
   - **One ID without the other** is refused before any change set: a lone channel ID makes no channel.
   - **`none` for one ID and a real ID for the other** is refused too: the template then makes no
     channel and the run would still end 0.
   - **Neither ID given on an update** keeps the stack's values. `none` and `none` turns the channel
     off; on a stack that holds a channel that is a removal, which the guard refuses unless the run
     takes `--take AlertsChannel --take AlertsChannelRole`.
   - **A workspace ID changed later** is two runs, not one: the workspace ID and the configuration's
     name are both fixed at creation, so a replacement would create the new configuration while the
     old one still holds the name, and the update would fail and roll back. First `none` and `none`
     with both `--take` flags above, then the new IDs.
3. The forced alarm, once the app answers on the environment: the calls-failing alarm is put into its
   alarm state by hand (`aws cloudwatch set-alarm-state`, in your own AWS session). Two messages
   follow in the channel, the alarm and, at the next five-minute evaluation, its return to normal.
   The alarm's history shows each action run. A forced alarm proves the path from alarm to channel,
   not the metric under it.
   The lost-entry alarm was proved on ridge on 2026-12-09, the metric included: one test line in the back end's log put
   it in ALARM about a minute later and its message reached Slack. It turned OK by itself about 16 minutes after its
   last line, not five.

**A company asks to start** (`AlarmSignUp`, 6a of the pilot's sixth story, decided 2026-12-13). The back end's network has no way out,
so it cannot call Slack or send mail; its log lines leave without one. The sign-up route writes one fixed line, `company asks to
start` (`bff/src/sign-up-log.ts`), once a request is saved and none for a refused one; it holds no name, code or phone. The
filter `BffSignUpFilter` counts it by its `msg` (`SignUpsSent`), and the alarm sends to the topic `Alerts` when a minute holds
one or more, its text its own (`${Env}: a company asks to start. Open the operator's console, Companies, and call it.`), so it
cannot hold anything of the company. No return to normal is sent. Its limits: it arrives a minute or two after she presses; a
second company within the next minutes raises no second message, and the console lists both (it reads the list again each
time the operator comes back to the window); with no Slack channel, and on a laptop, nothing is sent; while ridge's box sleeps
the sign-up itself says the service is unavailable. It costs at most 0.40 USD a month an environment at AWS's list price and
needs one stack run (`ops/stack.sh env ridge`) after `main` has moved, and no new credential. `ops/test.sh` holds the filter's
words to the back end's (`sign_up_words_guard`), as the lost entry's.

**AWS's wording and the missing-data choice**, as `ops/env.yml` quoted them before the template was cut under the size limit:

- **The calls alarm** (before the 2026-12-22 change, when it read the API's `5xx`). AWS: "The number of server-side errors captured in a given period." (5xx) https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-metrics.html Now it reads the count of the back end's own log lines (`BffCallErrorsFilter`), and `AlarmGate` the access log's `429`s; `ops/test.sh` holds both filters' words to what the back end and the stage's format write (`call_words_guard`).
- **The back end's errors alarm.** AWS: "Errors - The number of invocations that result in a function error. Function errors include exceptions that your code throws and exceptions that the Lambda runtime throws." AWS: "FunctionName - View aggregate metrics for all versions and aliases of an Event Function." https://docs.aws.amazon.com/lambda/latest/dg/monitoring-metrics-types.html https://docs.aws.amazon.com/lambda/latest/dg/monitoring-metrics-view.html
- **The back end's throttles alarm.** AWS: "Throttles - The number of invocation requests that are throttled. When all function instances are processing requests and no concurrency is available to scale up, Lambda rejects additional requests with a TooManyRequestsException error." https://docs.aws.amazon.com/lambda/latest/dg/monitoring-metrics-types.html
- **The box alarm.** AWS: "StatusCheckFailed - Reports whether the instance has passed all status checks in the last minute. This metric can be either 0 (passed) or 1 (failed)." AWS: "InstanceId - This dimension filters the data you request for the identified instance only." https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/viewing_metrics_with_cloudwatch.html
- **The box alarm and a stopped box.** A stopped box reports nothing, so missing data keeps the alarm's state (AWS: "ignore: The current alarm state is maintained", "Configuring how CloudWatch alarms treat missing data"): the night's stop sends no message at 22:00 and none at 9:00. A box that fails its status check still reports 1 and still alarms. What it gives up: a box stopped by a person in the day raises nothing, and every such stop is now ops/night.sh's. Only with the night on (HasNight): with it off nothing stops the box at night, so missing data is read as down (breaching, its value before the night stop) and a box stopped or gone still warns.
- **The start alarm.** AWS: "TargetErrorCount - The total number of invocation attempts that returned an error from the target" (EventBridge Scheduler's own metrics, namespace AWS/Scheduler, dimension ScheduleGroup) https://docs.aws.amazon.com/scheduler/latest/UserGuide/monitoring-cloudwatch.html
- **The Slack channel.** AWS: "The AWS managed 'AdministratorAccess' policy is applied as a default if this is not set." https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-resource-chatbot-slackchannelconfiguration.html So the guardrail is set, to AWS's managed deny-all. AWS: "AWSDenyAll ... Description: Deny all access." https://docs.aws.amazon.com/aws-managed-policy/latest/reference/AWSDenyAll.html

## The ops job

Use this when the ops job in CI is red, or you change a script: it says what the job lints and tests, and what it needs installed.

CI lints the scripts (ShellCheck 0.11.0, installed in the job from its release) and templates
(cfn-lint), and runs `ops/test.sh`: the guards on hand-written input (the change-set filter among
them), `app.sh`, `keys.sh` (each of the four keys replaced, the old one read back refused), `operator.sh` and `root-password.sh` whole on stand-ins for aws and ssh, and the `/health` check against
the real c-storage, built there, so Go must be installed. In CI the three own-files (`logged-test.sh`, `lock-test.sh`, `check-queue-test.sh`) run as steps of their own, streamed, each under its own cap, and `ops/test.sh` skips them when `OPS_TEST_OWN_FILES=apart`; with it unset they run inside it. The guards also need Ruby (reads `env.yml`
as JSON), Node (the CloudFront Function, the scripts under `scripts/`) and `pnpm install` done.
Run the same three before pushing an `ops/` change:

1. `shellcheck -x ops/*.sh walk/*.sh services/*/scripts/*.sh`
2. `cfn-lint ops/network.yml ops/github.yml ops/env.yml`
3. `bash ops/test.sh`, which also reads `deploy.yml`: its branches, its gate, that `ci.yml` deploys nothing,
   `!env.ACT` on each step, `needs`, the environment, the single concurrency and its `cancel-in-progress`,
   no `continue-on-error`, the Region, and the account id's mask.

Under `act` two things are act's own, not the scripts': the `check` job's "Post actions/setup-go"
fails (act's copy of the action lacks its cache-save module, and its cache server is unreachable),
and `ops/test.sh` prints `== skipped: the repository's .git cannot be read here` instead of reading
the ignore rule, because the copied worktree's `.git` names a folder of the Mac. A third, rarer one:
four jobs clone and copy the same action at once, and one's "Main actions/setup-go" can fail at
once (about 100 ms) with `lstat .../.cache/act/actions-setup-go@.../package-lock.json: no such file
or directory`, a copy that raced another's. A reader tells it from a real failure by that line and by
the step failing before it ran any of the action's own code (no `Setup go version` line); the same
step was green in the runs before. Another is the Mac's network: the `e2e` job's `go build` can fail with `Get "https://proxy.golang.org/…": dial tcp …:443: i/o timeout` (a module download), which GitHub's runner does not hit; the line itself is the proof, and the job is green when it is run again with the network. Any other red there is real, and a test that times out under act's
parallel jobs is a defect in the test (QA rule 6): it is made to do less, never given more time;
GitHub's run reads the rule.
