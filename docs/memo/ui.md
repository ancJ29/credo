# ui

> **Decided** 2026-11-10: the promises the screens make to whoever uses them and whoever ships them,
> gathered into one memo because they were written nowhere. Each section below is one claim a caller
> can be surprised by, read from the code rather than from the design. The menu's half of
> `architecture-detail.md`'s _Who may do what_ was **moved** here, not copied.

## At a glance

**The UI decides nothing; it only reacts, and what it does with a refusal is the whole of its
behaviour.** Follow one person: they open an address, which picks the gallery, the public sign-up page, the console or the client
app; the client app reads the company's settings and then who is signed in; the menu is drawn from what that person
may do; a page reads its data; and then the answer decides what they see.

```mermaid
flowchart TD
  open["a person opens an address"] --> gal{"/48b74d079/gallery<br/>or below it?"}
  gal -- "yes" --> pc{"a computer?"}
  pc -- "yes" --> gallery["the design system's gallery:<br/>asks no company, no sign-in"]
  pc -- "a phone or a tablet" --> notfound["the not-found screen"]
  gal -- "no" --> signup{"/sign-up ?"}
  signup -- "yes" --> signuppage["the public sign-up page:<br/>no company, no sign-in"]
  signup -- "no" --> which{"/operator or<br/>/operator/… ?"}
  which -- "no" --> client["the client app:<br/>the company's settings,<br/>then who is signed in"]
  which -- "yes" --> operator["the operator console:<br/>asks no company"]
  client --> menu["the menu, drawn from<br/>what the person may do"]
  menu --> page["a page reads its data"]
  page --> answer{"the answer?"}
  answer -- "the data" --> drawn["drawn"]
  answer -- "401" --> out["the handle dropped,<br/>the sign-in screen back,<br/>the form lost"]
  answer -- "403" --> reread["who they are, read again;<br/>the menu and routes redraw"]
  answer -- "409" --> conflict["not a failure: the screen<br/>offers the newer record"]
  answer -- "anything else, or no answer in 15 seconds" --> failed["the failed state,<br/>with a retry"]
  page -- "the screen throws<br/>while drawing" --> crashed["the crash page:<br/>a Reload button"]
  operator --> opcall{"a 401 on the<br/>console?"}
  opcall -- "yes" --> modal["a passkey prompt over the page:<br/>the handle and the form kept"]
```

Drawn from [`App.tsx`](../../ui/src/App.tsx), [`ClientApp.tsx`](../../ui/src/ClientApp.tsx),
[`OperatorApp.tsx`](../../ui/src/OperatorApp.tsx), [`page.ts`](../../ui/src/page.ts),
[`api.ts`](../../ui/src/api.ts), [`Loaded.tsx`](../../ui/src/frame/Loaded.tsx) and
[`ErrorBoundary.tsx`](../../ui/src/frame/ErrorBoundary.tsx).

| It promises                                                          | Protects against                                        | Why                                                                                                                 |
| -------------------------------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| A 401 signs a client's person out of the device                      | a lapsed session reading on                             | [401](#a-401-signs-a-clients-person-out-and-an-operators-only-asks-for-the-passkey-again)                           |
| An operator's 401 keeps the handle and the form                      | a half-typed client lost to an idle hour                | [the operator's 401](#a-401-signs-a-clients-person-out-and-an-operators-only-asks-for-the-passkey-again)            |
| A 403 makes the app read who the person is again                     | a right taken away still drawn in the menu              | [403](#a-403-makes-the-app-read-who-the-person-is-again)                                                            |
| Every call waits at most 15 seconds, and none is re-sent             | a spinner for as long as the network holds the call     | [the 15 seconds](#every-call-waits-at-most-15-seconds-and-none-is-re-sent)                                          |
| One bundle, two apps, chosen by the address                          | a second deployment for the console                     | [one bundle](#one-bundle-serves-both-apps-and-the-operators-console-ships-to-every-clients-browser)                 |
| A page a person may not open is never drawn, and makes no call       | nothing structural. The server asks again on every call | [the guard](#a-screen-never-guards-so-a-page-the-person-may-not-open-is-never-drawn)                                |
| A failed load says so and offers another try; a failed re-read keeps the data held | a blank screen, or held data thrown away | [a failed load](#a-failed-load-offers-another-try-and-a-failed-re-read-keeps-the-data-held)                        |
| A page's read is kept for the session, and a write marks what it changed | a page drawing an answer another session or an older write left | [the kept reads](#a-pages-read-is-kept-for-the-session-and-a-write-marks-what-it-changed)                           |
| A screen that throws draws a crash page with a Reload, never a white screen | a blank window                                   | [the crash page](#a-screen-that-throws-draws-a-crash-page-with-a-reload-never-a-white-screen)                       |
| A save is never re-sent by the app, and an add carries its own id    | a save applied twice, an add made twice                 | [a save](#a-save-is-never-re-sent-and-an-add-pressed-again-is-one-record)                  |
| The fake and its demo company are not in the app's build             | a client's browser holding invented data                | [the fake](#the-fake-is-compiled-out-of-the-apps-build-and-fake-on-a-deployed-address-does-nothing)                 |
| The text on a client's colour is picked for that colour, by one rule | white text on a colour it cannot be read on             | [the text on the colour](#the-text-on-a-clients-colour-follows-the-colour-by-one-rule-and-markup-never-names-white) |

**Every call has a deadline.** A call waits 15 seconds and then fails, and nothing is re-sent
([the 15 seconds](#every-call-waits-at-most-15-seconds-and-none-is-re-sent)); the one spinner with no
end is a read held back while the browser says it is offline. **And the
menu is only as fresh as the last time the app read who the person is** — a right newly _granted_
is never discovered without a reload
([the menu](#the-menu-changes-only-when-the-app-reads-who-the-person-is-again)).

## A 401 signs a client's person out, and an operator's only asks for the passkey again

`ui/src/page.ts`'s `refusal` is the whole rule, and it is three lines: a 401 calls the page's
`onSignedOut`, a 403 calls its `onForbidden` where it has one, and **anything else — any other
status, and a transport failure — does neither** and is the page's own failure. What `onSignedOut`
_does_ is then the app's, and the two apps do opposite things.

- **A client's person is signed out of the device.** `ui/src/ClientApp.tsx`'s `signedOut` clears the
  kept handle, ends and clears every kept copy and the query cache, removes that person's kept list
  narrowings and sets the signed-in person to none, which makes the app draw the sign-in screen in
  place of the shell. Every mounted page unmounts, so **a half-typed form is gone.**
- **An operator keeps the handle and the page.** Every route on `ui/src/OperatorApp.tsx`'s console
  answers a 401 by opening `ui/src/parts/SessionEnded.tsx`'s `SessionEnded` over the page: a modal
  with no close button, no escape and no click-outside, whose two ways out are a fresh passkey touch
  and signing out. The page keeps what was typed, and **the refused request is not sent again by
  itself.** The one 401 that does drop an operator's handle is the console's own boot.
- _The surprise, and it is this package's largest:_ **"a 401 signs you out" is true for a client's
  staff and false for an operator.** A reader who learns the rule from one app will get the other
  wrong.
- _Held by:_ `ui/src/page.test.ts` for the rule, `ui/src/App.test.tsx` for the client's side and
  `ui/src/OperatorApp.test.tsx` for the operator's, which asserts in its own words that the page
  stays with what was typed and the make is not sent again.
- _Hazard no gate catches:_ `useLoad` (and `useCopy`) call `refusal` inside the query's own read,
  once per failed read, **whether or not its page is still there**, so a read that ends after its page
  has left still fires the refusal. On a client's side
  that is harmless — signing out twice is signing out. On the console a late 401 can re-open the
  passkey modal over a console that has just signed in again, and only another touch or a sign-out
  closes it. Every branch of this is covered; the interleaving is not. _Trigger:_ the first report
  of a passkey prompt that will not go away.
- _Hazard no test catches:_ that the client's half-typed form is lost. The inverse is asserted — a
  400 keeps what was typed — and the 401 case is not.

## The handle lives in the browser's storage, where "Remember me" says, with no clock of its own

`ui/src/device.ts`'s `createDeviceStore` takes two storages: the kept one (`localStorage`) holds the
operator's handle, the device's id, the client's code, the chosen language, the language the last
boot showed, some menu state, each table's column widths per company and each person's list
narrowings (`ui/src/listKeep.ts`, swept after `KEEP_MS`, 4 hours unused, at boot; `ui/src/textScale.ts`
keeps the phone's text size beside them), in the clear, and the session handle where the person ticked "Remember me"; unticked, the session
handle sits in the tab's own `sessionStorage` instead, never in both, and a sign-out or a 401
clears it from both. The app sends the handle as a header on every call — never as a cookie — and the device's id with it, both read from the store at each call (`ui/src/api.ts`'s `deviceId`), so two tabs that minted an id at once then send the one the storage holds last. **There is no
expiry timer in this package at all.** The week a session lasts is the back end's
([the BFF's memo](bff.md#a-session-lasts-a-week-and-an-operators-an-hour-unused)), and a device
learns its session has lapsed only from the 401 on its next call.

- _The surprise for a caller:_ one device can hold a client's sign-in and an operator's at once —
  they are separate keys, and a call picks one by which app asked.
- _And:_ **signing out does not unlink the device.** The handle is removed, with the person's list
  narrowings, the query cache and every kept copy ([the kept reads](#a-pages-read-is-kept-for-the-session-and-a-write-marks-what-it-changed));
  the client's code, the chosen language and the operator's handle survive, so the next visit boots
  the same company. The device is signed out whether or not the service heard, deliberately: the
  call's failure is swallowed.
- _Price of the choice:_ a device that once followed a client's link boots that client forever from
  the bare address, and following a second client's link replaces the first — whereupon the first
  company's handle is refused at the second and dropped. _Except at a company's own address:_ each
  company's address is its own origin, so its device storage is its own, and the address, not the
  stored code, names the company.
- _Hazard no gate catches:_ an unticked sign-in ends with its tab, not with the browser: a browser
  set to reopen its last tabs restores their `sessionStorage` and brings the sign-in back, as on any
  site (the machine's decision, 2026-11-23 15:43, under `docs/decisions.md`'s 2026-10-30 row, since details are the machine's until a client signs; the human is told in the chat, and a no adds the plan's back-end step, an unticked sign-in also ending on the server after some hours; no server-side end is added now), so a sign-in that must not
  outlive a browser's restart cannot lean on the tick. _Trigger:_ the first report of an unticked
  person found signed in after a restart.
- _Hazard no gate catches:_ the session, device, client and language keys are read and written
  unguarded. A browser with site data blocked, or a private window that throws on access, is untested
  territory there; the column widths, the text size and a kept narrowing's read catch a denied or
  broken storage.

## A 403 makes the app read who the person is again

On a client's page a 403 reads `me` again and redraws from the answer: if the right is gone the
route wrapper replaces the page with the forbidden notice (`ui/src/i18n/en.ts`'s `en`, key `forbidden`); if the right is still
there the page shows its own refusal and the person can try again. **On the operator console
nothing supplies that callback at all**, so a 403 there falls through to the page's generic failure.

- _What the person is shown is the page's wording, never the back end's._ The refusal's body is not
  read for anything but a 409, so every page shows its own string. A screen on `ui/src/useSave.ts`'s
  `useSave` gets the outcome `forbidden`; those with words of their own for it keep them in
  `ui/src/i18n/en.ts`'s `en` (keys ending `Forbidden`, and `reconcile.forbidden`), and the rest show
  their save-failed message (the `saveFailed` family, which says the inputs have been kept).
- _The surprise:_ **two call sites read a 403 as something else entirely** — changing one's own
  password reads it as "the current password is wrong" (`ui/src/api.ts`'s `changePassword`), and
  adding one's own passkey, with no password sent, as "the sign-in is too old to add one" (`ui/src/pages/client/OwnPasskeyPage.tsx`'s
  `add`; with one sent, `ui/src/api.ts`'s `ownPasskeyOptions` reads it as a wrong password). `ui/src/page.ts`'s `refusal` is the one home of the permission reading (it names a 403 `forbidden`), and its
  own comment admits what holds it: _a predicate is a value, so nothing but review stops another
  copy of this check._ `pnpm counts` counts the copies.
- _Hazard no test catches:_ the re-read swallows every failure but a 401. A 503, a transport failure
  or a reply in the wrong shape does **nothing at all** — no message, no retry — and the person
  keeps the permissions they had. The only trace is the page's own 403 message.

## One bundle serves both apps, and the operator's console ships to every client's browser

`ui/src/App.tsx`'s `App` picks from the address: the gallery (`isGalleryPath`), the public sign-up
page (`isSignUpPath`, exactly `/sign-up` at any company's address, which draws
`ui/src/pages/SignUpPage.tsx`'s `SignUpPage` with no company boot and no sign-in), the console
(`isOperatorPath`) or the client app, so the console is not a second deployment. Neither app's boot
runs for the other: the client app reads a company's settings before anything and an operator belongs
to no company. Inside the console, `ui/src/OperatorApp.tsx`'s `OperatorApp` sends `shared`'s
`JOIN_PATH` to the join page outside the console's own sign-in. The split is reactive
rather than decided at boot, because the predicate reads the router's location.

- **The consequence a shipper can be surprised by:** two routes are split off, the gallery's
  (a `React.lazy` in `ui/src/App.tsx`, `Gallery`) and the QR scan page's (a `React.lazy` in
  `ui/src/ClientApp.tsx`, `QrScanPage`, fetched with the QR reader `ui/src/qrRead.ts` loads from
  `jsqr` only when someone opens the page), and the two spreadsheet libraries are loaded on
  demand by `ui/src/importFile.ts`; `ui/vite.config.ts` declares no manual chunks. Everything
  else is one entry of React and Mantine, about 1,010 kB raw when it was last measured (open item
  555). **The console's code, its routes and its words are all in the entry file a client's phone
  downloads on first load** — grep the entry for `/operator/clients` and it is there.
- _What the code says about itself:_ `ui/vite.config.ts`'s comment names the split and sets the
  1,000 kB warning limit that the entry is already past, and "one bundle" is a fair description of the apps and not of the
  files: a build emits an entry and the chunks above. The number of files and their sizes are read
  from a build (`pnpm --filter @credo/ui build`), never from this page.
- _The rule:_ split off a page that is heavy or that a client never opens: the gallery, the scan
  page and the spreadsheet readers, each by its own dynamic import. The console's pages stay in the entry, since
  the predicate reads the router and an operator's address is the same app.
- _Hazard no gate catches:_ nothing fails when the entry passes the warning limit, because a build warns and a warning fails
  nothing. _Trigger:_ the entry reaching 1,000 kB, when the build starts warning: it has (open item 555).

## The operator's address is matched exactly, and a near miss is a client's app

`isOperatorPath` is two string tests: the path is exactly `/operator`, or it starts with
`/operator/`. Both are case-sensitive and neither is fuzzy. So `/operator`, `/operator/`,
`/operator/clients` and `/operator?x=1` reach the console, and **`/operators`, `/operatorsomething`,
`/OPERATOR` and `//operator` reach the client app**, with no hint that the operator's address was
meant: on an unlinked device that is the "we do not know this address" screen, and on a linked and
signed-in one the person is silently sent to the first page of their own menu.

- _Hazard no test catches:_ no test covers a near-miss address. The console's own test named "opens
  at every address under `/operator`, and nowhere else" renders only addresses _under_ `/operator`;
  the second half of its name is not asserted.

## Every call waits at most 15 seconds, and none is re-sent

`ui/src/api.ts`'s `createApi` sends every call through its inner `send`, which gives the request
`AbortSignal.timeout` of the call's limit; the limits `SEND_MS`, `UPLOAD_MS` and `IMPORT_MS` are all
`shared/src/calls.ts`'s `CALL_WAIT_MS` (`FUNCTION_LIMIT_MS`, 10 seconds, plus `NETWORK_MARGIN_MS`, 5
seconds), the one home of the bound. Past it the request is cut and `send` throws `ApiError` with no
status, so a page shows its failed state with its retry and the boot shows the unavailable screen
with its retry. The photo's own `PUT` to its store waits `PHOTO_SEND_MS`, 20 seconds
(`createApi`'s `putPhoto`). Nothing is re-sent by the app: `ui/src/queries.ts`'s `makeQueryClient`
sets `retry: false` and `refetchOnReconnect: false`.

- _The surprise for a caller:_ a transport failure, a timeout, a reply the schema cannot read and an
  answer with no JSON in it are **one error** — `ApiError` with no status — and so indistinguishable
  from each other.
- _And the hop is named for the operator only._ `ui/src/api.ts`'s `hopOf` calls a failure the
  store's when the answer came back in the back end's own error shape as a 503, and the back end's
  otherwise; the console's unavailable screen says which. A client's staff are never told: they get
  the dictionary's `common.unavailable` (`ui/src/i18n/en.ts`'s `en`).
- _The one spinner with no end:_ the reads made through the query client (`useLoad`, `useCopy`)
  keep TanStack Query's default `networkMode: 'online'`, which no file in `ui/src` sets, so a read
  started after the browser fired its `offline` event is held, not sent, until its `online` event: a
  spinner whose 15 seconds never starts. Writes are plain calls and are not held.
- _Price:_ a create that lands after the 15 seconds is reported as failed, so the double create of
  [a save](#a-save-is-never-re-sent-and-an-add-pressed-again-is-one-record)
  is wider than a double click. The back end bounds its own call to storage
  ([the BFF's memo](bff.md)), and the page's bound sits outside it.
- _Hazard no gate catches:_ the browser's offline event is not simulated by any test, so the held
  read is read from the library's default and not from a run.

## A failed load offers another try, and a failed re-read keeps the data held

`ui/src/frame/Loaded.tsx`'s `Loaded` draws a page's data in three states, and the reads go through
`ui/src/page.ts`'s `useLoad` (`useLoads` for several reads of one kind as one state, the orders' weeks), and the kept lists through `ui/src/copies.ts`'s `useCopy`, into it: a
spinner while loading, an alert (the dictionary's `common.loadFailed`) with a button wired to the
reload, and the page itself when ready. **So a slow request is distinguishable from a failed one**
— a spinner against an alert — and a request that never answers ends in the alert after 15
seconds ([the 15 seconds](#every-call-waits-at-most-15-seconds-and-none-is-re-sent)). The menu, the
language switch and sign-out are siblings of the page body, so the person can navigate away.

- _Except where data is held:_ `useLoad` is `ready` whenever the query holds data and the error is not
  a refusal, so **a failed re-read over held data keeps the data drawn** and sets `checkFailed`;
  only a refusal (a 401 or a 403, `isRefused`) or no data at all shows the failed alert. A page
  visited again draws its last data at once while the read runs again; the why is
  [the caching memo's](divergence-and-caching.md).
- _Hazard no test catches:_ **a page that does not wire `checkFailed` shows the old data with no
  sign at all.** The pages that do show it as `ui/src/parts/CopyAge.tsx`'s `CopyFailed` ("Couldn't
  refresh; showing the saved copy.", `common.copyFailed`) or as a `failed` or `stale` prop on their
  own list (the staff and record lists, the settings, the order and the delivery pages, the driver's
  day). A new page copied from one that does not wire it is silent.
- _Over several reads:_ `useLoads` fails the whole when any read failed with nothing held or was
  refused, sets `checkFailed` when one failed over data held, and says `settled` when none is
  pending; each read's refusal goes through `refusal`, as in `useLoad`.
- _Except at the boot._ `ui/src/frame/Boot.tsx`'s `Boot` draws a retry button only in its
  unavailable state; while loading it is a bare spinner filling the window, with no frame, no menu
  and nothing to click. The settings read has the same 15 seconds as every call, so a back end that
  accepts the connection and never answers ends in the unavailable screen, whose retry re-boots.
- _And a sign-in that fails on the network loses what was typed._ A 401 keeps the form and says
  `refused`, and a 429 keeps it too and says how long to wait (`ui/src/ClientApp.tsx`'s `submit`,
  through `ui/src/waitWords.ts`); **any other failure replaces the whole app with the
  unavailable screen**, and its retry re-boots, so the typed name and password are gone. The same
  happens to a QR landing whose sign-in fails for any reason but a 401. A passkey sign-in has its
  own outcomes (`notGiven`, `passkeyRefused`) before the unavailable screen. _The scan page keeps
  itself:_ `ui/src/pages/client/QrScanPage.tsx` signs in by the same call and, on any failure but a
  401, says the service is unavailable and keeps the page and what was typed.

## A page's read is kept for the session, and a write marks what it changed

One TanStack Query client serves each app (`ui/src/queries.ts`'s `makeQueryClient`, made in
`ui/src/ClientApp.tsx`'s `ClientApp` and `ui/src/OperatorApp.tsx`'s `Console`): no retry, no read on
focus or on the network's return, and `staleTime: 0`, so every mount reads again and draws the last
data meanwhile. `useLoad`, `useLoads` and `useCopy` all sit on it; there is no other store.

- **The client's cache belongs to one company and one session:** `ClientAppBody` clears it when the
  company's code or the session's handle changes, and `signedOut` clears it, with every kept copy
  (`endCopies`, `clearCopies`). The console's belongs to the round and the operator signed in.
- **A write marks the reads it changes stale.** `ui/src/queries.ts`'s `withStaleMarks` wraps the api
  handed to pages by the table `STALE_AFTER` (every api call is listed, so a new call left off does
  not compile); a page open now reads again only when it says so. `DROPS_COPY` empties a copy
  outright after the staff setup and the three imports. A write that answers a record's document puts
  it into the cache itself (`useLoad`'s `put`, `ui/src/copies.ts`'s `putDoc` and `dropDoc`);
  `reload` is for a read whose answer the write does not give.
- **The staff, customer and product copies** (`ui/src/copies.ts`'s `COPIES`) are checked at most
  every `CHECK_EVERY_MS` (60 seconds) at a page's open, and on a tab shown again after `TAB_CHECK_MS`
  (10 minutes); a check sends the version held and keeps the copy on "no change". The staff's copy is
  drawn through `ui/src/sees.ts`'s `useStaff` alone, by what the person may see; when it moves, the app asks
  who they are again. The version is the BFF's
  ([the BFF's memo](bff.md)).
- **In the real build the copies are kept in IndexedDB** (`ui/src/main.tsx`'s `copyStore`, an
  `idb-keyval` store `credo/copies`), one per company, session and kind (`copyPersister`: the
  company's code, a 16-hex hash of the session's handle, the kind), with no age limit
  (`maxAge: Infinity`), dropped when the shared schema refuses them or `FORMAT` changes, and every
  copy of every company cleared at each sign-in and sign-out (`clearCopies`). The fake, the walks
  page and the tests keep them in memory only.
- _Price:_ a revisit shows the last answer first, so a person can read data one read old for the
  length of a read.
- _Hazard no gate catches:_ a read keyed without one of its arguments shares one cached answer
  between two records and **draws another record's data**, and fails nothing; and a page that does
  not wire `checkFailed` shows old data silently
  ([a failed load](#a-failed-load-offers-another-try-and-a-failed-re-read-keeps-the-data-held)).

## A screen that throws draws a crash page with a Reload, never a white screen

`ui/src/frame/ErrorBoundary.tsx`'s `ErrorBoundary` draws the dictionary's `crash` words and a Reload
button in place of a subtree that threw while drawing. Both apps wrap their routes in one, tried
again when the address changes, so the menu still leads out of a broken page, and the shell around
them in another with `reloadOnly`, which only a reload tries again. `ClientApp` wraps the signed-out
door's routes too.

- _Price:_ a broken shell takes the menu with it, and the person's only way back is the reload.
- _Hazard no gate catches:_ an error thrown in an event handler or a read, outside a draw, is not a
  boundary's: it is the page's own failed state or nothing at all.

## A screen never guards, so a page the person may not open is never drawn

The rule is `ui/CLAUDE.md`'s — a rule the server must hold belongs in the back end — and what it
means for behaviour is this: the **screen** does not guard, but the **route wrapper** does, from the
same predicate the menu uses. `ui/src/nav.ts`'s `CLIENT_ROUTES` holds one guard per route, answered
by `answers`; `ui/src/ClientApp.tsx`'s `ClientRoutes` replaces a page the person may not open with the
forbidden notice. So a person
who types the address of a page their menu lacks **gets no screen and makes no call** — there is no
403 round trip, because nothing is sent.

- _What stops a breach:_ nothing here, and nothing here needs to. The back end asks the same
  question on every call ([the BFF's memo](bff.md#the-permission-layers-are-read-on-every-call)), so
  a breach of this check is a wrong screen and never a wrong act. `ui/src/nav.ts` says so in its own
  comment: this is a view of the guard, never the guard.
- _The surprise:_ **not every route asks the menu's question.** A new order asks the orders menu's
  question and `orders.canCreate`; a new customer or product asks its own list's menu question and
  its own `canCreate`; a new person asks `staff.canCreate` alone; and the three **import** addresses
  ask only whether the person is the root — no permission grants an import, and below a PC's width each of the three draws a computer-only notice
  instead (`ui/src/frame/ImportPcOnly.tsx`'s `ImportPcOnly`, for the rows marked `pcOnly`). The guards' home is
  `ui/src/nav.ts`'s `TABLE` and `KIND_ROWS`. Four routes are
  outside every check (the guard `own`): one's own password, one's own passkey, the passkeys list
  and the More page, so every signed-in person has them, and a person whose menu is empty has those
  four and the notice under the key `nothing` at every other address.

## The menu changes only when the app reads who the person is again

`me` is called from exactly two places, both in the client app's shell: the boot, and the re-read a
403 triggers. So the signed-in person — and with them the menu and every route check — changes on
these events only: a reload or first open, a successful sign-in, a 403 from a page that asks for the
re-read, one's own password change, and the removal of one's own passkey (both hand the app a new
session, `ClientAppBody`'s `replaced`). **There is no polling, no interval and nothing on
navigation.**

- _The asymmetry, and it is what a reader would not assume:_ a right **taken away** is
  self-correcting, because the page the person is on keeps drawing from the stale answer, its next
  call is refused 403, the re-read fires and the redraw replaces the page with the forbidden notice.
  A right **newly granted** produces no 403 at all, so **nothing in the app will ever discover it**:
  the new page stays out of the menu until the person reloads the tab.
- _Hazard no test catches:_ the granted case. Every branch of the re-read is covered; the event that
  never happens is not a branch.

## A save is never re-sent, and an add pressed again is one record

Nothing in this package re-sends a mutation. What keeps a hand-retry safe is the request's own
content rather than anything the client does: a save carries the version it was read at, so a
retry of a save that silently landed is answered 409, which `ui/src/api.ts` turns into a
**result** — the screen says the record moved and offers the newer one. An add carries an **id the
page made as its form opened** (`ui/src/ids.ts`) and sends the same one at every press, so
a retry of an add that silently landed is the same add: the back end answers the record as it
stands, or, where this press sent other content than the first, a 409 that carries the record, which
`api.ts` turns into the `already` result and the page opens the record with a warning
(`useBefore`, the address's state `before`). A new customer, product, person or order is made once
by one form; "Thêm người khác" and a form opened again make a new id. Closing a day names the requests
the screen showed.

- _What is not covered, and it is real:_ a form closed and begun again is a new record; an add sent
  later with no network, and the Excel imports, are not keyed (the imports take no id, and the
  back end refuses one); the back end keeps the last 100 ids of the orders' adds, so an order
  pressed again on another day after 100 other orders is not recognised.
- _The person's password:_ the root's first press shows it once. A press again after a lost
  answer answers none, so the person's page says so and offers the password window.
- _Hazard no test catches:_ the page's own id is made by the browser's randomness and clock; a
  second tab opened on the same form has its own.

- _The surprise for a caller of this package:_ **a 409 is never an error.** `ui/src/api.ts` declares
  a family of result types whose names end in `Result` (from `SaveResult` to `DeleteResult`), each
  a union of an outcome and a refusal the screen reads — a conflict, a taken code, a day that moved
  — so a caller that treats "the call threw" as the only failure will miss every one of them.

## The fake is compiled out of the app's build, and `?fake` on a deployed address does nothing

`ui/src/main.tsx` loads the fake only when the build's mode is the fake one. Vite replaces that mode
with a string literal at build time, so in the app's build the test is a constant false, the branch
is eliminated, the dynamic import is never reachable and no fake chunk is emitted. A build of this
package and a grep of every file it emits finds **no occurrence** of the demo company's code, the
fake's own storage key or the fake client's name. There is one entry for both builds; they differ
only in the mode and the output folder.

- _Held by:_ `scripts/src/fake.test.ts`, which runs both builds and asserts the markers are in the
  fake's bundle and absent from the one that is served. That is the assertion to point a shipper at.
- **So `?fake` on a deployed address is silently ignored**: the parameter is never read in that
  build, and the app boots against the real back end as if nothing had been asked.
- _The surprise:_ *_`?fake` is sticky for the tab, and the fake keeps its state somewhere else._ The
  first `?fake` writes a flag, so every later navigation in that tab stays on the fake even without
  the parameter. The fake is handed `sessionStorage` alone, so nothing the fake keeps survives the tab; the app is
  handed `localStorage` and, for an unticked sign-in, `sessionStorage` too, keeping that handle under
  `credo.session`, the key the fake reads, so in the fake build a tab holding a real unticked sign-in
  that then opens `?fake` boots signed in as the root (item 673). The fake also
  pins the pages to the data set's own day, whatever day it is opened on.
- _And the strip holds for this package's own build only._ `ui/src/scene.ts` imports the fake
  **statically**, and it is a published entry point of this package, which the walks page builds
  from. Any bundle built from that export carries the whole fake and the demo company's data, with
  no condition and no elimination. The claim is "the fake is absent from the app's build", never
  "the fake is absent from everything we ship".

## The text on a client's colour follows the colour, by one rule, and markup never names white

`ui/src/design-system/onBrand.ts`'s `onBrand` picks the ink for each of three
surfaces of a client's ten shades (the colour itself is shade 7, `ui/src/design-system/brandPalette.ts`'s `tenOf`): the
filled parts (shade 7, hover 8), the header (7 to 9) and the menu (9 to 8). White stays wherever it
reaches 4.5:1 against every shade of the surface's span; else the colour's darkest grey does, over
the lighter span `7, 6` for the filled parts, `5 to 7` for the header and `9, 8` for the menu; else
the span moves a shade at a time and the nearer pass wins. The theme's `variantColorResolver`
(`ui/src/design-system/appTheme.ts`) and the checks' `iconColor` read it, and `credoVariables`
(`ui/src/design-system/cssVariables.ts`) writes it as `--credo-on-filled`, `--credo-on-header`,
`--credo-on-menu`, `--credo-header-ground` (the signed-in header's one flat ground, the shade of the
header's span nearest the colour's own), `--credo-header-gradient` (the sign-in doors' sweep),
`--credo-menu-gradient` and each wash at its share of the
ink (`HEADER_WASHES` and `MENU_WASHES` in `ui/src/design-system/tokens.ts`, by role: `--credo-header-hover`
to `--credo-language-picked`, `--credo-menu-hover`, `--credo-menu-current`), so a screen reads a
variable and the same markup serves every colour. The rest of the UI's colours (the greys, the
text on a tint, the nine departments' colours, the locked avatar's ground) are made from the same one
colour by `ui/src/design-system/brandPalette.ts`'s `buildPalette` and written as `--credo-<role>` variables
by the same resolver, so no screen names a shade or a grey.

Brand-coloured text on white follows a second rule, `onWhite` (`ui/src/design-system/onBrand.ts`): the
first shade from 7 that reaches 4.5:1 on white, a shade darker at a time, else the colour's darkest
grey (amber's case). `credoVariables` writes it as Mantine's `--mantine-color-anchor`, `-brand-text` and
`-brand-outline` for every colour, and as `--credo-brand-text` for the frame.

- _The surprise:_ **a light client colour's buttons carry dark text, and its header and menu may be
  drawn from other shades than the colour.** An amber such as `#f59e0b` reads white on none of the three
  surfaces, so its filled parts, header and menu take the dark ink, and its links are the dark grey, not a
  shade of it. Where the filled parts take shades other than 7 and 8, `credoVariables` also
  rewrites Mantine's `--mantine-color-brand-filled` and `-filled-hover` (a button or check with no
  colour of its own reads those by name). The six stock colours keep white at shade 7 everywhere.
- _Held by:_ `ui/src/design-system/onBrand.test.ts` (the rule, `onWhite` included), `appTheme.test.tsx` (the parts, the links),
  `ui/src/frame/Shell.test.tsx` and `ui/src/pages/SignIn.test.tsx` (the header, the menu and the
  buttons on the gradient).
- _Not covered:_ the switch's thumb on a light colour's checked track (item 636).

## The company's formatted name is stored as typed and drawn only through `BrandName`

`formattedName` (`shared/src/config.ts`) is the root's HTML as typed, at most 1,000 characters, kept
whole; nothing cleans it on save, since the BFF has no DOM and a hand-made cleaner would have to
guard no reader. Every draw goes through `BrandName` (`ui/src/components/atoms/BrandName.tsx`), which
parses it with the browser's `DOMParser`, keeps `b`, `strong`, `br` and a `span` whose style is one
`color` of `#rrggbb`, unwraps every other element to its text, drops `script`, `style`, `template` and
comments with their text, and builds React elements from what it kept, never markup
(`ui/src/design-system/literals.test.ts` refuses `innerHTML` and its kin in the app's files).

- _The surprise:_ **a new place that draws the formatted name must use `BrandName`, or it draws
  unvetted HTML.** The tab, the logo's `alt` and the heading's reader take the plain `name`, which
  `BrandName` leaves beside the drawing for a screen reader. On the coloured header the colours give
  way to the header's text colour (`colours` false); on the white header and the card they show as typed.
- _Held by:_ `ui/src/components/atoms/BrandName.test.tsx` (the cleaning), `ui/src/frame/Shell.test.tsx`
  (the header), `ui/src/design-system/literals.test.ts` (no markup from a string).
- _Not covered:_ a mail or a document that draws the name later; revisit the cleaning at save then.

## The head per company is drawn by `CompanyHead`, above both branches

`ui/src/frame/CompanyHead.tsx` draws the manifest link, the tab icon, the icon an iPhone's home screen
takes (the 192) and the bar's colour; React hoists them into the head and removes them when the
branch that drew them leaves. It is drawn first in both branches of `ClientApp`, so the manifest link
is one element from the first draw to the signed-in page and is never redrawn as the settings
arrive. Before the settings the bar is credo's colour and there is no icon; the unknown-company and
failure screens put nothing of a company in the head, and the console never draws it.

- _The surprise:_ **the bar's colour is the shade the header's gradient starts at** (`barColour`),
  white for a white header; the manifest's `theme_color` is the plain colour, which the page's wins over.
- _Held by:_ `ui/src/frame/CompanyHead.test.tsx`, `ui/src/App.test.tsx`, `ui/src/indexHtml.test.ts`.
- _Not covered:_ the sizes made on a canvas (`ui/src/icons.ts`); the walk and an iPhone hold them.

## Every deployed page sends its calls through the tunnel, and the copies are kept sealed

`ui/src/main.tsx` reads `<meta name="credo-body-encoding" content="on">` from its own `index.html`
before the first call (`encodingOf`), written by whoever serves the page (`ops/app.sh`, through
`ridge_cli page`, and the local front under `BODY_ENCODING=on`; which environments get `on` is
[the BFF's memo](bff.md) and the operator's runbook, not this page's), so one build serves every
environment. `realParts` always hands `createApi` a `tunnelFetch`, started in the meta's mode: in
`on` it wraps each call to `/api/` into the sealed `POST /api/request` and returns a plain `Response`
built from the opened answer, and `api.ts` does not change. A call elsewhere (the photo's `PUT` to
its store) passes untouched. The staff, customer and product copies in IndexedDB are kept through
`scrambledStore`, which seals each value (the same codec, as base64 text): a copy kept in the other
mode does not open and is read again whole.

- _The surprise:_ **a page with no meta is plain, which is how the fake, `pnpm report` and every test
  run, and it heals to sealed on a 406.** In `off`, `ui/src/tunnel.ts`'s `tunnelFetch` sends a call
  plain; a 406 (the setting switched on after the page was served) sends that call again sealed and
  every later call sealed, with no reload. It refuses, with a `TypeError`, a `Request` object or a
  body that is not JSON text sent to `/api/`.
- _Price:_ the copy store is chosen once at boot (`ui/src/main.tsx`'s `copyStore`), so a page that healed
  keeps its copies unsealed until a reload.
- _Held by:_ `ui/src/tunnel.test.ts`, `ui/src/App.tunnel.test.tsx`, `ui/src/copies.test.tsx`.

## Where the rest is

- What belongs in this package and the file to copy: [`ui/CLAUDE.md`](../../ui/CLAUDE.md).
- How a screen is built and what it is judged by: [the UI convention](../conventions/ui.md).
- What the package is **for**, in one paragraph:
    [`architecture.md`](../architecture.md#what-each-part-is-for).
- The other half of the same wire: [the BFF's memo](bff.md).

## What this memo did not read

Read first-hand for this memo, whole: `ui/src/App.tsx`, `ui/src/page.ts`, `ui/src/main.tsx`, and
`ui/src/scene.ts`'s imports. **Measured first-hand:** the app's build and the greps of what it emits
for the console's words and the fake's; no number of files or sizes is kept here, since a build gives
them.

**Read on this memo's behalf by another agent, not line by line by its author:**
`ui/src/ClientApp.tsx`, `ui/src/OperatorApp.tsx`, `ui/src/api.ts`, `ui/src/device.ts`,
`ui/src/fake.ts`, `ui/src/nav.ts`, `ui/src/frame/Loaded.tsx`, `ui/src/frame/Boot.tsx`,
`ui/src/parts/SessionEnded.tsx` and the page modules. The claims above about the two apps' opposite
answers to a 401 were then re-checked directly against `ui/src/OperatorApp.tsx`'s own
`onSignedOut` calls and against `ui/src/page.ts`; the near-miss addresses were re-derived from
`isOperatorPath`'s expression; the deadline, the query client, the route table, the sign-out and the
crash page were read against the code at `ui/src/api.ts`, `ui/src/queries.ts`, `ui/src/nav.ts`,
`ui/src/ClientApp.tsx` and `ui/src/frame/ErrorBoundary.tsx`. **The rest of that reading was not
re-verified line by line**, in particular the route table's permission tests — a summary, which is the
shape of claim this repository's own review found wrong most often.

**No test file was read.** Every test named above is named by its path, from a listing of the
package's test files and from the other agent's reading of their `it(` lines, so a sentence here
about what a test asserts is that agent's reading and not this memo's. **Nothing live was run** but
the one build.
