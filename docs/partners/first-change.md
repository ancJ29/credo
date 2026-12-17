# A first change, step by step

This page is for a new developer who has done the [first-time setup](../first-time-setup.md) and the [quick start](../quick-start.md) and has read [how credo is built](../architecture.md). After it you can make one small change through every layer, see that it worked, and hand it in.

The change is an example, never written into the code: **a customer gets an email address**, a box on the customer's page that every company has. The page says little of its own. Each step names what to open, what to do, how you see it worked, and the page that holds the rule.

Work in your own [worktree](words.md#worktree), and see your change with `pnpm local up --watch` from its top folder ([the quick start](../quick-start.md#to-see-a-change-of-your-own) says how).

## 1. Decide where the value lives

Open `customerSchema` in `shared/src/lists.ts`. A customer has an id, a code, a name and `extra`. The code and the name are typed fields. Everything else a customer holds today (a phone, an address, a note) sits in `extra`, a bag the server stores and returns as it came.

An email is a value every company's customer may have, and the server does not reason about it. So it goes in `extra`, under the key `email`, and `customerSchema` does not change. A value the server must trust would be a typed field, in a change of its own. [The `extra` memo](../memo/extra.md) holds that rule, and [the shared package's page](../../shared/CLAUDE.md) says what else earns a place in `shared`.

You see it worked: nothing yet. This step is a decision, and it saves two later steps.

## 2. Read what the back end does with it

Open `registerListRoutes` in `bff/src/routes/lists.ts`, and the customers' `apply` in it. A save takes `name` and `extra` from the request and writes them over the stored customer. The request is checked against `saveCustomerRequestSchema` in `shared/src/lists.ts`, which checks `extra` only for its size and depth (`extraInputSchema` in `shared/src/extra.ts`).

Nothing changes in the [BFF](words.md#bff). The email is stored and returned with the rest of `extra`. That is the lesson of the step: a value kept in `extra` costs the back end no code. [The BFF's code](../memo/bff-code.md) holds the steps for a change that does need a route.

You see it worked: `bff/src/routes/lists.route.test.ts`'s "stores every value sent over the one read, keeps its id, its code and its place, and answers it with its new version" already saves an `extra` with a key the form does not know and gets it back whole. You add no test here.

## 3. Draw the box on the screen

Open `CustomerForm` in `ui/src/parts/CustomerForm.tsx`. The phone, the address and the note each have their places: a value read from `customer.extra` into `first`, a state, a place in `ui/src/parts/CustomerForm.tsx`'s `changed` and in what its `onUndo` puts back, and a key in the `mergeExtra` call of `submit`. A box for the email takes the same places, and a section card (or a box in the contacts card) to hold it.

The form starts from the stored `extra`, so a key it does not show survives a save, and an emptied box removes its own key.

You see it worked: run `pnpm local up --watch`, open a customer, type an email, save, and reload. [The screens' code](../memo/ui-code.md#where-a-save-goes-in-order) holds the order of a save, and [rule C16](../conventions/code.md#before-a-new-screen) the list of places a screen touches.

## 4. Put its words in both dictionaries

Open `ui/src/i18n/en.ts` and `ui/src/i18n/vi.ts`. Add the box's label under `lists.columns`, beside `phone` and `address`, in English first and then in Vietnamese. The same key goes in both files.

You see it worked: `ui/src/i18n/i18n.test.ts` goes red when a Vietnamese word is left the same as the English (write the Vietnamese label in Vietnamese, as `emailNew` in `ui/src/i18n/vi.ts` does), and `ui/src/i18n/terms.test.ts` on a word the project spells another way. Run both when a dictionary moves; when an app word moves, `scripts/src/words.test.ts` runs too.

## 5. Give the fake and the demo data a value

The fake is the app's stand-in for the back end, used so a screen can be built before the server answers. Its `saveCustomer` in `createFakeApi` (`ui/src/fake.ts`) copies `extra` whole, so it needs no change.

The demo company's customers are `DEMO_CUSTOMERS` in `shared/src/demo.ts`. Give one or two of them an `email` in their `extra`. The fake, the seed of your local copy (its demo company, and each company `pnpm local seed` makes) and the [walks](words.md#walk) read that list, so a customer without a value shows an empty box there. A partner's [demo copy](words.md#demo-copy) is made elsewhere, by `customersOf` in `scripts/src/demo/lists.ts`, and shows the box empty until its rows get an email too ([the shared package's page](../../shared/CLAUDE.md#non-obvious-facts)).

You see it worked: the customer you changed shows the email in the fake, and in a company you seed after the change (`pnpm local seed <a new code>`); a company seeded before keeps the rows it was seeded with. `shared/src/lists.test.ts` reads `DEMO_CUSTOMERS` through the schema, so a value the schema refuses turns it red; run it when the demo data moves.

## 6. Write the tests, and see each fail first

A test counts only if you have seen it fail when its behaviour breaks ([QA](../conventions/qa.md#the-rules), rule 2). Write it, run it before the change that makes it pass and read the red, then make the change and read the green.

- **On the screen:** a test that opens a customer's page, types an email, saves, and expects the saved record to hold it. Copy `typedCustomer` in `ui/src/pages/client/RecordKept.test.tsx`, which opens the whole app on a customer and types into a box. It types and reads the Vietnamese the app shows, never English.
- **In `shared`:** none, since nothing there changed except the demo data, which `lists.test.ts` already reads.
- **In the BFF:** none, for the same reason as step 2.

You see it worked: run the file alone with the coverage command of step 8.3, from `ui/`. The package holds every line at 100 %, so read that your new lines are covered.

## 7. Check the look

A new box moves the customer's page, so the pictures that show it move too. A screen is shown by the gallery (`ui/src/design-system/Pages.tsx` draws `CustomerForm` on a sample customer, in the record page's states), by the [walks page](words.md#walks-page) in `visual` (whose pins, `visual/src/resolved.pinned.txt`, move with a new box) and by the walk, the project's end-to-end run that photographs each screen. `walk/specs/lists.spec.ts` is the customers' walk. A picture is one of the [bases](words.md#bases) the walk compares against.

You do not run the walk. It is the project's to run, and a person reads its pictures. Tell us in your hand-in which screens' look you expect to move.

## 8. Run the checks, then hand it in

Run this light check before you hand a change in. It is what the project asks of every change today.

1. **Types.** `pnpm typecheck` in each package you changed and in each package that reads it: `shared` is read by `ui`, `bff`, `visual`, `scripts` and `walk`; `ui` is read by `visual`, `scripts` and `walk`; `bff` by `scripts`.
2. **Style.** `pnpm exec eslint` and `pnpm exec prettier --check` on the files you changed, named one by one.
3. **Tests.** `pnpm exec vitest run <your test files>` in each package, with `--coverage --coverage.include=<the files you changed>` where the package holds 100 %. Read that none of your new lines is uncovered: the run may still end red on the package's bar for lines your test does not reach, which the batch holds, so read only your own.
4. **Unused code.** `pnpm exec knip` once, from the top folder.
5. **The tests that read files by path,** when what they read moved: `scripts/src/words.test.ts` when an app word moved, `ui/src/i18n/i18n.test.ts` and `ui/src/i18n/terms.test.ts` when a dictionary moved, `visual/src/walks.test.ts` when a walk's spec moved, `scripts/src/gate-beside-demo.test.ts` when you add or change a test file or a test helper (step 6 does), `ui/src/tunnel.test.ts` when `ui/src/api.ts` or a file naming `ROUTES` moved, and `scripts/src/citations.test.ts` when a JSON config moved.

Do not run the [gate](words.md#gate) (`pnpm check`) or a whole package's tests to hand a change in. The whole of it is the project's, in a batch.

**In short, what the project's way of working changes:** a piece merges into `pre-merge` once its coder's light check is green; `pre-merge` is checked in batches, the pins and then the whole gate; the long check and the walk run before `main` moves, and `main` moves only to a green batch's commit, at the human's ask; a piece has one plan page and no recap. The page that holds this way is the machine's, kept in a local repository and not on GitHub.

**The rest is the project's.** The merge into [pre-merge](words.md#pre-merge), the batch's whole gate, and the move of [main](words.md#main) are done by us, as [QA's note on the way of working in force](../conventions/qa.md) says. To hand a change in, you need access: ask us. The answer goes on [the questions page](questions.md).

If a step here does not match what you find in the code, tell us. The code is the truth and this page is read against it.
