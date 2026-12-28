# site
Stack: Docusaurus 3 with its mermaid theme · Gate: `pnpm check` from the root, which runs this package's typecheck and, as its test, its unit tests (`map.ts` at 100 %, the password box's config and its build, the commands' boxes) and then the site's build (a render failure, a broken link or a broken anchor, a map line with no page, a page the site would publish that is not on the map, and a pair of pages that do not name each other are its red) · Ship: `.github/workflows/docs.yml` builds it on every push that changes a page it shows and, on `main`, publishes it to its own Cloudflare Pages project

The docs site: the pages on the docs map (`docs/partners/map.md`), shown where each already sits, for
partners and other readers who do not code. The map is the site's first page and the one list it
publishes: a page not on the map is not published. Open to anyone with the link and its password, kept out of search engines (`noIndex`); the password box is `visual/site/gate.ts`, started by `gate-client.ts`, and the build stops when the password hash file beside `ops/site-password.sh` is missing or is not one hash ([the site's password](../ops/README.md#the-sites-password)).

## What belongs here, and what does not

- **The site's frame belongs here:** `docusaurus.config.ts` (one docs plugin rooted at the
  repository, its pages the map's, and a check that what loaded is exactly the map), `map.ts` (reads
  the map's text into the pages, the sidebar and the refusals), `sidebars.ts` (the sidebar drawn
  from the map), `fill.ts` (started by `fill-client.ts`: on a page whose table's first heading is
  "Your value", a box a line fills the words of its commands, and the copy button copies what is shown), `links.ts` (a link to a file the site leaves out opens on GitHub at the built
  commit) and the unit tests: `map.test.ts` for `map.ts`, `config.test.ts` (the client modules and the head tags in the config, against `ops/site-password.sha256`), `gate-build.test.ts` (the password box's `visual/site/gate.ts` and `fill.ts` put through Docusaurus's Babel preset and run) and `fill.test.ts` (the boxes on the guide's own table).
- **One reader a page.** A page that fails for partners is not rewritten in place: it stays whole as
  the machine's page, leaves the map, and a partner page written from it takes its place on the map.
  The two name each other in their front matter: `source` on the partner page (the machine's page's
  path) and `partner_page` on the machine's page (the partner page's path). `checkPairs` in `map.ts`
  stops the build on a published page whose `source` is no file or does not name it back, and on a
  `partner_page`, in any doc under `docs/` and so off the map too, that is not on the map or whose
  `source` does not name the page back; a fact lives
  once, so the steps a partner follows live on the partner page.
  A partner page's human version is its opener ("This page is for … After it you …"), as [documentation](../docs/conventions/documentation.md#two-readers) says; no `## At a glance` heading is added.
- **No page belongs here.** Every page lives once, where it already sits (`docs/`, `ops/README.md`);
  a new page is published once its line is on the map, and a new page for partners goes in
  `docs/partners/`. A map line is one line a page, not wrapped: two spaces, a dash and a space, the page's name linked,
  then its words after a colon, as `readMap` in `map.ts` reads it; a promised page ends in
  `**not yet written**`.

## The directories of `site`

None: flat is the answer. The site's files are its config, the map's reader, its sidebar, its link plugin, the two client modules and the tests of these, beside what they test.

## The file to copy

- **A map line:** any line of `docs/partners/map.md`, read by `readMap` in `site/map.ts`.
- **A partner page and its pair:** `docs/partners/what-credo-has.md` (`source: docs/products.md`) and `docs/products.md` (its `partner_page` naming it back); `checkPairs` holds both.
- **Its test:** `site/map.test.ts`.

## Non-obvious facts

- **The build is the site's test.** `docusaurus build` runs after the unit tests (`site/package.json`'s `test`), so a broken link or anchor, a map line with no page, a page the site would publish that is not on the map and an unpaired `source` or `partner_page` (`checkPairs`, `checkLoaded` in `site/map.ts`) are red in the gate.
- **The password box is `visual/site/gate.ts`'s, shared with the walks page:** a change there can turn `site`'s gate red and moves the walks page's box too (`site/gate-client.ts` starts it).
- **`docs.yml` typechecks, tests and builds on every push that changes a page the map shows or the site** and publishes only from `main` ([the workflow](../.github/workflows/docs.yml)).

- **The boxes write into React's page, so they watch it:** Docusaurus draws every code block afresh once the page has loaded (its `CodeBlock` is keyed on being in a browser), and copies a block from its own memory, not from the page. `fill.ts` fills again on each change and takes the copy press; `fill.test.ts` reads the theme's copy button, so a renamed one is red.

## Where the rest is

- The big picture: [`architecture.md`](../docs/architecture.md#at-a-glance).
- The cross-package rules: [`code.md`](../docs/conventions/code.md).
- The map's own rules: [the docs map](../docs/partners/map.md).
