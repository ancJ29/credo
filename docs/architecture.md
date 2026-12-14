# How credo is built

This page is for a new developer. After it you can follow one click on a screen to the record it saves, say which part makes each decision, and know where a change to a rule belongs.

## At a glance

Everything a person does on screen becomes one call to a single back end, the [BFF](partners/words.md#bff). The back end decides who is calling and what they may do. It then saves the result as one record, under one key, in a store, [c-storage](partners/words.md#c-storage), that knows none of those rules.

So only the back end decides anything. The React app only draws what it is given, though a signed-in browser keeps copies of three lists (staff, customers, products) between visits and refreshes one when the store's tag for it moves ([the UI's memo](memo/ui.md#every-deployed-page-sends-its-calls-through-the-tunnel-and-the-copies-are-kept-sealed)), and the store only keeps what it is handed. That is why the picture below has so few arrows, and why the path under it is short.

Each [tenant](partners/words.md#tenant), one client's company inside the app, shares that back end. An environment is one [stack](partners/words.md#stack), everything it is made of, made and removed together, holding a home [box](partners/words.md#box), one machine, and any boxes added to it; the pooled shape keeps the one back end and spreads the tenants over those boxes. [Where a tenant's records live](#where-a-tenants-records-live) says which part is which. What runs on [ridge](partners/words.md#ridge), our shared test copy, and how many boxes it holds are on [the products page](products.md).

**The system, and what passes between its parts.**

```mermaid
flowchart LR
  browser["a person's browser<br/>[client] PC, tablet or phone · draws ui/"]
  subgraph edge["the edge · what ops/ declares in front of the system"]
    cdn["CloudFront<br/>[CDN] one distribution per environment"]
    s3[("the UI's files<br/>[S3 bucket] private, reached only by CloudFront")]
    api["API Gateway<br/>[HTTP API] one route for everything, throttled"]
  end
  subgraph vpc["one VPC · no route out to the internet"]
    bff["the BFF<br/>[Lambda, arm64] bff/ with shared/ · every rule in the system"]
    subgraph box["the services · the home box<br/>[EC2 t4g.nano]"]
      cs["c-storage<br/>[Go service, systemd] eight routes, no rules"]
      db[("the records<br/>[one SQLite file] copied to its own bucket within a second · whether it runs on ridge is in products.md; ridge holds only invented companies")]
      ab["audit-backbone<br/>[Go service, systemd] the activity log · installed on the box by the release"]
      abdb[("the activity entries<br/>[a second SQLite file] copied to its own path in the same bucket within a second")]
    end
    more["more boxes, each holding the tenants the operator puts on it<br/>[EC2] the pooled shape · whether one runs on ridge is in products.md"]
  end
  r2[("the delivery photos<br/>[Cloudflare R2] a private bucket per environment, outside the VPC · built; whether it runs on ridge is in products.md")]
  browser -- "asks for a screen, then calls /api/*" --> cdn
  cdn -- "serves the UI's files, cached" --> s3
  cdn -- "forwards every /api/* call, never cached" --> api
  api -- "invokes, handing over the request as an event" --> bff
  bff -- "reads and writes records, under two keys" --> cs
  cs -- "stores each record under its key" --> db
  ab -- "stores each entry" --> abdb
  bff -. "posts one activity entry for every change" .-> ab
  bff -. "reads a person's history" .-> ab
  bff -- "calls of a company on another box go there, reads and writes" --> more
  bff -. "signs a five-minute address for one picture; never calls R2" .-> r2
  browser -. "sends or reads that picture at the signed address, past the edge" .-> r2
  classDef apart stroke-dasharray: 6 4
  class ab,r2 apart
```

What the names in the picture mean:

- **CloudFront** is the front door. It serves the screens' files and passes every call on to the back end.
- **API Gateway** is the one route that hands each call to the back end.
- **VPC** is a private network with no way out to the internet.
- **Lambda** is the kind of program the back end is: it starts when a call arrives.
- **The box** is a machine; the storage runs on it.
- **S3 and R2 buckets** hold files: the screens' files, and the delivery photos.

**Key.** Each box names a thing that runs and, in square brackets, what it runs on. A rounded box is
a store. **A frame is a group of boxes that belong together.** Where that group is also a place, what it holds
runs inside it. The edge is the three things `ops/` declares in front of the system, the VPC is a network
with no way out of it, and the home box is one small server carrying the services.
**Every arrow is one way, from the caller to the thing it calls, and says what passes.** A **dashed**
box and arrow are built and mark what an ordinary read does not touch: an entry written for a change or read
for a person's history, a picture. What runs on ridge is in [`products.md`](products.md).

The first dashed box is the activity log. The back end writes an entry to `services/audit-backbone/` for
every change a person makes and reads a person's history back from it, wherever it is handed `AUDIT_URL` and
`AUDIT_KEY`; the release installs a log on every box beside c-storage, and the back end is handed the home box's, with an SQLite file of its own on each that
its own Litestream copies to the records' bucket within a second (`ops/litestream-log.yml`). The whole of that is [`docs/activity-log.md`](activity-log.md), and whether it runs on
ridge is in [`products.md`](products.md).

The further boxes are drawn solid, because a call of a company whose line names one goes there, an ordinary
read included. They are **built in the back end**, and whether one runs on ridge is in [`products.md`](products.md).
Each holds the tenants the operator puts on it, which [where a tenant's records live](#where-a-tenants-records-live)
describes. The back end and the local stack reach a second box, the operator can move a company from one box
to another, and a box is added to an environment by command (`ops/README.md`, "Adding a box").

The second dashed box is **built**, and its run on ridge is in [`products.md`](products.md). It is the photo store, where a
delivery's picture lives so that records hold only its object's name. The back end holds the bucket's key
and signs, but the VPC has no way out to R2, so the phone and the office's page carry the picture
themselves. The back end writes the photo's record and refuses to mark a request delivered without it
(`bff/src/routes/delivery-photo.ts`, `bff/src/photo-store.ts`'s `photoAddress`).
Where no photo store is set, asking an address is a 503, so no driver can deliver, and the environment
check is red.

**On this machine the picture is the same.** `scripts/src/running/front.ts` stands where CloudFront and the
HTTP API stand, so the app the walks picture is the app that deploys.

## One request, end to end

A person changes a customer's phone number. Every other action travels the same path. What differs is the permission asked at step 6, the key built at step 8 and the record written at step 9, never the shape.

| Step | What happens | Where in the code |
| --- | --- | --- |
| 1. The screen | The page draws the form and holds no rule of its own. It was handed one object to reach the back end with. The version it read goes back with the change. | `ui/src/pages/client/RecordPage.tsx`, `ui/src/parts/CustomerForm.tsx` |
| 2. The call | That object sends the call to the customer's own address, with three headers: the device, the client's code and the session handle the device keeps. No cookie, and nothing in the body says who is calling. On a deployed page the body encoding is on, so the page's fetch wraps the whole call (its method, path, the three headers and its JSON) into one sealed `POST /api/request`; a listener (a laptop, a test, a walk) sends the plain `PUT`. The mechanism is [the UI's memo](memo/ui.md#every-deployed-page-sends-its-calls-through-the-tunnel-and-the-copies-are-kept-sealed)'s and [the BFF's](memo/bff.md#on-every-deployed-environment-every-call-is-one-sealed-post-and-a-plain-call-is-refused). | `ui/src/api.ts`, `ui/src/tunnel.ts`'s `tunnelFetch` |
| 3. The door | The front door passes the call on uncached, and the back end's one function starts. CloudFront matches the call's path and hands it to the HTTP API, which invokes the BFF's one Lambda function. On a deployed page that call is the sealed `POST`: the BFF's tunnel route opens it and makes the inner call inside the same app, so steps 4 to 11 read the same and every hook still runs, and any other plain `/api/` call but the pictures and the manifest (`PLAIN_ROUTES`) is refused with a 406. | `bff/src/routes/tunnel.ts`'s `registerTunnelRoutes` |
| 4. The company | The client route's first hook, after the door's key, reads the client's code from its header. It finds the one index record that maps that code to the client's minted id, and puts the id on the request. **It scopes and never authenticates.** Two public reads, a company's pictures and its phone-app description, take the code from the address instead and read the company by the same lookup (`bff/src/app.ts`'s `tenantOfCode`); a company's own sign-up names no company at all. That record also names the tenant's box, none meaning the first box, and the call goes there ([below](#where-a-tenants-records-live)). A record naming a box the back end was not handed is a 503. | none |
| 5. Who is calling | The route's own guard asks for the signed-in person, before the body is read. The session handle is split into its id and its secret; the record is found by the id, the secret's hash compared, its expiry read and the sign-in's generation compared, then the record is slid forward. The device the call names is compared with the one the session was issued to: a handle used from another device, or from none, ends that session and is a 401, so a copied handle works nowhere. | `bff/src/calling/sessions.ts`'s `createSessions`, `bff/src/app.ts`'s `signedIn`, `bff/src/guard.ts`'s `guardRoutes` |
| 6. What they may do | One boolean: may this person do this act (see, add, change or cancel this kind of record)? The three permission layers are read on **every** call, department then position then the person's own, from the person's record and the staff setup. A staff call reads seven records in five sequential steps in all, [the BFF's memo](memo/bff.md#the-permission-layers-are-read-on-every-call)'s count. A no is a 403 here, before the body is read. **This is the only place the question is asked.** The menu asks the same question, but only to decide what to draw. | none |
| 7. The body | Only now is the request's JSON parsed, against the schema `shared/` declares and both halves use. A refusal is a 400 naming the field that failed, which is what the form shows. | none |
| 8. The key | The customer's key is built in one place: `tenant.`, the client's minted id, `customer.`, then the customer's id. **Nothing else in the repository builds a key**, which is why the store can be told apart from the rules at all. | `shared/src/records.ts` |
| 9. The write | The route reads the record, lays the new values over it, and writes it with the version the page read (the body's `version`) as the precondition. The client turns that into one `POST` to the service's records over the private network, the key and the data in its body and the version as `If-Match`. The `POST` carries the internal key and the BFF's own service key in headers, under a five-second bound. | `bff/src/routes/lists.ts`, `shared/src/c-storage.ts` |
| 10. The store | c-storage compares the tag it keeps beside the record with the precondition inside the write's own transaction. It either writes, under a new tag, or answers 412. **It knows nothing about customers, clients or permissions:** a key, some JSON, and which service asked. | none |
| 11. And back | A 412 is not an error to the BFF. It reads the record once more. A record that already holds exactly what was asked is its own write having landed, and counts as saved. Anything else is a 409 carrying the record as it is now, and the screen offers the conflict. **The version is never skipped.** | none |

## What each part is for

Ten parts make the system, four of them on the path that request took. **Each has one role, and
the role is what this page says.** What belongs inside a part, and the file to copy, are that part's own
`CLAUDE.md`.

**The screens are `ui/`.** Everything a browser draws: the client app, the operator console, the public sign-up page and the
design gallery (a chunk of its own), one bundle chosen by the address it is opened at, so the console is not a
second deployment (`ui/src/App.tsx`'s `App`, with `isOperatorPath`, `isSignUpPath` and `isGalleryPath`). Its only door to the back end is the one object
`ui/src/api.ts`'s `createApi` makes, and **a screen never guards**: a rule the server must hold
belongs in `bff/`. What that costs a person at a screen is [its memo](memo/ui.md), one section per promise. It says what a 401 ends,
what a slow network looks like and what a page they may not open does.

**The rules are `bff/`.** One back end for the UI: it resolves the company, then who is calling,
then what they may do, and only then reads or writes a record. It holds no state of its own, and it
is **one app with two entries rather than two back ends** (`bff/src/server.ts`'s `buildBff`, with
only the listener differing) — a local listener and Lambda are two ways of running the same rules,
and a rule has one home
([one home for one decision](conventions/code.md#one-home-for-one-decision)). What a caller can be
surprised by is [its memo](memo/bff.md), one section per promise. It says the order the back end decides in, what a 401
means against a 403, the bound it retries under, and what an unreachable store answers. On a deployed page every call reaches it as one sealed `POST /api/request`, opened
by `bff/src/routes/tunnel.ts`'s `registerTunnelRoutes` and made inside the same app, so every hook still runs.

**What the two halves agree on is `shared/`.** The wire contract, the record layout, the permission
catalogue, the bounds both sides check. A thing enters it when a second package reads it and not
before (`shared/CLAUDE.md`'s rule SH1), and nothing in it needs a runtime beyond the web's — no
`node:` import, no clock, no randomness — so one declaration serves a browser, a Lambda and a script
alike.

**The store is `services/c-storage/`.** One Go binary, one SQLite file, one listener, eight routes, and a
record whose meaning is the BFF's and not its own. A list is a prefix read in pages. Each page ends at 1,000 records or about 4 MiB, and the next starts after its last key.
The back end reads every page, so a list is never short. Orders and deliveries are still filed by day, which
keeps a day's list to a page. Its promises are a store's: a save over a record
changed since it was read is refused, one save happens at a time, and every path but the health
check needs a key ([its memo](../services/c-storage/docs/memo/c-storage.md), one section per decision). **Its one isolation
unit is the service, not the client** — which is why tenant separation is a prefix the BFF builds
and nothing the store enforces, and why a box holds one tenant or twenty with no change to it.

**The second service is `services/audit-backbone/`.** The activity log: a keyed writer and a token-gated
reader over its own SQLite file, in this repository with a gate of its own, written by the back end
for every change a person makes and read by it for a person's history, wherever it is handed those two settings, and installed on every box by the release, the back end being handed the home box's; whether it runs on ridge is in [`products.md`](products.md) ([the activity log](activity-log.md)). The back end finds it by two settings, `AUDIT_URL` and `AUDIT_KEY`, both or neither.

**Running it on this Mac is `scripts/`, and reaching a machine is `ops/`.** A step belongs to
`scripts/` when it must run the product's own code, so every product rule holds on the way through;
a step that is only `aws`, `ssh`, `gh` or `curl` is a shell script in `ops/`, where every AWS call
in the repository is made. Stacks ship as hand-written CloudFormation through change sets, because
the template is what the human reads and diffs — which is why CDK, with a package manager and a
synth step in ops, was rejected on day one
([the day-one plan's decision 8](plans/2026-10-27-architecture.md#decisions--the-machines)).

**What partners read without the code is `site/`.** The docs site: the repository's own Markdown shown in place for readers who do not code, built by Docusaurus from the pages on one map and opened by a password box the page itself draws, a courtesy against a curious outsider and not a lock ([the runbook](../ops/README.md#the-sites-password)).

**What a person judges it by is `visual/` and `walk/`.** `visual/` draws every screen of every walk
from the app itself, with no browser, into one page a non-coder answers yes or no; `walk/`
photographs the same screens in a real browser, on GitHub's runners, and counts every moved pixel raw against committed
Linux bases; between two passes a picture within 1,000 pixels reads the same. Two parts, because one needs a browser and the other does not.

Seven of the ten are one pnpm workspace ([`pnpm-workspace.yaml`](../pnpm-workspace.yaml));
`services/c-storage/`, `services/audit-backbone/` and `ops/` stand outside it, each gated on its own terms. **No part
has a directory named for a layer**, because a directory earns its name only where "everything in
here is a ___" finishes in a word the product itself uses
([the shape of a package](conventions/code.md#the-shape-of-a-package)).

## Where a tenant's records live

**An environment is one stack holding a home box and any boxes added to it, and every tenant lives on one of them.**
`ops/env.yml` makes everything an environment has in one stack: the home box with its records disk, copy
bucket and role, the back end's function with its role, groups and two log groups, the HTTP API, the bucket of
screens and the distribution in front of them, the role its deploys take, an optional night stop, the watch (alarms
to one channel) and a loop of the added boxes. The back end is given the home box's address and keys
(`bff/src/env.ts`'s `storageShape`). When the environment has more boxes, it is given the others in `STORAGE_BOXES`.
How many boxes ridge runs is in [`products.md`](products.md). An environment may sleep its boxes at night (ridge does,
22:00 to 9:00 +07), and every company's call then meets a stopped box and answers 503
([the BFF's memo](memo/bff.md#a-c-storage-that-cannot-answer-is-a-503-never-a-401); the night stop is
[the runbook's](../ops/README.md#ridge-asleep-at-night)). The network under every environment
and the account's GitHub provider are stacks of their own, for reasons that are not about tenants.

**Built: the tenants pooled on boxes, in the same one stack.** For companies of the size the human
gave, under ten thousand calls and five hundred records a day each, one small box holds several. Its disk
runs out before its requests, writes or memory do. So production is to stay one stack per
environment, holding several boxes. This is the human's own shape, from 2026-11-10 and 2026-11-11.
What is built is the back end's reach to a second box, the operator's choice of box, the local
stack with two boxes, the move of a company between boxes and a box added to an environment by command.
What is not built is
[the detail page's](architecture-detail.md#pooled-on-boxes-in-the-same-one-stack-what-is-built-and-what-is-not)
to say; what has run on ridge is in [`products.md`](products.md).

- **What is pooled.** The back end, the HTTP API and the distribution are shared by every tenant.
  The first box is the home box: it keeps the list of companies, the operator's records and the sign-ups waiting for the operator's answer, and any
  company with no box named is on it, a company made from an approved sign-up among them. The operator puts each new company on a box from the form,
  which lists each box with its free disk and the companies it holds, and the code holds no rule
  for which and no number of companies a box. A tenant who pays for it is a group of one, on a box
  of its own.
- **How a call finds its box.** The code, then the one record that maps it, read from the home box
  at every call with no memory kept: the record names the company's id and its box, and the back end
  makes that company's client over the box. A record naming a box the back end was not handed
  answers 503, as a store that does not answer does.
- **Moving a company.** The operator moves one from the company's page, its storage card, a press at a time (the clients list names each company's box), and the
  company is closed (its calls answer 503, so its people are told to try again) for two waits of 15
  seconds and the copy between: the line is marked, the company's records are copied to the new box
  and compared at no difference, the line is switched to the new box, and after a wait the old
  box's copy is swept away. A stop before the switch leaves the company whole on its old box. While
  it is marked, the operator's delete and the terminal's acts on the company are refused. The
  activity entries and the photos stay where they are, since each is under the company's id and one
  log and one bucket serve every box (`bff/src/env.ts`'s `auditShape` and `photoStoreShape`). The steps, with the files they rest on, are
  [the detail page's](architecture-detail.md#pooled-on-boxes-in-the-same-one-stack-what-is-built-and-what-is-not).
- **Where the one config lives.** The line names a box and never a key: the keys of the other boxes
  are in the back end's own environment (`STORAGE_BOXES`), set at each deploy. It is not a file,
  because a file in the bucket can be read by anyone and a file in the build is public with the
  repository. The screens read only their own tenant's settings, through the back end, and a box
  reads nothing about tenants at all.
- **The address.** Each tenant at `<tenant-code>.<credo-domain>`, through the distribution that
  already serves the screens, under one wildcard certificate, and the operator at one name of its
  own (`operator.<credo-domain>`): built in the code and the template (what runs on ridge is in [`products.md`](products.md)). The domain
  is a setting of the stack, never written into the code.
- **What it costs.** The one back end holds every box's key, and on a shared box the back end's own
  check is the only wall between that box's tenants: one box down stops all of them, and a restore
  rolls all of them back. A tenant whose contract needs its keys or its code kept apart takes a stack
  of its own from the same template, and the rest stay pooled.

No cache service, no server of its own for the addresses, and no config file are part of it. Which
file holds each of today's facts, and what each intended part rests on, is
[the detail page's](architecture-detail.md#how-a-call-finds-its-tenants-box).

## What is never there

The most useful thing to know about a system is often what it never does. Each row below is an
absence this codebase holds today — **and the second column says, honestly, whether anything stops a
breach.** Most are held by a reader of the diff, which is worth knowing before relying on one.

| What is never there | What stops a breach |
| --- | --- |
| **No call reaches the back end but through the front door.** The API's own address answers a 403 to a call without the door's key | **a test.** The hook in `bff/src/server.ts`'s `buildBff` runs on every route and on the not-found handler, after only the call's budget's, and the case "refuses a call without the key, or with a wrong one" in `bff/src/server.test.ts` fails if a call without it is answered |
| **The back end's one `fetch` is `bff/src/deadline.ts`'s, the call's budget.** It reaches storage only through the one client built for it. Searched for the word `fetch` in the non-test files of `bff/src`: `bff/src/deadline.ts` declares it and `bff/src/server.ts` only passes its `fetch` on | nothing. A reviewer reading the diff |
| **No screen decides what a person may do.** The menu asks the permission question only to decide what to draw | nothing. The server asks the question again on every call, so a breach is a wrong screen, never a wrong act |
| **No clock, no randomness and no runtime beyond the web's in `shared/`.** A day arrives as text and `fetch` as a parameter. Searched for `node:` in `shared/src`: test files name it, no other file; searched its non-test files for `Date.now`, `new Date()` and `Math.random`: none | nothing. A reviewer reading the diff |
| **No second file builds a record key.** The layout has one home | the company's client (`bff/src/records/records.ts`'s `tenantStorage`), which refuses any key outside the company's prefix before it is sent; no lint rule forces a key through `recordKeys`, and `buildApp` still holds the whole client for the code's index, the deletions' marks, the operator's records and `/health` |
| **No concept of a tenant in c-storage.** Its one isolation unit is the *service*, and the BFF is a single service holding every client | nothing structural, and it is the design rather than a slip. Isolation itself is tested at the route level; the list below says where. The cross-company file covers some of the orders and deliveries routes; the rest are listed in open item 227 |
| **No customer, product, person, order or settings record carries who changed it, or what it held before** | nothing on the record. The history is in the activity log's own entries, written by the back end for every change wherever it is handed the log's address; whether they are written on ridge is in [`products.md`](products.md) ([the activity log](activity-log.md)) |
| **No untested statement, branch, function or line** in every TypeScript package that has tests (six; `walk/` runs none), nor outside the entry point of either Go service. `walk/` is typechecked and linted and runs no test of its own | **the gate.** Each of them declares all four thresholds at 100 %, a step of `pnpm check`; each Go service's own `make check` holds its own |
| **No citation in a living document naming a file that is not there** | **the gate.** The citation check greps the named file for the named symbol |
| **No dependency that quietly needs cgo** | **the gate.** Both Go gates cross-compile for the box's `arm64`, so it fails here rather than at ship time |
| **No change set that removes or replaces a resource** | **a script.** `ops/stack.sh` refuses one by default; the human must name the logical id, because a replacement leaves the old box, kept, with the only records and brings up a new one with an empty database, which the next deploy points the app at |
| **No route out of the VPC to the internet** | **the template.** `ops/network.yml` declares no NAT gateway and no internet gateway at all; its one route table holds the local route and S3's gateway door, nothing to the internet. Searched `ops/network.yml` for a NAT gateway and an internet gateway: no resource of either kind |

**Where isolation between companies is tested.**

- The sign-in and settings routes: `bff/src/tenants.route.test.ts`.
- The two operator routes that reach one client only: `bff/src/routes/clients-delete.route.test.ts` and `bff/src/routes/operator-root-password.route.test.ts`.
- With two companies in one service: the customer and product lists, orders, deliveries and their photo, people (read, save, archive, password set), the drivers list and closed days, in `bff/src/routes/cross-tenant.route.test.ts`.
- `bff/src/routes/lists.route.test.ts` proves only that each company sees its own list, across services.

## Where the rest is

**The detail a session reads while changing something** is [`architecture-detail.md`](architecture-detail.md).
It says where to look for the thing that does X, what the data is, who may do what, how it reaches a
machine and how it is checked. It is opened by whoever is about to change the code, rather than by
whoever is reading what it does.

**Where the code sits, folder by folder, and one call's road through it:** [the BFF's code](memo/bff-code.md) and [the UI's code](memo/ui-code.md). **Where a new thing goes** and which file to open for a part: [`conventions/code.md`](conventions/code.md#where-a-new-thing-goes).

It is the pair of [`products.md`](products.md): **products says what each part does for whom, this
page says how it is put together.**
