# Quick start: your own copy of the app

This page is for a new developer who has done the [first-time setup](first-time-setup.md). After it you can start your own copy of credo on your machine with your own shops in it, look at what is running, stop it, and clear it away.

The copy is the whole app on this computer. It has three parts: the storage that keeps the records ([c-storage](partners/words.md#c-storage)), the server that holds every rule ([BFF](partners/words.md#bff)), and the screens you open in a browser. It keeps running after the command returns, so you can close the terminal.

You can do six things. Each is a block to copy, with a line under it saying what you will see:

1. Bring it up.
2. Give it your shops.
3. See what is running.
4. Stop it and keep everything.
5. Read what was recorded about one record.
6. Take it all away, data included.

Every block finds the project's folder by itself, so you can paste it from any folder inside one of your copy's worktrees, `main` or one of your own. It cannot find it from the `credo` folder that holds `.bare` and `main`: go into `main` first (`cd main`).

## 1. Bring it up

```sh
cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/main" && pnpm local up
```

It starts with a line saying it is building, how long that may take and until what time of day. Then it prints a line saying "still working" every 30 seconds. At the end it prints, one per line:

```text
the address to open
one line a shop: its name, its sign-in link and the sign-in name of its owner
the password each shop was made with
the link the invited operator uses to make a first passkey
```

A copy with no file of shops (step 2) holds no company at all: in place of the shops and the password it prints one line with the path where the file goes. A [passkey](partners/words.md#passkey) is a sign-in without a password. On a copy that answers for the operator's passkey itself, another line, before the operator's link, says the operator signs in at `/operator` with the sign-in button alone, and no device is asked. You get your prompt back and everything stays running.

**This one prints a password, so never pipe it into a log or a file.**

If something is up already it changes nothing, says so, and tells you to look at what is up (step 3).
If another program holds one of the ports, it names the port and changes nothing.

To change the UI while it runs, use `pnpm local up --watch` (the same command, in the same place): it does everything above, then stays in your terminal and rebuilds the UI on each saved change, one line a rebuild; reload the address to see it. Ctrl-C stops the watcher only, and the stack keeps running. On a stack that is up already, it starts only the watcher.

## 2. Give it your shops

Write a file named `local-companies.json` in the `credo` folder, the one that holds `.bare` and `main`. It sits outside git, so a real shop's name in it is never committed. It is a list, one entry a shop:

```json
[
  { "code": "tiem-thu", "name": "Tiệm Thử", "owner": { "name": "Chủ Tiệm", "code": "CHU" } },
  {
    "code": "quan-thu",
    "name": "Quán Thử",
    "markLetters": "QT",
    "kind": "hardware",
    "owner": { "name": "Chủ Quán", "email": "chu@quan-thu.example" }
  }
]
```

| Item | What it is |
| --- | --- |
| `code` | The company's code, in its sign-in link: lowercase letters, digits and hyphens, three to thirty-two characters |
| `name` | The company's name |
| `markLetters` | Optional: one or two letters drawn as its mark, in place of its first letter |
| `kind` | Optional: one of `demo`, `cloth`, `flowers`, `hardware`, `sportswear`. The shop is then filled with that kind's data as it is made ([what each holds](operator-guide.md#fill-a-company-with-a-kind-of-shop-the-demo-or-a-trades)) |
| `owner.name` | The owner's full name |
| `owner.code`, `owner.email` | What the owner types to sign in: one of the two, or both. An email turns the email sign-in on for that company |

Then run step 1. A copy that is up is stopped first (step 4): the file is read at each start. Each shop is made with every part of its Settings open, empty unless it names a `kind`, and its owner signs in by their own name, or as `root`, with the password `up` prints. Change the password as you like; no start sets it again.

A shop that names a `kind` is filled right after it is made, by `pnpm seed` itself (every area, with `--same-password`), so `up` ends once the data is there: each of its people signs in by their code with the same password. A shop of a kind that holds its days (today `sportswear`) is then given its orders of the last 30 days, about twenty a day, each written, confirmed, moved, given and delivered by the person who would do it, so its history reads as a real one (its line says how many; the month's further customers are added with them). Each line's sizes and colours are written in the order's note. Days that stop part way print one line with the reason, the shop staying as far as it got. It is filled once only. A stop and `up` changes nothing in a shop already made, whatever has changed in the kind or in your file; to have its data afresh, make the copy new (`pnpm local down`, which deletes every company here, then `pnpm local up`). A fill that fails prints one line with the reason and the `pnpm seed` command that does it by hand, and no later `up` tries it again.

To add a shop later, add an entry, then stop (step 4) and run step 1: only the new one is made. A shop you delete in the operator's console stays deleted. A code that a company here holds already is left as it is. A file that does not read, names a code twice, or names a kind there is none of, stops `up` before anything is changed.

## 3. See what is running

```sh
cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/main" && pnpm local status
```

It prints one line for each of the five parts. The audit service, which records who changed what, has two. Each line says `up` or `DOWN` and on which port.
When the storage is answering, it also prints `tenants:` and a count: a [tenant](partners/words.md#tenant) is what this page calls a company. It ends with a failing exit code when a part is `DOWN`, which matters to a script and not to you at a prompt.

If nothing has been brought up it says so in one line. If you stopped it, it says it is stopped, since what time and that the data is kept. It also says which command resumes it and which deletes it.

## 4. Stop it, keeping everything

```sh
cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/main" && pnpm local stop
```

It ends each part, one line each, then reads back that each is gone, that the five ports are free and
that the data and the build are kept. Its last line says the copy is stopped and its data kept.
Running step 1 again resumes it, keeping every company and every record. If the code is the same as
when the copy was built, it rebuilds nothing; if the code has changed, or it cannot tell, it first
builds the storage and the screens again. Its first line says which. If the records themselves are
gone, it says that and builds a new copy instead.

After a crash or a restart of the computer, step 1 alone does the same. If some part of the copy
still runs, it changes nothing and tells you to run `pnpm local stop` first.

A resumed copy prints its shops again and the operator's link. That link works once only
and expires a day after it was made, so it may already be spent. A copy made while `up` still filled
it with an invented company keeps those companies: delete them in the console, or take the copy
down (step 6).

## 5. Read what was recorded about one record

```sh
cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/main" && pnpm local activity tiem-thu 0b9f6c1e-7d52-4a3e-9c41-2f8d5e6a7b10
```

Every change a person makes is recorded: who made it, when and what changed. This block prints the record of one thing, newest first, one line each. A line starts with the time and the name of the person, then says what was done. These are the three marks you will see:

```text
new                      the record was made
changed: <field names>   the record was changed; the names of the fields, never their values
refused                  the change was refused
```

A record with a name also shows the name before and after. A password, a photo or a sign-in code shows only that it was changed.

It takes two things: the company's code (`tiem-thu` above) and the id of the thing. The record of changes can be asked only about one thing at a time. Where to find the id:

- A customer, a product, a person on the staff list, an order or a delivery: the last part of the
  address in your browser while its page is open. A person's password, code, photo, email and sign-in
  code are all under that person's id.
- A driver's closed day: the driver's id, the last part of the address of the page of that driver's
  day.
- The company's settings: the word `config`. The staff setup: the word `setup`.
- What an operator does to a company (making it, deleting it, setting its root password) is filed
  under the company's own id, which no page here shows, so this command cannot read those yet.
- A person's own password change has no id to ask about, so this command cannot read it yet.

Entries are kept for 180 days. It prints no key.

## 6. Take it all away, data included

```sh
cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/main" && pnpm local down
```

It ends each part, deletes the data and the build, and then reads everything back and tells you what
it found. If a part will not end, it removes nothing and says so. Its last line is one of two:

```text
down: everything is cleared
down: NOT cleared:   followed by each thing still there: a process still running, a held port, a folder that would not go
```

If it finds parts of the copy running but has lost track of them, it also prints the one `kill` command to end them. Run that,
then run this block again.

## Two things worth knowing

What the copy starts, what each command keeps and what can surprise you is in [how the local copy works](memo/local-copy.md).

A run of [the walk](partners/words.md#walk), the pictures, refuses to start while this copy is up. It stops with the line `== refused: another walk, stack or fake of credo's is running (pids ...): wait for it`. Stop the copy (step 4) or take it down (step 6) first.

Your copy uses five ports. Stop it, or take it down, if something else of yours wants one of them. The ports are written in `scripts/src/local.ts`, as `LOCAL_PORTS` and `LOCAL_AUDIT_PORTS`.

| Port | What it is |
| --- | --- |
| 3180 | The app you open |
| 3181 | The storage |
| 3182 | The server |
| 3184 and 3185 | The record of changes |

## To see a change of your own

Your copy runs the code of the folder you run `pnpm local` in: it builds that folder's screens and starts its back end. To see your own change, make it in your own [worktree](partners/words.md#worktree) and run `pnpm local up` from that worktree's top folder, without the blocks' `cd …/main` (the blocks above start in `main`, so pasted as they are they run `main`'s code). The command finds the project folder from git, whichever worktree it runs in, so the five ports and the copy's data (the project folder's `.local-env`) are one set for the whole machine. That means one copy at a time. If `main`'s copy is up, stop it first (step 4), which keeps its shops, then bring the other up. For a change to the screens, `pnpm local up --watch` (step 1) rebuilds them at each saved change.

## What comes next

Read [the developer's page](partners/developer.md), the next step: it lists the pages that follow, from how credo is built to how we check our work.
