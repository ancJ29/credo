---
partner_page: docs/partners/operator-console.md
---

# Operator guide: every task, its command, what you see

For the operator who works only in the console, the plain version is [what the operator does in the console](partners/operator-console.md).

## At a glance

One page for whoever runs credo: a system admin at a terminal, an operator in the console at `/operator`.
Find the task, paste its block, read the line under it. A task marked **in the console** is done by hand
in the app; one marked **no command yet** has none anywhere in this repository. The why of every step is
in the runbook, [`ops/README.md`](../ops/README.md), and where the two differ the runbook wins.

| You meet it                                    | Section                                      |
| ---------------------------------------------- | -------------------------------------------- |
| once, on a new machine, account or environment | [Once, the first time](#once-the-first-time) |
| any day                                        | [Everyday](#everyday)                        |
| a change to ship                               | [A change to ship](#a-change-to-ship)        |
| a client or a demo copy                        | [A client](#a-client)                        |
| the people who run credo                       | [Operators](#operators)                      |
| ridge down for the weekend and back            | [Ridge down and back](#ridge-down-and-back)  |
| something wrong                                | [Something wrong](#something-wrong)          |
| records to put back                            | [Restore](#restore)                          |
| more room for companies                        | [More boxes](#more-boxes)                    |

Ridge is the one shared environment on AWS where somebody can check a piece without reading its code; a
piece's card is in [Check a piece yourself, without code](partners/what-credo-has.md#check-a-piece-yourself-without-code).
When it is down, its records are gone and the demo copies with them.

Every block finds the project's folder by itself, so you can paste it from any folder inside a checkout
of this project. Every block runs from the `main` folder and reads `ops/` there. Each script fetches
`origin/main` itself and stops, changing nothing, when the code in that folder is not the same as
`origin/main`'s; it then prints one line, `the code here (tracked and unignored files under every path ci.yml checks, and .gitignore) differs from origin/main's: run the scripts from a worktree at main, never unreviewed ones`, and it counts an edit you have not committed as a difference too.

Every script writes its log to the `logs` folder of the project's root and ends it on `== exit` and the
code. A line `RED` or a `== red` in it is the thing to read first.

## Once, the first time

### What the terminal needs

None of these is a block to paste:

- An AWS session for the account, opened in that same terminal.
- `gh` logged in with rights on the repository (`gh auth login` if it is not).
- The [first-time setup](first-time-setup.md) done, and `jq`.

### The Bruno command line

```sh
npm install -g --ignore-scripts @usebruno/cli@4.2.0
```

You will see npm add one package. Checking ridge and bringing it back refuse to start without exactly this
version.

### Bring the `main` folder up to date

```sh
cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/main" && git pull --ff-only origin main
```

You will see git fetch and move `main` forward, or say it is already up to date. If instead `main` holds
commits GitHub lacks (merged here, not pushed), the pull changes nothing and the difference stays: the fix
is a push, which is your decision, not a step on this page.

### The region, for the `aws` blocks

In each terminal you paste an `aws` block into:

```sh
export CREDO_REGION="$(sed -n 's/^CREDO_REGION=${CREDO_REGION:-\(.*\)}$/\1/p' "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/main/ops/lib.sh")"
```

You will see nothing; `echo "$CREDO_REGION"` then prints the region the scripts pin in `ops/lib.sh`.

### The network

```sh
cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/main" && bash ops/stack.sh network
```

About 5 minutes. The log names the stack made, its outputs and `internet gateways on the VPC: 0`.

### GitHub's provider

```sh
cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/main" && bash ops/stack.sh github
```

About a minute. When the account already has the provider, the log says `found already there` and makes no
stack.

### An environment

Every step for a new environment, from nothing, is one page: [make a new environment](partners/new-environment.md).
The command below makes or updates ridge's stack alone.

```sh
cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/main" && bash ops/stack.sh env ridge
```

About 5 minutes. The run ends on `ok   no key in this log`, or on a `RED` line.

### A company's own address: the certificate

```sh
aws acm request-certificate --region us-east-1 --domain-name '*.<domain>' --validation-method DNS
```

You will see the certificate's ARN. Put its validation record in Cloudflare as DNS only (no proxy).

```sh
aws acm wait certificate-validated --region us-east-1 --certificate-arn <the certificate>
```

You will see nothing until the certificate is validated, then the prompt.

### A company's own address: the stack

```sh
cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/main" && CREDO_DOMAIN=<domain> CREDO_CERTIFICATE_ARN=<the certificate> bash ops/stack.sh env ridge --plan
```

You will see one `Modify` of `Distribution` and nothing removed or replaced. Then the same without
`--plan`, which prints CloudFront's own name. In Cloudflare, one wildcard record, `*.<the domain's first part>`, to that name, DNS only. Then [deploy a change](#deploy-a-change), and [a lost
passkey](#a-lost-passkey) for an operator who held passkeys at the old address.

### The alarms and their Slack channel

The Slack steps are by hand, in [`ops/README.md`](../ops/README.md), "The watch": **no command yet**. Then:

```sh
cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/main" && CREDO_SLACK_WORKSPACE_ID=<workspace id> CREDO_SLACK_CHANNEL_ID=<channel id> bash ops/stack.sh env ridge --plan
```

You will see the change: a topic, its alarms ([the watch](../ops/README.md#the-watch)), a channel and its role added, nothing changed or removed.
Then the same without `--plan`; its log ends `== exit 0` and its outputs read `Watch = alarms reach Slack`.

### Production's first environment

**no command yet**: no production stack exists; [`ops/README.md`](../ops/README.md), "On production", says
what each script does there.

## Everyday

### Check ridge

```sh
cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/main" && bash ops/check.sh ridge
```

About 3 minutes. It makes a throwaway company, signs it in through the app's address as a partner would and
deletes it again. Near its end the log reads `== green`, or `== red` followed by one line for each thing
that failed. Add `--reads-only` after `ridge` to change nothing at all.

### See whether the services answer

**in the console**: `/operator/services`.

### Read ridge's storage from this Mac

```sh
cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/main" && bash ops/tunnel.sh ridge
```

You will see `ready: http://127.0.0.1:3192 is ridge's c-storage, until Ctrl-C or` a clock time `(the endpoint's hour)`. Bruno or curl reads it until then; Ctrl-C ends it.

## A change to ship

### Deploy a change

A push of `main` deploys nothing. Once `main` holds the change, send its tip to ridge's branch, from any worktree; it
deploys once the gate finds `ci` green on that commit:

```sh
git fetch origin && git push origin origin/main:refs/heads/deploy/ridge
```

To deploy the same commit again, open the repository on GitHub, choose the workflow `deploy`, press **Run workflow** with
the branch `deploy/ridge`. Nothing to paste.

Only while GitHub Actions is down, do the same by hand, these two in order:

```sh
cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/main" && bash ops/release.sh ridge
```

Near its end the log says `released` and the commit it put on the box. If ridge already runs something newer
it says `superseded: ridge runs` and that commit, sends nothing and still exits 0.

```sh
cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/main" && bash ops/app.sh ridge
```

Near its end the log says `shipped` and the commit: the app's server code and its screens are on ridge.

### Go back to the last good version

Revert the bad commit on `main`, push `main`, then push `deploy/ridge`: the deploy that follows ships the reverted tree onto ridge, as in
[Deploy a change](#deploy-a-change). On ridge a revert took 65 minutes 58 seconds from being written to ridge
running the code from before. A deploy that stopped half way leaves a mixed version until then.

Only while GitHub Actions is down, do the same by hand, these two in order:

```sh
cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/main" && bash ops/release.sh ridge
```

Near its end the log says `released` and the revert's commit. Never the old commit: it says
`superseded: ridge runs` and that commit, sends nothing and still exits 0.

```sh
cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/main" && bash ops/app.sh ridge
```

Near its end the log says `shipped` and the commit.

### A change to a template

```sh
cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/main" && bash ops/stack.sh env ridge --plan
```

About a minute; it builds the change set, reads it to you, deletes it and changes nothing. A stack already
as the template says prints `no changes: the stack is as the template says`. Read each change, then the
same without `--plan`. Put `network` or `github` in place of `env ridge` for those two stacks.

### The first deploy was refused at the role

```sh
cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/main" && bash ops/stack.sh env ridge --plan
```

You will see the change set read and nothing changed. Then the same without `--plan`, then:

```sh
gh run rerun <id> --failed
```

GitHub starts the run's failed jobs again; read the run on GitHub.

## A client

### Add a client and copy its sign-in link

**in the console**: `/operator`, Clients.

### Choose how a client's people sign in

**in the console**: the client's row in Clients, "Sign-in methods". Four are on or off: staff code and password, email and
password, QR code, passkey. A company made by hand or by an approved sign-up starts with the code and password alone.
At least one stays on (the page refuses a save with none). A change takes effect at each person's next sign-in; no
one is signed out now.

### Set up a client's company from its page

**in the console**: the client's row in Clients opens the company's page, one card for each group credo sets for it:
"Groups shown in Settings" (untick a group to hide it from the company's own Settings; credo still sees and sets all),
Branding, Languages, the settings file, the sign-in methods, the root's password, "Departments and positions", the staff
switches, and the box. "Departments and positions" is the root's own form drawn over the client's: departments, positions
and what each may do (see, add, change and cancel, record by record), custom fields and how staff codes are numbered, with the
people in each unit as counts. Credo ticks a department's or a position's rights there, never one person's. A save is made in
the root's place without signing in as it, and a conflict shows the newer setup.

### Fill a company with a kind of shop (the demo, or a trade's)

First make the company in the console ("Thêm công ty"); this fills it. On your own local copy the shops of your file are made
already: empty, or filled where an entry names a `kind` ([the quick start](quick-start.md#2-give-it-your-shops)).

```sh
cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/main" && pnpm seed --kind cloth
```

`--kind` names what the company is filled with: `demo` (today's demo company, Minh Phát) or
`cloth` (Quần áo sỉ Thanh Hằng, a wholesale cloth shop: the departments Nhân viên and Giao hàng, customers with a nhà xe in their
address book, products without a price, its own steps "Chờ soạn hàng", "Có hàng", "Đang giao", and prices off) or
`flowers` (Tiệm hoa Mộc Lan, a flower shop: Nhân viên and Giao hàng, arrangements and a delivery fee, each priced, its own steps
"Chờ cắm hoa", "Đã cắm xong", "Đang giao", prices on; the drivers collect the cash and only the owner closes a driver's day or
records a payment) or `hardware` (Vật tư Kim khí Tân Phát, a hardware shop: the departments Kinh doanh, Kế toán, Kho and Giao
hàng, the positions Quản lý and Nhân viên, stocked products with a first "Nhập hàng" each and a delivery fee, prices on; its
steps "Chờ kho" and "Đã soạn hàng" hold an order's goods and "Đang giao" takes them out, Kế toán records the payments and closes
the drivers' days) or `sportswear` (a wholesale sportswear shop on its first day: products by the piece, the set and the pair with
their sizes and colours, no prices, no stock counted; the departments Chủ cửa hàng (every right but delivering), Nhân viên (orders and
delivery notes alone, so their menu holds those two pages) and Giao hàng with five people, two on the staff and three drivers,
the company's owner put in the first where they stand in none; eight customers, four of them out of the city with a nhà xe in
their address book, every address with a map link; its steps "Chờ soạn hàng", "Có hàng" and "Đang giao" from the driver's "Bắt đầu giao"; on `pnpm local` alone a shop made from it also gets its orders of the
last 30 days and 32 more customers; run it with
`--areas settings,staff,customers,products,flow`). How many people, customers and products each holds is its entry's. A
kind is one entry in `shared/src/demo-kinds.ts`; a new kind is one more entry. Without `--kind` the first question is which kind (Enter is `demo`).
Then one screen of checkboxes: settings, staff, customers, products, stock and flow (the steps), all ticked (arrows or j and k move, space ticks, 1 to 6 tick a line,
`a` ticks all or none, Enter goes on, `q` or Esc stops), and the line that gives the same run without the questions is printed, for
example `pnpm seed --kind cloth --areas customers`. Then it asks for the app's address, the company's code and the company's root password (typed,
and shown nowhere; the 12-character one the sign-up's approval showed once, or the one set under "New root password"), and signs in as that root by the name `root`, which needs the company's code and password sign-in on.
It sets and adds only what the company has not chosen or does not hold, the areas in the order settings, staff, customers, products, stock, flow:
the prices, the colour and the kind's reasons for a cancelled order and a delivery not made where the company chose none (the colour while it is still credo's own); the company's common rights (Quyền chung) where they are
still as a new company starts (a person in no department, or a driver, would hold nearly all of them), so each department then holds only what it names; a department or position missing by name; a
person missing by code (none where the company holds a person the kind does not name, its owner apart); the owner into the
department the kind names for them, where they stand in none; the kind's own fields of customers and of products missing by key, before their records; a customer and a product missing by code, with the unit, the price where the kind keeps prices and the own fields the company has; the kind's own steps where the company saved none, each step's turn the department the kind names.
The kind's starting stock is one "Nhập hàng" for each stocked product that holds no figures yet (never a count; a product holding figures, or whose stock is not kept, is left). Each person added gets a password the app makes, which the seed shows nowhere: give one from their page. On a copy on your
own machine alone (`http://localhost`), `--same-password` gives each person the run adds the root's password as you typed it,
so that you can sign in as each by their code; anywhere else it stops the run with exit 2 before any call.
There alone too, `--refresh` brings what the company already holds under the kind's own names to the entry: a department's
rights, and a customer's and a product's name, unit and own values, found by code. It writes over what a person changed on
those same records, and prints one `changed ...` line for each, naming what; an address the person added to a customer stays,
as does every record the kind does not name. People, settings and steps are not refreshed, and nothing is removed; with
`--check` it prints `would change ...` and writes nothing. A code of your own that the kind also uses (`KH-001`) is read as
the kind's, so look at the `--check` lines first.
Orders, deliveries and day closes stay empty (the company's own people make orders). Whatever a person changed stays, said in one line. A second
run adds nothing, and the session is signed out at the end, Ctrl-C included. `--check` signs in, says what it would add (`would add
...`, `would set ...`) and adds nothing; a code held by a person who left it cannot see. You will see `signed in as the root of` the code, one line for
each thing set or added, `people: N added, N already there` and `customers: N added, N already there`, `products: N added, N already there` (or `nothing to add`), and `stock: N recorded, N already there` (or `nothing to record`). Exit 2 means an
answer that was no good (or no answer to a question in 5 minutes) and nothing was added.

### Pick the box a new client lives on

**in the console**: `/operator`, Clients, add a client (shown when the back end holds more than one box).

### Give a client's root a new password

**in the console**: the client's row in Clients, "New root password".

### Delete a client

**in the console**: the client's row in Clients, "Delete". A deletion left unfinished: reload the delete page and press
"Resume deletion" ([open item 133](open-items.md)).

### Move a client to another box

**in the console**: the client's row in Clients, "Migrate to another server".

### Give a demo copy's root a new password

```sh
cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/main" && bash ops/root-password.sh ridge CODE
```

Put the copy's code from `scripts/src/demo/mapping.ts` where `CODE` is; name several codes, space apart, for
copies one person holds. It asks for the password twice, shows nothing,
logs nothing and keeps nothing. Near its end it says `set on` and the number of roots, `root(s); every session of them ended`.

### Read a partner's returned words in

```sh
cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/main" && bash ops/words-in.sh <returned file> p1
```

You will see every change shown, then its question, which you answer `y`. It ends `== exit 0` when the words
landed on `pre-merge`, or when there was nothing to land; `== refused:` and exit 2 changed nothing. Making
the file to send is in [`ops/README.md`](../ops/README.md), "A partner's returned words".

### Send a partner their link and password

**no command yet**: by your own channel.

## Operators

### Make the first operator on ridge

```sh
cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/main" && bash ops/operator.sh ridge
```

About a minute. It prints the operator's one-time join link on your terminal and says it is shown once and
is in no log. Open it to make the first passkey; it works once and expires after a day. It needs a real
terminal and the app deployed once. If the operator already exists it refuses to make another.

### Add an operator

**in the console**: `/operator/operators`.

### A lost passkey

**in the console**: the operator's row on the Operators page, "Replacement link" (a dialog over the list). For the first operator, from a
terminal:

```sh
cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/main" && bash ops/operator.sh ridge --replace
```

It prints a new one-time join link, replaces every passkey they held and ends their sessions.

### Delete an operator

**in the console**: the operator's row on the Operators page, "Remove"; a dialog over the list asks first, with the
passkey's touch inside.

## Ridge down and back

### Take ridge down (Friday night)

**This cannot be undone.** Ridge's records, the demo copies and the operator all go with it. The one thing
kept is a snapshot of the records disk, which no script here restores.

```sh
cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/main" && bash ops/destroy.sh ridge
```

About 5 minutes. It lists what it found and what will go, prints the way back, and then asks you to type
`ridge`. Anything else stops it with nothing changed. Once you type it, it switches off the workflow
that reaches ridge (`deploy`; `ci`'s checks stay on), deletes everything of ridge's one piece at a time and
reads each back as gone. The log's verdict is `== verdict: ridge is destroyed, deploy.yml is off`,
and it ends `== exit 0`. If it stops part-way, run the same block again: it looks again and skips what is
gone.

While ridge is down, a push of `deploy/ridge` runs nothing; a push to `main` is checked by `ci` as before.

### Bring ridge back (Monday morning)

```sh
cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/main" && bash ops/remake.sh ridge
```

About 15 minutes, five steps: the stack, the release, the app, the check, then the workflow switched
back on and read back active. Near its end it reads `== ridge is remade from main and checked. It is empty: it holds no operator and no demo copy.` and then `== green`. If a step is red it says `== stopped at step`
and which one, the workflows stay off, and the remedy is to run the same block again. Where ridge had a domain, the
block is run with `CREDO_DOMAIN` and `CREDO_CERTIFICATE_ARN` in its environment, and on a new box the check stays red until the
photo store's file is written: both are in [the runbook, "Ridge down and back"](../ops/README.md#ridge-down-and-back) and
[the photo store's file](../ops/README.md#the-photo-stores-file).

Ridge is empty now, and its address may be a new one: a link you kept to the old address, and every old
passkey, no longer works. Then [make the first operator](#make-the-first-operator-on-ridge). Nothing fills the demo copies again: make
empty clients at `/operator`.

## Something wrong

### The check is red

[Check ridge](#check-ridge), then the log's `RED` and `== red` lines.

### Replace one of the four keys

```sh
cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/main" && bash ops/keys.sh ridge <key>
```

Put `front-door`, `internal`, `admin` or `service` where `<key>` is. Under a minute, longer for `front-door`
(the distribution's deploy). It ends `replaced the <key> key`, after reading the old value back refused and
the new one accepted. On an environment with a box added, run `ops/app.sh` for it again after.

### The crash and reboot drill

```sh
cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/main" && bash ops/drill.sh ridge
```

About 5 minutes. The log reads rows 13, 14 and 17 (the store killed and back, the box rebooted and back, a
restore holding the code), then `next: ops/check.sh ridge`. Then [check ridge](#check-ridge).

### A box the stack kept

```sh
aws ec2 describe-instances --region "$CREDO_REGION" --filters Name=tag:Name,Values=credo-<env> --query 'Reservations[].Instances[].[InstanceId,Placement.AvailabilityZone,State.Name,LaunchTime]' --output text
```

You will see one line a box: its id, its zone, its state and when it started. What to do next is in
[`ops/README.md`](../ops/README.md), "A retained box".

### A records disk left behind

```sh
aws ec2 describe-volumes --region "$CREDO_REGION" --filters Name=status,Values=available --query 'Volumes[].[VolumeId,Size,AvailabilityZone,CreateTime]' --output text
```

You will see one line a loose disk: its id, its size, its zone and when it was made.

```sh
aws ec2 attach-volume --region "$CREDO_REGION" --volume-id <id> --instance-id <new> --device /dev/sdf
```

You will see the attachment, its state `attaching`. The rest is in [`ops/README.md`](../ops/README.md), "A
left-behind volume".

### An alarm in the Slack channel

```sh
cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/main" && bash ops/check.sh ridge --reads-only
```

About 3 minutes, changing nothing. Near its end the log reads `== green`, or `== red` followed by one line
for each thing that failed.

An alarm named `AlarmLostEntry` is different: a change was saved but its entry did not reach the activity log, and the
check does not show it. It returns to normal by itself some 16 minutes after the last such entry
([the watch](../ops/README.md#the-watch)).

Then [see whether the services answer](#see-whether-the-services-answer): **in the console**:
`/operator/services`.

Then, if the records are lost or wrong, [put the records back from the copy](#put-the-records-back-from-the-copy):

```sh
cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/main" && bash ops/restore.sh ridge
```

About a minute. It names the box, restores on it, and says the live file is untouched, with the command to
swap a fresh restore in.

### Who changed a record, and what it held before

**no command yet**: the activity log records it where it runs (whether on ridge is
[`products.md`](products.md)'s), and what it holds and how it is read is in
[`activity-log.md`](activity-log.md); no operator command reads a deployed environment's entries yet. The
first minutes of "put it back" are [`docs/README.md`](README.md), its first section.

## Restore

### Put the records back from the copy

Ridge's records are copied to a bucket about once a second while it runs. This writes the newest copy to a
new file beside the live one and touches nothing live.

```sh
cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/main" && bash ops/restore.sh ridge
```

About a minute. It names the box, restores on it, and says the live file is untouched, with the command to
swap a fresh restore in. Add `--at <time>` (such as `2026-11-12T10:00:00Z`) after `ridge` for the records as
they stood then. It does not apply after a take-down: the copy bucket goes with the destroy.

### Swap a restore onto the live file

```sh
cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/main" && bash ops/restore.sh ridge --onto-live
```

About a minute. It stops the store, moves the live file aside under a name ending `.aside-<stamp>`, never
deleting it, puts the restored file in its place and starts the store again. Refused on an environment that
may hold real data.

### Restore onto a blank disk

```sh
cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/main" && bash ops/restore.sh ridge --onto-blank
```

About a minute, for a replacement box or a disk the release refused as blank. It refuses a disk that holds
records or a store that is running. Then [release again](#deploy-a-change). Add `--box <name>` for a box
added to the stack.

### Put one company back, alone

```sh
cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/main" && bash ops/company-restore.sh <env> <code> [--at <time>]
```

About two minutes, plus the tunnel, on any environment. `--at` is a time in the last 30 days (such as `2026-12-20T10:00:00Z`);
without it, the newest copy. It prints what goes and asks for the company's code typed before anything is written; the other
companies keep their later changes, and nothing is written to prove it. A stop before its first write
reads `== refused:` and exits 2; after it, `error:` and exit 1. GitHub's job and a run with no terminal are refused.
A run cut off leaves the company closed until the command its `WARN` line prints is run.

### The records after a take-down (the kept snapshot)

**no command yet**: no script restores it.

## More boxes

### Add a box

```sh
cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/main" && bash ops/stack.sh env ridge --more-boxes b2 --plan
```

You will see the box, its role and profile, its records disk and its attachment added, and three outputs;
the home box and everything else as they are. Anything changed or replaced, stop. Then the same without
`--plan`, then:

```sh
cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/main" && bash ops/release.sh ridge
```

It releases to the home box and then to each box added, each with its own log.

```sh
cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/main" && bash ops/app.sh ridge
```

Near its end the log says `shipped`; the back end now knows every box.

```sh
cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/main" && bash ops/check.sh ridge --box b2
```

The log reads `== green` for that box alone.

### Take the added boxes away

Move the companies off the box first, and write down its id and zone.

```sh
cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/main" && bash ops/stack.sh env ridge --more-boxes none --plan
```

You will see the removal refused, naming the five pieces of the box; it passes when each is named with
`--take`. The steps after are in [`ops/README.md`](../ops/README.md), "Adding a box".

## Not on this page

A developer's own copy of the app is [the quick start](quick-start.md). The gate, the walks' full run and the
Pages previews are a developer's, in [`ops/README.md`](../ops/README.md).

## What no recap records as run

What runs on ridge is [`products.md`](products.md)'s first lines; this list is only what this runbook
treats as untried.

- A demo copy's root password set on the real ridge by `ops/root-password.sh`: no recap records it.
- A restore onto a box named with `--box` ran only on stand-ins, and no recap records one onto a blank
  disk on ridge.
- Whether the operator's passkey was made after ridge was remade.
- The push of `deploy/ridge` and the press of **Run workflow** on `deploy` have not yet been recorded as run.
- The region block, and every block on this page that names a placeholder in angle brackets, was written
  for this page and has not yet been pasted.
