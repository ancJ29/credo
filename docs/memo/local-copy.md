# The local copy: how `pnpm local up` works

> Written 2026-12-24 for a person who runs the demo on their own Mac. This is the minimum: what is still to write is listed at the end. The commands themselves are in the [quick start](../quick-start.md); this page says what they do.

## At a glance

**`pnpm local up` builds the app from the folder you are in, starts it in the background, fills it with an invented company, and gives you your terminal back.** One hidden process, the keeper, holds everything up until you stop it.

```mermaid
flowchart TD
  up["pnpm local up"] --> check{"already up,<br/>or a port taken?"}
  check -- "yes" --> refuse["refuses, changes nothing"]
  check -- "no" --> kept{"stopped earlier,<br/>data whole?"}
  kept -- "yes" --> keeper
  kept -- "no" --> build["builds the storage, the record of changes<br/>and the screens"]
  build --> keeper["starts the keeper"]
  keeper --> parts["storage, record of changes, photo store,<br/>screens, server"]
  parts --> demo["first time only:<br/>the demo company is filled in"]
  demo --> done["prints the address and the root password"]
```

Drawn from [`local.ts`](../../scripts/src/local.ts), [`local-main.ts`](../../scripts/src/local-main.ts) and [`stack.ts`](../../scripts/src/stack.ts).

## Where everything is

All of it sits in one folder, `.local-env`, beside the worktrees. There is **one copy for the whole Mac**, whichever worktree started it.

| In `.local-env` | What it is |
| --- | --- |
| `data` | The records, the record of changes, and each part's log |
| `build` | The built storage and screens the copy runs from |
| `handle.json` | What is running, and the keys that open the data. Private: never share or print it |
| The keeper's own log | Read this first when the copy does not come up |

You open http://localhost:3180. The other parts sit on the ports up to 3185 ([the list](../quick-start.md#two-things-worth-knowing)).

## What each command keeps

| Command | Running parts | Data | Built screens |
| --- | --- | --- | --- |
| `up`, first time or after `down` | started | made new | built from your folder |
| `up` after `stop` | started | kept | **kept, not rebuilt** |
| `up --watch` | started, or left as they are | as `up` | rebuilt at each saved change |
| `stop` | ended | kept, except delivery photos | kept |
| `down` | ended | **deleted** | deleted |

## What can surprise you

- **`up` after `stop` does not take new code for the screens or the storage.** The server does start from the code of the folder you are in, so old screens can meet a newer server. After a code change, run `down`, then `up`: the data is made new.
- **The local photo store does not survive `stop`.** Delivery photos are held in memory: the deliveries stay, their photos do not.
- **After a crash or a restart of the Mac, `up` says the copy is already up.** Its note still says it is running. Run `pnpm local stop`, then `pnpm local up`: the data is kept.
- **A part that dies is not started again.** `pnpm local status` shows it as `DOWN`; run `stop`, then `up`.
- **The root's password is always the same here; the other demo people's are not printed.** Sign in as the root and set one when you need to sign in as a driver, for example.
- **The demo's orders sit around the day the copy was made.** They run about a week ahead, so an older copy has none for today: `down`, then `up`.

## Still to write

- A picture of one call through the parts, from the browser to the storage.
- How `pnpm local`, `pnpm stack`, `pnpm demo` and `pnpm fake` differ, and when to use which.
- How to fill a company with a kind of shop (`pnpm seed`).
- What to read in each log when something fails.
