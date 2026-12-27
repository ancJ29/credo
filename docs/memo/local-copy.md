# The local copy: how `pnpm local up` works

> Written 2026-12-24 for a person who runs the demo on their own Mac. The commands themselves are in the [quick start](../quick-start.md); this page says what they do.

## At a glance

**`pnpm local up` builds the app from the folder you are in, starts it in the background, makes your own shops in it, and gives you your terminal back.** One hidden process, the keeper, holds everything up until you stop it.

```mermaid
flowchart TD
  up["pnpm local up"] --> check{"already up,<br/>or a port taken?"}
  check -- "yes" --> refuse["refuses, changes nothing"]
  check -- "no" --> kept{"data kept from<br/>an earlier run?"}
  kept -- "yes" --> same{"built from<br/>this same code?"}
  same -- "yes" --> keeper
  same -- "no, or not sure" --> build
  kept -- "no" --> build["builds the storage, the record of changes<br/>and the screens"]
  build --> keeper["starts the keeper"]
  keeper --> parts["storage, record of changes, photo store,<br/>screens, server"]
  parts --> shops["each shop of your file<br/>not made yet is made"]
  shops --> done["prints the address and the shops"]
```

Drawn from [`local.ts`](../../scripts/src/local.ts), [`local-main.ts`](../../scripts/src/local-main.ts), [`local-companies.ts`](../../scripts/src/local-companies.ts) and [`stack.ts`](../../scripts/src/stack.ts).

## Where everything is

All of it sits in one folder, `.local-env`, beside the worktrees. There is **one copy for the whole Mac**, whichever worktree started it.

| In `.local-env` | What it is |
| --- | --- |
| `data` | The records, the record of changes, and each part's log |
| `build` | The built storage and screens the copy runs from, and a note of the code they were made from |
| `handle.json` | What is running, the shops already made, and the keys that open the data. Private: never share or print it |
| The keeper's own log | Why the copy did not come up again after a `stop` ([which log to read](#when-something-fails-what-to-read)) |

Your shops are written in `local-companies.json`, beside `.local-env` and not in it, so `down` leaves it ([how to write it](../quick-start.md#2-give-it-your-shops)).

You open http://localhost:3180. The other parts sit on the ports up to 3185 ([the list](../quick-start.md#two-things-worth-knowing)).

## One call through the parts

What happens when a person presses Save on a customer:

```mermaid
sequenceDiagram
  participant browser as the browser
  participant front as the front door<br/>port 3180
  participant server as the server<br/>port 3182
  participant storage as the storage<br/>port 3181
  participant changes as the record of changes<br/>port 3184
  browser->>front: save this customer
  front->>server: the same call, with the front door's key added
  server->>storage: which company, which person, what is held now?
  storage-->>server: the records
  Note over server: may this person do it?<br/>is it still the version they opened?
  server->>storage: write the change
  storage-->>server: written
  server->>changes: who changed what, and when
  changes-->>server: noted
  server-->>front: saved
  front-->>browser: saved
```

Drawn from [`front.ts`](../../scripts/src/running/front.ts), [`app.ts`](../../bff/src/app.ts) and [`lists.ts`](../../bff/src/routes/lists.ts).

- **The server holds every rule.** The front door hands out the screens and passes calls on; the storage keeps what it is given.
- **A change is saved even when the record of changes does not answer.** The person sees "saved"; the missing note is a line in the server's log.
- **A delivery photo takes another road.** The server gives the browser a short-lived address, and the browser sends the photo straight to the photo store.

## Which command to use

| You want to | Use | What you get | When it ends |
| --- | --- | --- | --- |
| Show or try the app over several days | `pnpm local up` | The whole app at one fixed address, your own shops, each made empty or filled with the kind it names | `stop` keeps the data, `down` deletes it |
| Try something once on clean data | `pnpm stack` | The whole app at a new address each time, with an invented company. Its demo orders sit in one fixed week, so today's pages are empty | Ctrl-C deletes everything |
| See a company that looks busy around today | `DEMO_FILL=around-today pnpm stack` | As `pnpm stack`, the invented company with 38 people, a history and orders around the day of the run | Ctrl-C deletes everything |
| Look at the screens only | `pnpm fake` | The screens over invented data, with no server and no storage. Any password signs `root` in, and nothing is really saved | Ctrl-C ends it |

**When unsure, use `pnpm local`.** The other three hold your terminal until Ctrl-C and pick free ports, so they can run beside the local copy. Nothing done in one shows in another.

## Fill a company with a kind of shop

`pnpm seed` signs in to a company as its root and adds what a kind of shop has: settings, staff, customers, products, first stock and steps. It adds no orders; `up` does, once, for a shop it has just made whose kind holds its days ([quick-start](../quick-start.md#2-give-it-your-shops)). A day holds what the kind's entry says (`DemoKind.days`): for `sportswear`, about twenty orders in wholesale quantities by size and colour (picked on each line where the company ticks both fields, as `sportswear` does, else written in the order's note), how each came, the day promised, each delivery's parcels, a remark on about one order in four and a note for the driver on about one delivery in five, a nhà xe's address ending with the town the goods go on to. With `--same-password` (this copy alone) each person it adds signs in by their code with the root's password, as `pnpm seed --kind sportswear --areas staff,customers --same-password` does for a sportswear shop's five people and eight customers. With `--refresh` (this copy alone too) a shop filled before is brought to the kind as it is now; add `--check` first to read what it would change. The kinds are `demo`, `cloth`, `flowers`, `hardware` and `sportswear` ([what each holds](../operator-guide.md#fill-a-company-with-a-kind-of-shop-the-demo-or-a-trades)).

A shop of your file that names a `kind` is filled by `up` as it is made, once, with nothing to type ([how](../quick-start.md#2-give-it-your-shops)).

**Start from an empty company:** a shop of your file, before you have added to it, or one you add in the console. A company that already holds people, customers and products of its own does not take another kind's.

For a shop of your file, go straight to step 5: its Settings are all open.

1. Open http://localhost:3180/operator and press the sign-in button. No device is asked.
2. In Clients, add a client ("Thêm công ty"). Keep its code and the root's password, which is shown once.
3. Open the company's page, then "Tài khoản root được phép cài đặt" (what the root account may set). Tick Staff, Customers, Products, Selling prices, and Statuses and rules. A new company starts with these closed, and `pnpm seed` stops without them.
4. On the same list, tick Reconciliation ("Đối soát", closing the drivers' days) too. Without it the rest is filled and that one setting stays off.
5. For `hardware` only: on the company's page, open Inventory ("Tồn kho") and turn it on. Without it no first stock is recorded.
6. Run this, with the kind you want in place of `hardware`:

```sh
cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/main" && pnpm seed --kind hardware
```

It shows a list of what to add, all ticked: press Enter. Then it asks three things: the app's address (`http://localhost:3180`), the company's code, and the root's password, which does not show as you type. You will see one line for each thing added.

Running it again adds only what is missing. To see what it would add without adding it, put `--check` at the end.

## When something fails, what to read

**Read the terminal first: a command that fails says why there.** The logs are for what goes wrong later, while the copy runs. In `.local-env/data`, each is named after its part: `bff` is the server, `c-storage` the storage, `audit` the record of changes.

| What you see | What to read |
| --- | --- |
| `up` refuses | The terminal: it names what is in the way. Nothing was started |
| `up` says "did not come up", the first time or after `down` | The terminal only: it says why, with the end of the failing part's log when a part ended by itself. The folder is then removed, logs included |
| `up` says "the new build failed" | The terminal: it says why. The copy and its data are left as they were |
| `up` says "did not come up" after `stop`, a crash or a restart | The terminal, then the keeper's own log. The data is kept. If newer code wrote it, run `up` from the worktree that last ran it. Only if that cannot be done: `down`, which deletes every company, then `up` |
| The address does not open | `pnpm local status`, then the keeper's own log |
| The screens open, but nothing loads or signs in | `pnpm local status`, then the log of the part marked `DOWN` |
| One action fails, the rest works | The server's log, its last lines; then the storage's log at the same time |
| A change was saved but its history does not show it | The server's log, for "audit entry lost"; then the log of the record of changes |
| `up --watch`: a change to a screen does not show | The terminal where the watcher runs |
| `pnpm seed` stops | Its own last line; if the app failed, the server's log |

The server writes two lines for every call, so its log is long. This prints only its latest warnings and errors:

```sh
grep -hE '"level":(40|50)' "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/.local-env/data/bff"* | tail -n 5
```

You will see up to five long lines, the newest last; the words after `"msg"` say what happened. Nothing printed means the server logged no fault.

**Read, or copy, a log before `down`: it deletes them all.** `stop` keeps them, but the next `up` starts the keeper's own log afresh. `pnpm stack` deletes its logs as it ends, and `pnpm fake` has none.

## What each command keeps

| Command | Running parts | Data | Built screens |
| --- | --- | --- | --- |
| `up`, first time or after `down` | started | made new | built from your folder |
| `up` after `stop`, a crash or a restart | started | kept | kept if the code is the same, otherwise built again first |
| `up --watch` | started, or left as they are | as `up` | rebuilt at each saved change; the next `up` after `stop` builds them all again |
| `stop` | ended | kept, except delivery photos | kept |
| `down` | ended | **deleted** | deleted |

## What can surprise you

- **`up` after `stop` can take minutes.** It builds the storage and the screens again unless it can tell the code is the same: the same worktree, at the same commit, with nothing uncommitted. With uncommitted changes, even a new file, it builds every time.
- **Delivery photos are files in the copy's own data folder.** They stay over `stop` and `up`, and `down` deletes them with the rest.
- **After a crash, `up` may refuse because a part is still running or a port is taken.** It names which. Run `pnpm local stop`, then `pnpm local up`: the data is kept. When everything is gone, as after a restart of the Mac, `up` alone brings it back.
- **One `up` at a time.** While one is building or starting, a second `up`, a `stop` or a `down` is refused and names its process; Ctrl-C in its terminal ends it.
- **A part that dies is not started again.** `pnpm local status` shows it as `DOWN`; run `stop`, then `up`.
- **A shop starts with the password `up` prints, and no start sets it again.** If you changed it and lost it, set the root's password anew on the company's page in the console.
- **A copy starts empty.** With no `local-companies.json` it holds the operators and no company; a filled company to look at is `DEMO_FILL=around-today pnpm stack`.
