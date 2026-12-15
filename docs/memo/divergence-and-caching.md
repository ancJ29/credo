# A client's own difference, a screen's behaviour, and server data

> **Decided:** the human answered yes to all three on 2026-11-09; drafted that day from the
> whole-code-base structure review of 2026-11-08. Three decisions about what the system should be, not
> about how its code is written, which is the machine's own and lives in [the code
> convention](../conventions/code.md). Each one says what a yes committed to, what it did not, and
> whether any code has to change for it to be true. This file holds the decisions as they stand; their
> history is in `git log`.

## At a glance

| The decision | What a yes commits to | Does code have to change? |
| --- | --- | --- |
| **1 · A client's own difference** goes in config, or else in that client's own page on the human's commercial call — never a knob on a shared body | a policy and an ordering: the three extractions come before the first client page exists. No code today | **Yes, when the first difference arrives.** Config holds nine presentation fields and no `features` object; the per-company switches built so far are the operator's own records (staff switches, sign-in methods, groups shown), each a switch over an existing affordance |
| **2 · A tier changes what a screen offers**, never how it behaves when it refuses, confirms or saves | one behaviour everywhere, whatever a client's screen offers | **No.** The decision is true of the product the day it is said; what brings today's forms into line is the house style, one screen at a time |
| **3 · Server data has one cache and no store** | keeping what already holds, and three named conditions as the only ones that may add a cache | **No.** The code holds it today: a list kept on the device is read through `useCopy`, every other server read through `useLoad` (or `useLoads`, its second form for a list read a part at a time), there is no store, and no component calls `fetch` |

Each decision below ends with what its yes started and what a no would have started.

## 1. Where a client's difference lands

**Two tiers and a refusal, in this order.** *Why:* the human's own experience — "when we start
custom for a client, request keep comming and the origin code become a melting pot" — measured in
the legacy's sales-order pages, where `salesOrderListVariant.ts` went from 9 knobs in 34 lines at
its birth to 33 knobs in 123 lines, while the body it steers (`SalesOrderList.tsx`) grew from 765
to 1,168 lines; eleven variant files there carry 194 knobs. Those are the 2026-11-08 review's
counts, read in the legacy app, which is not in this repository.

```mermaid
flowchart LR
  need["a client wants<br/>its own logic"] --> t1["1 · config<br/>a value an operator<br/>could own"]
  t1 -- "config cannot<br/>say it" --> gate{"👤 worth code?<br/>the human's call"}
  gate -- yes --> t2["2 · that client's own page,<br/>composed of shared pieces"]
  gate -- "not yet" --> wait["reported, and waits"]
  t1 -. "data stays in" .-> extra["extra<br/>on the record"]
  t2 -. "data stays in" .-> extra
  t1 -- "✗ never" --> refused["a variant knob on<br/>a shared body"]
  t2 -- "✗ never" --> refused
```

- **Tier 1, config, and it is the default: every difference that is a *value* an operator or the
  root could own** — a label, a logo, a colour, a declared field, a switch over an existing
  affordance. A common pattern belongs here whichever client asked. **The test:** could an operator
  be handed this switch and get it right? What carries it: `TenantConfig`
  (`shared/src/config.ts`'s `TenantConfig`), and a company's declared fields
  (`shared/src/fields.ts`'s `FIELD_KINDS`) whose values live in `extra`. *The honest limit:*
  `TenantConfig` holds nine presentation fields and no `features` object. The per-company switches
  built so far are the operator's own records beside it (`shared/src/records.ts`'s `recordKeys`:
  `staffSwitches`, `signInMethods`, `settingsShown`: the staff fields switched on, the four sign-in
  methods and the Settings groups shown), each a switch over an existing affordance, which is tier 1,
  and the BFF refuses acts by them ([the 403s](bff.md#a-401-ends-the-session-a-403-ends-only-the-act)).
  The smallest honest extension for a behaviour no such record holds is one defaulted `features`
  record on `TenantConfig`, each key named for the behaviour and never for
  the client, defaulted on read as `extraSchema` is ([extra](extra.md#the-rules)). That is a
  code change, and it belongs to the first piece that needs it.
- **Tier 2, that client's own page, and the gate is commercial: the human decides whether a
  difference is worth code, and the machine never decides it.** The machine says which tier a
  request falls in and what the code change would be, with its files; a request config cannot
  express is reported and waits, not begun. **The test:** name what the default screen and the
  client's would share; if the answer is "the route", it is a page.
- **Refused: a client's difference never enters a shared body, not even behind a knob, and no
  client is named in shared code.** *Why:* the
  knobs arrive and never leave, in the body everyone depends on. The legacy's variant did keep its
  own promise — its bodies stayed client-agnostic, the only client-named symbol across the three
  being a comment restating that rule — so this is a refusal on where the mechanism ended, not a
  judgement of that code.
- **A client's own page is composed of the shared pieces, never a copy of the default page's
  body.** *Why:* otherwise one melting pot becomes N drifting copies, which is this review's top
  finding. What makes it possible: one `Api` passed in (`ui/src/page.ts`'s `PageProps`), one load hook
  carrying refusal handling (`ui/src/page.ts`'s `useLoad` and `refusal`), one
  loading/failed/retry component (`ui/src/frame/Loaded.tsx`) and a kind-driven list.
- **Three extractions come before the first client page exists** — a piece, not a line: the page
  shell (title, action row, `Loaded` wrapper), once written by hand twice, now
  `ui/src/parts/PageShell.tsx`'s `PageShell`, one component a client page takes; a list kind as the
  entry point, so a client's list is a new `LISTS` entry and not a copy of `ListPage`
  (`ui/src/listSheet.ts`'s `LISTS`); and the row and detail pieces a client page would re-lay out,
  named as pieces of their own and exported the day their first caller exists, since the dead-export
  check refuses an export nothing imports (`ui/src/parts/KindRecords.tsx`'s `KindRecords` is named and
  exported; its row is named, private until a client page re-lays it out). *Why:* until they exist a client page can only be a copy, so the commercial gate holds
  on that ground alone.

**A yes** commits to the policy and to that ordering, and to nothing being built today: the machine
answers every such request with its tier and its price, and waits. **It does not** commit a
`features` object, a client page, or any client's name, and it rewrites none of the code that
exists. The one code change it makes certain is the `features` record above, and it arrives with
the first piece that needs it, priced then.

**A no** reopens the question of tier 2 only: the machine would need another answer for a
difference config cannot express, and the three extractions would lose the ground they stand on.

## 2. A tier changes what a screen offers, never how it behaves

**A tier changes what a screen offers, never how it behaves when it refuses, confirms or saves.**
*Why:* one behaviour everywhere, so no client's screen surprises an operator who learned another.
It is the human's "don't make user surprise or confuse" as a rule about the product: a client may
be offered different fields, lists, labels and screens, and a refusal, a confirmation and a save
must still look and act the same wherever the operator meets them.

**A yes** commits to that as the test a client page is judged against, and to the one shape for a
refused save ([the code convention](../conventions/code.md#the-winner-named)'s first row) being the
one every new form is written to. **It does not** freeze the behaviour itself: the repo may change
how a refusal reads, for every screen at once, and it does not ask any existing form to be rewritten
ahead of a piece that touches it.

**A no** means a client page may carry its own behaviour as well as its own content, and the
refusal shape in the code convention becomes a preference rather than a rule.

## 3. Server data and client state

**A list the browser keeps a copy of is read through `useCopy` (`ui/src/copies.ts`, adopted 2026-11-28 on the
conditions below, three kinds today: staff, customers, products); every other read goes through `useLoad`
(`ui/src/page.ts`'s `useLoad`, or its second form `useLoads` for a list read a part at a time, the orders' weeks); both are drawn through `Loaded` (`ui/src/frame/Loaded.tsx`); there is no third way
and no store, so a screen that keeps no copy reads the server on every mount, and a write puts its answer into the read or the copy or marks the other reads it changes stale.
Client state has two homes and no third: how a list is filtered or paged goes in the URL, what the device keeps
between visits in `ui/src/device.ts` and, for the text size, `ui/src/textScale.ts`. No component calls `fetch`.** *Why:* a copy is kept only where a list is large
and read by many screens, and a check beside it sends the version held, so an answer of "no change" keeps it; every
other screen is correct by construction, its cost a wait wherever it reads the server (a page visited again is drawn from its last data at once while it reads again, `useLoad`), drawn by `Loaded`
and, for the screens that draw their own, by `Boot`, `JoinPage`, `QrLanding` and `ServicesPage`. A store would be
a third home for what has two. The library is TanStack Query, and both hooks sit on the one query client
(`ui/src/queries.ts`'s `makeQueryClient`): `useLoad` for the reads that keep no copy, `useCopy` for the three lists, every mount reading
again while the last data is drawn. A write keeps its answer in the read (`useLoad`'s `put`) or the copy
(`ui/src/copies.ts`'s `putDoc`, `dropDoc`), and `ui/src/queries.ts`'s `withStaleMarks` marks the other reads
the call changes stale (`STALE_AFTER`) or empties a copy (`DROPS_COPY`: the staff setup save and the three
imports), read again at their next visit; `reload()` serves a read whose answer the write does not give. The BFF's side
of the copies is [its memo](bff.md#a-copy-answers-no-change-for-the-version-held-and-a-deploy-sends-every-copy-whole-once).

**A cache is adopted only when one of these is true and named in the piece adopting it:** one read
is made by three or more screens *and* answers a list too large to re-read each visit; a screen
refetches accumulating data it already holds; or a wait is measured and attributed to a repeated
read. `useCopy` is the one adoption so far, the staff list's first and the customers' and products' after it.
**Filters stay out of it whenever it comes:** the legacy moved them out to plain storage after a
debounce lost a write and a date window picked yesterday hid today's rows.

**A yes** keeps what already holds and commits no code: it makes those three the only grounds on
which a cache may be proposed, and each must be named in the piece that proposes one. **It does
not** rule the library out, promise the replacement will be done when a condition is met, or commit
a spinner to stay on any particular screen.

**A no** means a cache may be adopted on a judgement call instead, and the second home for client
state (the URL and the device) stops being the whole list.

> **Last amended** 2026-12-10, by the dev-memo campaign (the head says the decisions are decided; `useLoads` named in section 3); 2026-12-06, from the memo review of the code; section 3's one cache and its "no third way" stand
> on the human's words "all yes" to the week's review of 2026-12-03 (R20), and "1 yes" of 2026-12-06 to keeping that
> rule as written.
