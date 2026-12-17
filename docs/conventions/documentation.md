# Documentation

> **Decided** 2026-10-27, with the human's rule for the two readers: "for human to read:
> visualize as much as possible; for machine to read: detail". Read this before writing any doc,
> `CLAUDE.md` or code comment, or committing any path.
> **Last amended** 2026-11-19, from the human's rule that each kind of note and fact has one home, found from one page; on 2026-11-18, from the knowledge proposal the human said yes to: the decision log, written by the lane that records a decision; on 2026-11-11, the rule on logs in records, and from the human's proposal that a finished piece land on `pre-merge`,
> so a plan's hardened build ends at that landing, not at a merge into `main`; the amendment of
> 2026-11-10 stands: every part which behaves has a behaviour memo, and a plan's word figure is what
> the shape costs. This file holds the rules as they stand; their history is in `git log`.

## At a glance

**Docs explain WHY; the code states WHAT.** A line earns its place only if a competent reader,
without it, would get the next change wrong.

| Reader | Reads | Form |
| --- | --- | --- |
| 👤 human | `README.md`, recaps, and the "At a glance" atop each convention, memo, plan and page written for them | **Visual first, in the order things happen**: a diagram or a table for a flow, a structure or a comparison. Prose only for the why |
| 🤖 machine | `CLAUDE.md`, and the detail below each "At a glance" | **Detailed on the why**: exact names, the rejected alternative and its price, the trigger to revisit it |
| both | the code | the what. No doc copies it |

- Each doc a human reads opens with a short version in its own file, never a separate summary of
  it ([two readers](#two-readers)).
- A doc holds a decision and what it beat, a risk no check catches, or steps whose order
  matters; a runbook holds the steps alone and links their why
  ([what earns a line](#what-earns-a-line)).
- Each kind of note and fact has one home, found from the front page's "Where to look"; every
  other page points to it ([one home a kind](#one-fact-one-home)).
- Each fact is written once, where its rule is enforced; a copy goes stale. A comment states the
  rule that holds here, never the old code's mistakes ([one fact, one home](#one-fact-one-home)).
- A part whose behaviour a caller can be surprised by has a memo at `docs/memo/<part>.md` (a service,
  in its own `docs/memo/`), its
  sections titled as claims, and a new service arrives with one
  ([one fact, one home](#one-fact-one-home)).
- A living document cites a file and a symbol in it, never a line
  ([how a living document cites code](#how-a-living-document-cites-code)).
- Progress lives in three files: the plan, one short page; the to-do log; and the recap, which
  holds the evidence and keeps the piece's row in `docs/products.md` true; each decision gets
  one line in `docs/decisions.md`, from the lane that records it
  ([where progress lives](#where-progress-lives-three-files-one-job-each)). The way in force is the
  orchestrator's, which replaces the plan page and the recap (its page is the CLAUDE.md on the `orchestrator`
  branch); this line is kept until the kit carries the lean way. What it changes: a piece merges into `pre-merge` once its coder's light check is green (see [section 8 of the first-change page](../partners/first-change.md#8-run-the-checks-then-hand-it-in)); `pre-merge` is checked in batches, the pins and then the whole gate; the long check and the walk run before `main` moves, and `main` moves only to a green batch's commit, at the human's ask; a piece has one plan page and no recap. That page is the machine's, kept in a local repository and not on GitHub.
- Never written down: what was deployed or checked by eye ([never in a doc](#never-in-a-doc));
  a path on one machine (a log is one), or a person's name
  ([nothing machine-local](#nothing-machine-local-or-personal-in-a-committed-file)).

## Two readers

The table [at a glance](#at-a-glance) says who reads what.

- **Every doc a human reads opens with its human version, in the same file**, under
  `## At a glance`: each convention, memo and plan, **and every page written for the human or for
  both** — today [`docs/architecture.md`](../architecture.md), [`docs/products.md`](../products.md),
  [`docs/client-readiness.md`](../client-readiness.md) and [`docs/decisions.md`](../decisions.md). **A page this list does not name and a person
  is handed anyway joins the list the moment that happens**: written to no reader it takes the
  machine's register by default, and nobody sees that until a human is reading it. A recap is the
  human's already; the operator's runbook and the numbered log have their own shapes below;
  `CLAUDE.md` stays the machine's alone. The human version fits one screen: about 150 words of
  plain prose, no jargon, a diagram or a table first, **ordered by what happens next — one
  request, one record, one change followed through — and not as a tour of the parts**, each line
  pointing to the rule or section below that holds it. *Why that order:* a page can be visual,
  short and still unreadable. The page that set this rule off opened with a diagram and a plain
  summary, and the diagram was all the human could read; the project they held up as readable
  followed one statement through the system instead. The machine's detail follows, unchanged in
  kind. Nothing in the human version is new: it is a view of the detail, which stays the one
  home. *Rejected:* a separate human file per doc. It is a second home for the same rules, and
  the copy is the one that rots: the change that alters a rule touches no line there. **So a
  separate human-facing summary is a symptom, not a service.** Where one is kept because the
  other documents cannot be understood, those documents are the ones missing their human
  version, and the fix is upstream, in them. *The test:* the summary shrinks as each document it
  compensates for gains its own. One kept for exactly that reason had four of its numbers
  corrected in a single day, which is this rejection coming true rather than an argument for the
  summary. *Hazard no gate catches:* the two drift apart. *Guard:* a change to a rule changes its
  line in the human version in the same commit, and [QA](qa.md)'s rule 5 reviewer reads both.
- **A partner page's human version is its opener, "This page is for … After it you …", and its heading stays.** A page under `docs/partners/` has no `## At a glance`: the opener names the reader and what they can do after it, and a heading above it would say the same twice. *Rejected:* a `## At a glance` heading on each partner page.
- **A README lets a newcomer grasp the project in 30 minutes**: what it is in three plain
  sentences, then a tested "try it in 10 minutes"; internals last.
- **A diagram is drawn from committed code and names the files it is drawn from.** A change to
  those files redraws it. Use Mermaid, about twelve boxes at most, drawn by hand; a generated
  dump is not a picture. *Rejected:* no component diagrams because "the code shows them". It
  shows them to the machine, not to the human.
- **Detail for the machine means being exact about what the code cannot say.** It never means
  copying what the code does say: routes, fields, directory trees, command lists. The code is
  already the machine's most detailed doc, and a copy is the part that rots.

## What earns a line

- a **decision**, with the rejected alternative and its price, and its one line in the
  [decision log](#where-progress-lives-three-files-one-job-each)
- a **hazard no gate catches**, with the trigger to revisit it
- a **recipe whose order is not obvious**, and why each step sits where it does

Docs describe *absent* code: a plan, or a rejected option. Present code describes itself.

**An operator's runbook is numbered steps and commands, with one-line branches**, as
[`ops/README.md`](../../ops/README.md) is. Its steps are the recipe above; the why of each stays in
the plan or memo the runbook links once. *Why:* the operator reads the runbook while running it,
and prose between the commands hides the next one.

## One fact, one home

```text
code comment   the rule in ≤ 3 sentences, timeless (no dates, no history); names the test that enforces it
docs/memo/     the argument: one decision, hazard or recipe per file
CLAUDE.md      a one-line pointer to the memo; line 2 is  Stack · Gate · Ship
```

The argument lives once, where the rule is enforced. A copy anywhere else is the one most certain
to rot, because the change that breaks it touches no line there.

- **Each kind of note and fact has one home, and every other place points to it rather than
  copying it; the homes are found from one page, the front page's
  [Where to look](../../README.md#where-to-look).** A new kind of note gets its row there in the
  commit that makes it; a page that would write a fact already homed links the home instead. A home
  outside `main` (the orchestrator branch's board, plans and run table, the kit's rules for every
  project, a session's memory) is named there as such and never copied in. The one review
  ([QA](qa.md)'s rule 5), where it runs, reads each new page against this. *Why:* on 2026-11-19 the 13 kinds
  of note and fact each sat in one to nine places with no declared home, and the copies drifted.
  *Rejected:* the homes listed in this convention as well: a second list is the copy this rule
  forbids, and the front page is the page a reader opens first.
- **Whether a part of the architecture is built is stated in
  [`architecture-detail.md`](../architecture-detail.md) alone; `architecture.md` summarises it and
  every other page points there.** A page that words "intended" or "not built" itself is the copy
  that went stale on 2026-11-19, the pooled shape called built in one page and not built in two.
- **A comment or doc states the rule that holds here, never how the old code got it wrong.**
- **Before writing a WHY, grep a distinctive phrase of it.** If a home exists, extend it there.
  Delete any comment whose loss costs nothing.
- **A convention carries one `Last amended` line, and no changelog inside it; a memo carries none.** The line
  names the date and where the change came from — a correction, a review, the piece that found
  it — and its date is read from `date` in the same command that writes it, never typed from
  memory. Not a stamp per rule amended, and not a sentence kept to record what a rule used to
  say: the history of the file is `git log`, which is where it is read here. A rejected
  alternative and its price stay, since those are the argument for the rule
  ([what earns a line](#what-earns-a-line)) and not a log of the file's own passage. *Rejected:*
  an `Amended <date>` stamp per rule touched, what this convention asked for until 2026-11-07.
  Seven of them went into one principles memo's header, one per rule the piece had touched, and
  the human cut the block on sight: there are always exceptions, and logging each one is not
  worth the reader's attention in a memo of principles.
  One exception, two lines. A rule page (`qa.md`, `code.md`) keeps a "Revised" line per change the human said yes to, quoting the human's words and the reason: those lines are read there every week, and are not a log of the file's passage. A memo carries no `Last amended` line, since `git log -1` gives its date and a test reading git dates fails on a shallow checkout; a convention keeps its one line, on its last change.
- **A part whose behaviour a caller can be surprised by has a behaviour memo at
  `docs/memo/<part>.md` (a service's, in its own `docs/memo/`), one section per claim and each section titled as its claim, so a reader
  scanning the headings reads a list of promises; and a new service arrives with one.** It is the
  third of three homes, and naming them against each other is the point: the part's own `CLAUDE.md`
  says what belongs in it and how to write code there, [`docs/architecture.md`](../architecture.md)
  says in one paragraph what it is *for* and links to the memo, and the memo says how it *behaves* —
  each promise with its price, and what no gate catches. A claim lands in exactly one of the three;
  where it would fit two it belongs to the memo, and the other links to it. Today
  [`docs/memo/bff.md`](../memo/bff.md), [`docs/memo/ui.md`](../memo/ui.md) and
  [`services/c-storage/docs/memo/c-storage.md`](../../services/c-storage/docs/memo/c-storage.md), and the citation check reads the living ones
  (`scripts/src/citations.ts`'s `LIVING` names them, with `ops/README.md`, each service's `README.md` and docs index; a service's
  single-decision memos, like the root's, are not in it). *Rejected:* the behaviour in the part's `CLAUDE.md`. That
  file is read by a session about to write code; a promise is read by whoever calls the part, which
  is a different reader at a different moment, and the two crowd each other out.

### How a living document cites code

**A living document cites a file and a symbol in it, never a line number.** *Why:* a line moves with
every edit above it and fails nothing when it does, so the citation rots in silence; a symbol
survives every edit and reformat, a rename is a real change worth noticing, and one grep checks it
where a line number never can. A test's case is cited by its title in quotes after its test file, `` `bff/src/routes/lists.route.test.ts`'s "the case's title" ``, and a symbol in prose in the `` `file`'s `symbol` `` form, never bare; `scripts/src/citations.ts` reads a quoted title after a test file and is red on one it does not find in a `it`, `test` or `describe` there (its test). Three forms, in this order of preference:

1. **A file and a symbol** is the default: `bff/src/errors.ts`'s `replyFor`.
2. **A key or resource name the file itself contains**, for config and shell, where there is no code
   symbol: `package.json`'s `scripts.check`, `ops/env.yml`'s `BoxGroup`, `walk/run.sh`'s `main`.
   This is no concession: YAML and JSON have no symbols.
3. **A quoted fragment of the line**, only where neither exists, and deliberately ugly so that
   nobody reaches for it first.

**The name must be declared once in its file** (its other occurrences are uses): a name that
resolves twice lets a check pass on the wrong declaration. In Go a method is cited as
`func (s *Server) handle(`, not `handle`, and its case counts.

*Who it binds:* the living documents, which must be true now (the set is `scripts/src/citations.ts`'s
`LIVING`, the one list), and not plans or recaps, which were written once and
were true then. **A page of decisions about code not yet written is still bound**, because the check
only verifies what is cited and never asks for a citation to an unbuilt thing: the citations such a
page makes to code that *does* exist are exactly the ones that rot when the work lands. *When:* it binds new writing, and an
existing line citation converts when a piece touches it, not in a sweep of its own; its line is never
checked, but a line citation whose file has gone is red today. *What it cannot hold:* a symbol that still exists and has changed its
meaning passes every grep (a constant that became an import still resolves); only the reader of the
change sees that, so a piece that moves a decision rereads the citations to it.

## Where progress lives: three files, one job each

> **The way of working in force is the orchestrator's: its page is the CLAUDE.md on the `orchestrator` branch.
> Where that page names the plan page and the recap as replaced, the rows for them below do not apply; the text
> is kept until the kit carries the lean way.** As above: the lean way is in short on [the first-change page, section 8](../partners/first-change.md#8-run-the-checks-then-hand-it-in), and that page is local, not on GitHub.

| File | Job | Rule |
| --- | --- | --- |
| `docs/plans/<date>-<slug>.md` | what to build | [One short page](#the-plan-one-short-page). Each step is a checkbox, ticked only once its check reads back; the ticks are the plan's one status |
| `docs/open-items.md` | the list of what is open | Numbered, never renumbered. One entry per thing still to do, naming who does it, or marked *parked* until a review. An entry is deleted when done |
| `docs/recaps/<date>-<slug>.md` | the history and the evidence | Written when a step reads back green: what shipped, what was rejected and why, what remains the human's, in half a page the human reads; below it, the evidence, what each step's check read, in words and naming no log ([a log is such a path](#nothing-machine-local-or-personal-in-a-committed-file)). Append-only, and never a status source. The piece's recap adds or changes its row in [`docs/products.md`](../products.md), the products on hand, in the same commit, and adds the piece's card under "Check a piece on ridge, without code" where the piece stands up stage 4 |

**Beside the three, one log: [`docs/decisions.md`](../decisions.md), every decision newest
first, one line each** (its date, what was decided, what it beat, its home). It is the home of the
list; the decision's memo or convention stays the home of its argument
([what earns a line](#what-earns-a-line)). **The lane that records a human's decision also writes
its line there**: the orchestrator, which records it on its board, or the piece that settles one.
The argument goes into its home in the same lane, and both land on `pre-merge` the ordinary way. A
decision reversed later keeps its line and gains a newer one, as the log's own
[At a glance](../decisions.md#at-a-glance) says. *Why:* nothing else on `main` lists what was
decided, and a log nobody is named to write stops on the day it was seeded. *Rejected:* a fourth
row in the table above, whose heading other pages link to as three files.

These names are fixed, so one `grep` finds every one of them. A directory is added once it has
content, never ahead of it.

### The plan: one short page

**A plan is about 2,500 words, its case table included**, in this order:

1. **The purpose**, as its `## At a glance`: what the piece is for, who sees it, and the cheapest
   safe path there, what exists picked over a design from zero, the price in one line.
2. **The slice**: one, walkable end to end when the plan ends. A second slice is a second plan.
3. **The steps**, each with its done-when: a check the machine runs, named as a command or a
   count. The first is the cheap end-to-end build: where the piece has a screen, its fake
   (`pnpm fake`) first, then the slice through the stack at its thinnest. The hardened build
   follows, each case seen red once ([QA](qa.md)'s rule 2) and coverage at 100 % (rule 8),
   before it lands on `pre-merge`.
4. **The human's points**, up to five, the ones [QA](qa.md#at-a-glance) names, each at the step
   that needs it. **Each point reads on its own, in plain words:** a few sentences, about 60 words,
   that say what the human will see, why it matters, and what a yes and a no each start. A sha, a
   line number or a label follows the words and never stands in for them. Told points have
   run 65 to 270 words of a plan, and five of them would take about 300. *Rejected:* a point in one
   line. The human cannot picture the whole
   story from it, and digging for the rest costs the speed the short page buys. The human gave
   that correction twice on 2026-11-02, of a plan's points and of the orchestrator's day list.

**The 2,500 is what this shape costs, not a target.** Over the twelve plans added under
`docs/plans` since 2026-11-07, `wc -w` ran from 1,048 to 3,612 words at a median of about 2,490.
The two plans at that median show where the words go: one spends 169 on its `## At a glance`, 336
on the slice, 383 on the case table, 840 on its steps and 346 on the human's points; the other 151,
147 and, with no case table of its own, 1,052 on its steps and 42 on its points — eight steps in
the first and six in the second, each with its done-when and the file-and-line citations a
reviewer reads it against. Each also carries sections of its own — what moves and what must not,
the shapes and their one home, the order and what is independent — 205 words of them in the first
and 1,020 in the second, and that is where the rest of the median sits. About a fifth of the case
table's words are the table's own pipes and dashes, which `wc -w` counts as words, so the number is
not a prose budget. *Rejected:* 2,000 words, what this convention asked for until 2026-11-10. Ten
of the twelve plans written under it were over it, so the figure described no plan this project
writes, and a cap nobody meets is a complaint rather than a rule. *Rejected:* 1,000 words, what it
asked for until 2026-11-07, when seventeen of the eighteen plans then measured were over it; the
cost was not the overage but about fifteen passes spent shortening prose nobody
had asked to be shorter, while the parts this convention itself demands could not fit in the number — its own arithmetic had left the slice out and put the
steps at a figure no plan has met.

Nothing the builder finds in the repo or in git goes in: no status block, no list of the files it
was drawn from, no evidence. Where a piece stands is its ticks, and across pieces the
orchestrator's board. *Rejected:* the plan as status, provenance, spec, checklist and evidence log
in one, the shape these conventions asked for until 2026-11-02, against the one short page
[pacing](collaboration.md#pacing-one-piece-at-a-time) asks of a page. Those plans ran from 716 to
27,036 words, every reader paid for the four other files to reach the steps, and the best of the
six reviewed on 2026-11-02 was the shortest. A rewritten "Where it stands" was one more copy of what
the ticks and the board already said. *Hazard no gate catches:* the page grows back, one step's
evidence at a time. *Guard:* `wc -w` on the plan before its commit; well past 3,000 words, the
part that grew is named and cut back, and the two limits that bind are the `## At a glance` at
about 150 words and each of the human's points at about 60. *Rejected:* cutting the slice in
two on the word count, what this guard asked for until 2026-11-07. No slice was ever cut on
that ground in the shape's first week, and the count does not diagnose one: the longest of the
twelve is a single walkable slice of nine steps, and the plans this guard was written
against ran from 2,400 to 27,000 words at the same step counts, so what cut them down was
dropping the status, provenance and evidence blocks, not cutting slices. A slice is cut by its
own test above: not walkable end to end when the plan ends.

## Never in a doc

Deploy state and browser checks: who shipped what, where and when, and what was eyeballed. They
belong to the human and change under the doc's feet. A stale "verified" is worse than none.

## Nothing machine-local or personal in a committed file

A committed file (a doc, code, a script or a config) names no path that exists on only one
machine. That means no home directory, no other checkout, and no worktree folder treated as
shared. It names no person either: a role is
written as "the human" or "the machine". Every committed file goes to GitHub and onto each
collaborator's machine. There a local path is wrong, and a name ties a rule or a decision to one
of several humans. Instead:

- A path the code needs is derived where it runs, from git, as `$ROOT_DIR` is.
- A fact only one machine or one person needs stays in that machine's agent memory, or in a
  `*.local*` file, which git ignores.

**A log is such a path.** A log is a working file in the credo root's `logs/`: outside git, on one
machine, moved by every tidy, and on GitHub or any other machine it opens nothing. So a committed
record that mentions a run (a plan's tick, a recap's evidence, an open item, a living document) says
how the run ended in words and names no log; where each kind of evidence goes stays with the rules
for that record. A plan or a recap written before this rule says where a log was, and may open
nothing; it is history and is not rewritten. An open item or a living document that names a log
converts when a piece touches it, as a line citation does ([the citation rule](#how-a-living-document-cites-code)).
A stop's report, read the same day on the machine that ran it, still cites its log by path from `ls`
([the log is the receipt](qa.md#the-log-is-the-receipt)); the report is not committed. The gate for
this is `logCitations` in `scripts/src/citations.ts`: the citation test lists every `logs/` path, with
any root before it, and every file name ending `.log` with no folder before it, in a tracked Markdown
file, and compares the list to `scripts/src/log-citations.pinned.txt`, so a new one is red by name and
a removal asks for its row out. It does not see a log named after another folder, or told in words.

No gate checks the other paths yet. Before each commit, run `git grep -nE '/Users/|~/'` and read
the diff for a name.
