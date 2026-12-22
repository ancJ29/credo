# shared
Stack: TypeScript, `zod` its only dependency · Gate: `pnpm check` from the repository root · Ship: none, a workspace package

What the halves of a call agree on, kept once: the wire contract between the UI and the BFF, the
BFF's client for c-storage, the record layout, the bounds both sides check. It is a destination:
[the code convention](../docs/conventions/code.md) says what goes in; this file says what earns a place
and where it lands. The package's tests run at 100 % of statements, branches, functions and lines
(`vitest.config.ts`'s `thresholds`), so an export without a case fails the gate.

## What belongs here, and what does not

- **SH1. A thing is here when a second package reads it** (the UI echoes what the BFF enforces; scripts, walk and visual
  count). Until then it stays with its one reader. Three standing exceptions: two are named by
  [the app frame](../docs/plans/2026-10-27-app-frame.md#the-stack), the c-storage client and the body hash; the third is a helper a design-system part reads (`phone.ts`, `search.ts`), since `components/` imports only the tokens, `useMatches` and packages. `sha256Hex`
  has the BFF alone as a reader today, a leftover; it is no precedent for a new single-reader file.
- **SH2. How the BFF talks to storage lives in `c-storage.ts`, beside `DEFAULT_TIMEOUT_MS` and `ATTEMPTS`,** whoever reads it:
  how long a call waits, how often a moved record is tried again. The budget over all of a call's waits is
  what the host says is left of the function's time, or `shared/src/calls.ts`'s `FUNCTION_LIMIT_MS` where there is no
  host, less `BUDGET_MARGIN_MS`; the UI reads the limit too, through `CALL_WAIT_MS`.
- **SH3. Nothing here is a sentence a person reads.** A refusal's text is a short phrase of what was expected
  (`'a code'`); the words a screen shows are the UI's dictionaries. A client's own difference is not here
  either (config, else that client's page).
- **SH4. Nothing here needs a runtime beyond the web's:** no `node:` import, no framework, no clock, no
  randomness. A day arrives as text (`daySchema`), `fetch` as a parameter (`createCStorageClient`).
  Only test files import `node:`.

## The directories of `shared/src`

None: flat is the answer, and that is this package's answer rather than a gap
([the shape of a package](../docs/conventions/code.md#the-shape-of-a-package)). Nearly every source file is a zod
schema, its constants and its pure functions at once (`shared/src/orders.ts` holds the order's schema, its states and
`priceLines`), so a cut by kind yields one directory of nearly all of them and a few files left over (the clients,
`shared/src/c-storage.ts` and `shared/src/activity.ts`, are the files that open a socket); `ls shared/src` lists them.
Each file is already named for the one thing it serves, so no "everything in here is a ___" finishes over any group of
them, and a new area is a file beside the others.

## The file to copy

A new area is `shared/src/<area>.ts` with `<area>.test.ts` beside it, one line added to `index.ts`.
Copy `lists.ts` for a shape and its bounds: `customerSchema` and the type `Customer` from it.

## This package's own rules

- **SH5. Strict for what a person sends, tolerant of what is stored or received.** A schema of ours is written
  `z.strictObject`, and a request is read by it as it stands. What the store holds and what an answer brings is read by
  `storedOf(schema)` (`shared/src/stored.ts`): the same shape, its unknown fields kept at every depth and written back, its
  limits not checked again; a field missing or of another type is still a fault. So a new field is optional, and left out of a
  save it leaves the stored one as it is; a limit may be tightened at any time. The records of sign-in, of the operators and of
  the company index are read strictly: one that does not read opens nothing. `z.object` or `z.looseObject` by hand only where
  another party owns the shape: c-storage's answers (`shared/src/c-storage.ts`), the audit service's answers and the few
  fields read from the memos it hands back (`shared/src/activity.ts`), WebAuthn's (`shared/src/wire.ts`). `bffErrorSchema` is
  ours and loose, the one slip; the next file does not copy it.
- **SH6. Names:** `<thing>Schema` with its type beside it, from `z.infer` (`z.output` where the schema has
  a default); a bound is `UPPER_SNAKE`; a check is `<thing>IsValid` (`photoIsValid`, `employeeCodeIsValid`).
  `isHexColour` is the one other spelling; the next check takes the suffix. A name is spelled the British way
  (`normalise`, `colour`), as the code holds, so a search for one `normalise…` finds them all.
- **SH7. Imports run one way.** An area imports areas beneath it and nothing imports it back, which `tsort` over the files' imports shows (it finds no cycle); the
  bottom ones import no area (`shared/src/config.ts`, `shared/src/permissions.ts`, `shared/src/equal.ts`, `shared/src/hash.ts` and `shared/src/widths.ts` among them, as that run lists them; `shared/src/records.ts` takes one type from `config.ts`). Nothing imports `demo`, which is data
  and reached by `@credo/shared/demo` alone (and `demo-kinds`, the kinds of company `pnpm seed --kind` fills, which imports `demo` and is reached by `@credo/shared/demo-kinds` alone). A new area imports the existing ones and none imports it.
- **SH8. A record of a list says its form, `schemaVersion`, and a kind's forms are one list** (`KINDS`,
  `shared/src/kinds.ts`). Only a change that an old record must be converted for adds a form: at the end of the list, with a
  version of its own (date, time, four random hex digits) and the migration from the form before it. The list's order counts,
  never the date's, and a form that was released is never changed, moved or removed. A migration reads its record alone (no
  other record, no clock, no randomness) and gives only the fields it adds: an old field stays, and a save writes both while
  anything still reads it. A record is migrated in memory as it is read and stored at its list's next save; no read writes. An
  order's line is a product's values as at the order: changing one of those changes the orders' and the requests' form too.
  A new field inside a part a save replaces whole (an order's line) is a new form, its migration giving nothing, so that a page
  behind is refused. The staff setup has no form, so a new field of one of its units is carried by the page.
- **SH9. Once a deployed environment holds a real company's records, the way back from a bad release is a forward fix.** Never a
  revert of the commit past a release that wrote a new stored shape (a form added to `KINDS`, a key or a record kind added, a
  field a save writes): the records written by it stay, and the code reverted to before it cannot read them. A plan that adds a
  stored shape says so, so that its release is known to have no way back. Ridge, which holds invented data alone, may still be
  reverted and emptied.

## Non-obvious facts

- **`@credo/shared/demo` (`shared/src/demo.ts`) is the data set of the fake, of the stack's and `pnpm local`'s seed
  (`scripts/src/generator.ts`'s `seedDemo` and `seedClient`) and of the walks:** a new field or kind gets its rows
  there, or they show none. `pnpm demo` and ridge's demo copies are made by `scripts/src/demo/` from its scenarios
  (`scenarios.ts`, `lists.ts`) and take only `DEMO_DELIVERY_PHOTOS` (and `OPERATOR_NAME`) from the set, so a new kind
  needs its rows there too.
- **`extraInputSchema` checks the input as it came; `extraSchema` only adds the default `{}`:** a request
  uses the first, a stored record the second
  ([why](../docs/memo/extra.md#the-rules)).
- **`c-storage.bruno.test.ts` reads `services/c-storage/bruno/`:** a request changed there turns the client red here
  ([why](../docs/plans/2026-10-27-app-frame.md#the-frame)).
- **A request is strict and an answer is not:** a field added to an answer is optional or has its default, since the
  older half sends none; a field added to a request is refused by an older back end
  ([why](../CLAUDE.md#non-obvious-facts)).

## Where the rest is

- The big picture: [`docs/architecture.md`](../docs/architecture.md#at-a-glance).
- The cross-package rules: [`docs/conventions/code.md`](../docs/conventions/code.md).
- The sibling to copy: [`bff/CLAUDE.md`](../bff/CLAUDE.md), TypeScript like this package and the heaviest reader of
  what it declares; its section 2 is the other side of SH1.

Revised 2026-12-03, the human's words "all yes" to the week's review (SH6 holds the British spelling of a name). Revised 2026-12-10, the human's words "all yes, as recommended" to the week's review: SH1 names its third exception (R18), and no count or size of the code stands here without a check (R17). Revised 2026-12-14, the human's words "each record must have a schema version inside, just datetime and any random number to prevent dupplication, hardcode inside the source code" and "when we save a record, keep that schema version, when version up and the record still in old form, run the migration (only once per record, when we read it)", and "yes, agree" to a migrated record being stored at its next save (SH5 now says strict for what is sent, tolerant of what is stored or received; SH8 is new). Revised 2026-12-17, the human's words "on the questions, all yeses" to the week's review: SH7 says nothing imports back, which `tsort` over the files' imports shows, and names the bottom files by that run (R30). Revised 2026-12-22, the human's word "yes" to "Once records are real, is the way back from a bad release always a forward fix?" (SH9).
