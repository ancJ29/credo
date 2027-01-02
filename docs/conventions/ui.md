# UI: how a credo screen is built

**Read this before adding or changing any screen in `ui/`.** It is the one page a new screen is built from: what a person sees at
each width, which part draws each thing, in what order to build, and when the screen is ready. Built from it, a screen looks and
behaves like the rest of credo the first time, designed at 390 first and then laid out at 768 and 1280, and has no code for a kind of business or a client.

**It is also the one page a screen is judged by** (2026-12-26). A reader of pictures, a week's review and a fix cite a section of
this page, never a rule kept somewhere else; a decision of the human's on a screen is written here the same day, in the section a
reader of that subject meets. Start with section 1 and its six questions (1.1), then the section of the kind of screen in hand.

Where the page and a screen differ, the page is right unless the page is older than the human's word that moved the screen (a
decision's date is named where it matters). The places where the code still departs from this page are a list for the next
campaign's plan, never part of this page: they went stale as fixes landed, the first time round.

- **Numbers are not here.** Sizes, gaps, corners and colours are read from [`ui/src/design-system/tokens.ts`](../../ui/src/design-system/tokens.ts)
  and from `GUIDELINE` in [`ui/src/design-system/guideline.ts`](../../ui/src/design-system/guideline.ts), which the gallery
  shows and `guideline.test.ts` holds. This page says what each one means and which screen uses it.
- **The Vietnamese is quoted as the screen draws it** (`vi.ts`); the English prose is the page's own.
- **The pictures are the walk's bases** (`vi`, at 1280, 768 and 390), named by the links below, kept true by the pins. Nothing
  here is a picture of another app. Git holds no picture, so a link opens nothing on GitHub: a picture is the file named by its
  sum in the credo root's `pictures/` folder, the sum on the line of [`walk/pictures.sha256`](../../walk/pictures.sha256) that
  ends in the link's path.

## 1. At a glance

Credo is one app that many small companies in Vietnam use all day, on a phone in the warehouse and on a computer in the office. It
should feel calm, look the same in every feature, and never make a person guess. Ten rules; every other rule is one of them
made exact.

1. **Phone first, content first.** The people credo serves work mainly on a phone (the human, 2026-12-22: "the user mainly use
   mobile"): every page is designed at 390 first, and 768 and 1280 are laid out from it (a page made only for a computer, the import, is the one exception). The person came for a record, not for
   our frame. On a phone the first record starts within a thumb's reach
   of the app bar (about 210 px under it, decided 2026-12-12). The company's bar stands on the menu's own pages and "Khác" alone: every
   form and record has the whole screen (2026-12-31). A record's own page has no bottom bar either (its way back stays on top and its next act at the foot, section 4.4).
2. **One look, three layouts.** A phone, a tablet and a computer share the words, the colours and the parts. Each is laid out for
   what people do there; none is a shrunk copy of another. **A content decision made on the phone holds at every width unless the
   human says it is the phone's alone** (2026-12-20). What the phone drops as unneeded is dropped at every width; a wider
   screen may show more of what the record holds at once (table columns, the import).
3. **Read first, edit second.** A record opens to be read; boxes appear only after "Sửa".
4. **Say it once, and only when it matters.** No status that is normal, no count the rows already show, no hint for an obvious
   press. **No hint unless it is a must** (the human, 2026-12-20: "no hint plz, it's distractive / UX should be easy to
   understand, only add hint when it's really a MUST"): no intro under a window's title, no line saying what is enough, optional or
   for later, no line restating a label; a box's rule is said by its error when it is broken. A hint stays only where a person
   cannot succeed without reading it first (a password's rules as they type, a password shown once, what an act destroys).
   **Only what is necessary shows first** (section 3.1): something is in the first view only if the person acts on it there or
   needs it to choose that act; everything else is in a fold, a tab or a sheet, or is not drawn (a normal state, a repeat of the
   head, a notice that no step is left, a field with no value on a record's page while it is read). The empty states, "Chưa có
   thông tin" on a section with nothing, and a list row's placeholder ("Chưa có phòng ban") stay.
5. **One main act a page.** One filled button, or one brand-coloured icon on a phone. Red is the last press of something that
   takes away. A company's step wears the colour the company picked for it, on its badge and on the button that reaches it, and
   the press that opens a take-away may wear such a colour too; with none picked it looks as before. A take-away's question, its
   last press and the danger zone stay red (the human, 2026-12-19: "Should a company also pick a colour for each button → yes").
6. **Calm surfaces.** White page, thin grey lines, one brand colour made into every other by rule. Any other colour means
   something (section 5).
7. **Nothing cut, nothing too small.** Names wrap; a code or a number is never broken across two lines; a press is at least the touch size below the computer's width (`PRESS`, from
   `ui/src/design-system/tokens.ts`).
8. **Never lose a person's work.** What they typed, chose or narrowed survives a turn of the tablet, a way back and a failed save;
   it belongs to the page, never to a part that one width draws. A cancel drops what was typed; a failure keeps it.
9. **A screen picks parts, never a style.** A new look becomes a shared part, with its gallery entry, first; then the screen uses
   it (the human, 2026-11-29: even at its first use). This is how the charter's rules in `GUIDELINE` are held.
10. **One screen, then a press.** On a phone, a page that is not a list, read and not edited, fits one screen as it opens, folds
    closed, their heads included; below that there is nothing. With one fold or one tab open it stays within about two screens
    (the longest fold counts; a second fold may be opened, and a tab closes the folds). Anything longer is split into folds of its
    own, tabs, or a step of its own. A list pages (`PAGE_SIZE`, then "Xem thêm") or is cut by its day or range, and a long list
    inside a tab or a fold pages the same and does not count against this rule. **An order's goods count as such a list**: on a phone
    every product's table stands open, the first 20 and then "Xem thêm" (2027-01-01). **The measure:** a screen is the walk's 390
    viewport, 800 high, at the text size "Thường" ("Rất lớn" runs about a third longer); a bar or foot fixed at the screen's foot does not
    count. It is read in review. A record being edited and a settings page fold too (sections 4.4 and 4.6) (the human, 2026-12-22: "the user mainly use mobile / see what really necessary / don't use long content, but
    collapsible components, tabs, etc").

### 1.1 Six questions before a screen is called done

On one day (2026-12-26) the human found a dozen faults on screens that had been built, reviewed and pictured. They had six
causes, and this page already forbade most: the rules were not asked of the screen. So each is a question, answered in writing in
the plan of every new screen and every change to one, and asked again of every picture by whoever reads it.

1. **Does it hold a company's own longest data, at 390?** The demo's short words hide the fault. A screen is drawn and judged
   with what a company can put in it: a customer's whole name and an address of four parts, every step of its own line under the
   names it gave them, a reason at its longest (`MAX_REASON` in `shared/src/config.ts`), a long note, the most photos, the
   widest amount, the text size "Rất lớn". A row that must stay one line is counted first: a page's inside at 390 is 358 px.
   _The case:_ credo's three steps fitted one row of tabs on the driver's list; a shop's own four made two ("the tabs became 2
   lines").
2. **Does every sentence say only what the code knows?** A sentence that says who did something, why, or what happens next is
   written from a stored field or a history line, named in the plan. Where the code cannot tell two cases apart, the screen
   shows the status and the stored reason and no sentence; and it never tells a person what to do where the status says it.
   _The case:_ "Văn phòng đã hủy phiếu này. Đừng giao hàng." stood on a note its own driver had just reported as not delivered
   ("is not what happened, right?"); the two sentences written in its place were refused too ("plz just show / - status /
   - reason"). The office's cancelled note is the model (section 4.4).
3. **Does each fact stand once on the page, and each thing look the same on every page?** A fact has one place on a page, the
   head or the first tab, never a short copy in one over a longer one in the other. One thing (a customer with their address and
   phone, a status, a reason, a day) is drawn by one part wherever it shows. _The case:_ an order named its customer in the head
   with the address cut, and again in a fold that held their code and the map, while the delivery note drew the same customer
   whole on one card ("the information of Khách hàng on the order detail is ugly too").
4. **Were the sister screens opened?** A change to a record's page is a change to every screen that shows that record: its
   list's row, its quick view, the other role's page (the office's and the driver's), the record that holds it (a note's order),
   the home's row, the setting that feeds it. The plan names each and says what changes there, or that it is right as it is.
   _The case:_ the delivery note's card was made whole in the morning; the order's, the same customer, the human found that
   afternoon.
5. **What can a person still do after the act?** For every press that ends a step, the plan says what somebody who forgot
   something, or pressed by mistake, does next: nothing they may have forgotten becomes impossible because the status moved.
   _The case:_ a driver who reported "Không giao được" before taking the photo could take none ("the driver may forgot to take
   photo before update status, and after updated, no way for them to re-capture").
6. **Is every list of choices the company's?** A list a person picks from, which a company would word its own way (reasons,
   kinds, carriers), is a company's setting that starts as credo's list (section 7), read through one function by every screen
   that offers it, and it ends with "Lý do khác" and a box. No screen types such a list. _The case:_ the three reasons of a
   delivery that could not be made ("reasons should load from settings, not hard code / plz allow others reason, free text").

A new feature is built from this page, never by copying another screen; where the page is silent, decide and write it here (section 8, step 5).

## 2. Where each thing is decided

| What                                                                                                                   | Where                                                                                                                                                                                                                                 | Held by                                                                                                                            |
| ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| How a screen is built: layout by width, kinds of screen, the order of building, "ready when"                           | this page                                                                                                                                                                                                                             | review; the walk's bases                                                                                                           |
| What a phone shows first and how long a page may be                                                                    | section 3.1, rule 10                                                                                                                                                                                                                  | the walk's 390 bases (a full-page picture's height is the page's length); review                                                   |
| A value (a size, a gap, a colour role, a text style, a width) and each part's contract (what it takes, decides, fixes) | `GUIDELINE` in [`ui/src/design-system/guideline.ts`](../../ui/src/design-system/guideline.ts) and [`ui/src/design-system/tokens.ts`](../../ui/src/design-system/tokens.ts), shown in the gallery (`ui/src/design-system/entries.tsx`) | `ui/src/design-system/guideline.test.ts`, `ui/src/design-system/Gallery.entries.test.tsx`, `ui/src/design-system/literals.test.ts` |
| Every word and its one name                                                                                            | [`ui/src/i18n/vi.ts`](../../ui/src/i18n/vi.ts), [`en.ts`](../../ui/src/i18n/en.ts) and [`terms.ts`](../../ui/src/i18n/terms.ts)                                                                                                       | section 6                                                                                                                          |
| What a company's settings change on a screen                                                                           | section 7 and the rule C32 of [code](code.md#rules-the-human-gave)                                                                                                                                                                    | the test of a demo kind's entry                                                                                                    |
| How a page behaves inside (reads, copies, versions, a save marked old)                                                 | [`docs/memo/ui.md`](../memo/ui.md), and [`docs/memo/ui-code.md`](../memo/ui-code.md) for the road a call takes                                                                                                                        | the memo's citations                                                                                                               |
| The places a screen touches when one is added (routes, nav, words, the fake, the walk)                                 | [code](code.md), rule C16                                                                                                                                                                                                             | its tests                                                                                                                          |

**One home each, and every other place points here.** The rules a screen is built from and judged by are this page; how a part
is used is its gallery entry and its row of `GUIDELINE`; what a sentence must meet is the words' criteria page on the
`orchestrator` branch, which section 6 sums up. The human's words on the UI are logged there, quoted and dated: the log says where
a rule came from and no screen is built from it. A skill, a plan or a brief names a section of this page and repeats none of it.
The legacy app is named below only where credo differs and the human has not decided; **credo's way stands there** (section 9).

## 3. Three widths

`shared/src/widths.ts` is the one home of the widths. A screen is drawn, walked and judged at **390 (a phone), 768 (a tablet)
and 1280 (a computer)**. A phone is below 768; a tablet is 768 up to below 1200; a computer is 1200 and up. CSS writes the
breaks by name (`@media (--phone)`), TypeScript reads `PHONE_QUERY`, `TABLET_QUERY` and `WIDE_QUERY` from `tokens.ts`, and a
press is the touch size below 1200 (`PRESS_QUERY`). `BREAKS` also names `medium` (where a detail page goes to two columns) and `pc`; CSS writes them by purpose (`--from-medium`, `--from-pc`). A screen never writes a break of its own. A device below the smallest width is
told it is not supported; no design is made for it.

|                               | Phone                                                                                              | Tablet                                                                                                  | Computer                                                      |
| ----------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Used for                      | most of the work, for most people (2026-12-22): one record at a time, on the move and at the desk  | the same work with more in view                                                                         | many records: compare, filter, import                         |
| Menu                          | foot bar: "Trang chủ", three places, "Khác"; a record has none; the company's bar on these alone   | side menu, **closed at first** on every load (an icon strip where the company chose it)                 | side menu, open (or an icon strip)                            |
| A list is                     | plain rows, edge to edge, in groups                                                                | one frame holding the rows, a hairline between them (orders: the phone's grouped plain rows)            | a table                                                       |
| A record is                   | one card and a ruled register, sections folded                                                     | cards in one column below the medium break (`BREAKS` in `shared/src/widths.ts`), two from it            | cards in two columns                                          |
| A form opens as               | a full screen                                                                                      | a dialog                                                                                                | a dialog                                                      |
| A confirm opens as            | a sheet from the foot (a full screen where a box must be typed in)                                 | a dialog                                                                                                | a dialog                                                      |
| A press on a record in a list | opens its page                                                                                     | opens its quick view in staff, customers, products and delivery notes; its page in orders (section 4.3) | the quick view                                                |
| Only here                     | pull to refresh, swipe a row, call a number, "Cỡ chữ"                                              |                                                                                                         | import from Excel, column sort and filters, resizing a column |

A page made only for a computer (the import) shows a short note and the way back on the other two, and a page made only for a phone (the driver's delivery; a route marked as a phone's alone in `ui/src/nav.ts`) says on a computer that its address is a phone's, with the way back; a tablet draws it (`ui/src/frame/ViewOnly.tsx`; 2026-12-26). A computer is offered no way to the driver's page: a press that only leads there is not drawn, and a row's words stay, no link (2026-12-28).
**A day is never typed on a phone** (the human, 2026-12-28: "plz help me fix the date selector on mobile, don't display
keyboard, just datetime selector"; "for date-range selector, select 2 times"; "switch between mobile and PC inside the
component so that we consumer can use only one component for both UI"). `DayBox`, `DayPick` and `DaysBox` are the app's only
date parts: a screen uses them and never asks the width for a date (section 4.5).

**A choice is never typed on a phone, and no keyboard opens by itself** (the human, 2026-12-28: "for select box on mobile
can we have a wrapper too"; "on mobile, I think it's more user-friendly to use drawer as selector"; "in case we allow to
type, plz just do it after user decide, don't display the keyboard right away, disturbing"). `PickBox`, `PicksBox` and
`RecordPicker` are the app's boxes of a list: a screen uses them and never asks the width for a choice (section 4.5).
**On a phone the keyboard opens only at a press on a box to type in:** a window that opens, a row chosen, a switch turned or a
record added never focuses one by itself, and the focus stays on, or goes to, the press just used. A window whose only
purpose is typing (adding a customer or a person) still opens on its first box.

A phone held sideways is asked to be turned upright, on every page, by one line over the screen (`TurnUpright` in `ui/src/components/organisms/TurnUpright.tsx`, drawn once by `Providers`; 2026-12-26); the camera alone is used either way.

**The frame** is `ui/src/frame/Shell.tsx`; its places are in `ui/src/nav.ts`. What it holds:

- **Home first.** Every sign-in and `/` land on `/home`, "Trang chủ" first in the bar and in the side menu; a link's sign-in returns
  to its page (2026-12-18).
- **The phone's bar** holds home and three pages, then "Khác" (`BAR_PAGES` in the shell); the rest are "Khác"'s rows, the first
  being "Hồ sơ của tôi" (2026-12-22). The open page wears a 2 px line of the brand over it, its icon and word in the brand's
  text, and no ground (2026-12-31). A list opened from "Khác" (customers, products, a driver's deliveries) has no "‹ Khác" on a
  phone: the bar's lit "Khác" is its way back. A page that is not a list keeps it (2026-12-21).
- **A computer has no "Khác" page** (2026-12-04): what it holds is the side menu and the user menu.
- **The company's bar on a phone** stands where the address is `/`, one of the menu's own pages or "Khác", and nowhere else
  (`headed` in the shell): a form, a record, a settings section and a person's own pages have the whole screen, and a page's
  sticky head then starts at the top (2026-12-31). **It goes up with the page:** it is at the page's top and scrolls away with
  it, so a sticky row then stands at the screen's top (`--credo-bar-top` in the frame's css says how much bar covers it;
  2027-01-02, the human: "I think of hide the header when user scroll"). It does not slide back at a move up. From 768 it is
  fixed and on every page. A settings section and a person's own pages keep the bottom bar.
- **The user menu** (header) holds the person's own pages and, on a phone, "Cỡ chữ". Its press on a phone is one person icon,
  no letter and no arrow, named by the person (2026-12-31); from 768 the letter and the name. A control used rarely never takes the
  phone's header: the language lives on "Khác" there, and the flag shows in the header from the small break up (2026-12-01).
  From 768 the user menu's own pages need no way back.
- **"Cỡ chữ"** (Thường, Lớn, Rất lớn) is a phone's own: it scales text, spacing and icons together; the bottom bar's words stay
  held (`ui/src/textScale.ts`). Nothing at "Rất lớn" is cut or loses its way back.
- **The header and the side menu** wear the company's colour, or the white twin, by the company's settings (section 7).
- **The operator's console** is the same frame in credo's name with an operator tag that is never cut; its company pages follow
  the settings' layout (section 4.6).

![The office menu at 1280](../../walk/specs/piece-2.spec.ts-snapshots/office-1-menu-vi-1280-full-linux.png)

### 3.1 The phone first: first view, folds, tabs, sheets

The phone decides what a page holds (rule 2); this is how it is chosen. The decisions it rests on are said where each belongs:
the folds and the foot in 4.4, the steps of a long add in 4.5, the sheets in 4.9.

**How "necessary" is decided** is rule 4's test. The first view of a record is named by role, the same for every kind:

- the picture (a person only), the name and the code;
- the state, only where it is the exception;
- the one or two facts that identify the record (a call beside a phone number; an address with its map; an amount to collect);
- the one next press: the step, filled (a record with no steps, a person, a customer or a product, has "Sửa" as its main act). On a phone it is at the foot of the screen, fixed (2027-01-01, the human's "yes" to moving an order's next button there; replaces 2026-12-19's place on top);
- at most four quick acts (the columns of `QuickActs`); the rest in "⋯".

A company's own fields are not in the first view by default: they sit in their own folded section, and a company's setting may
put one in the row ("Hiện trong danh sách"). A company's settings decide which folds exist (stock off: no stock fold; a person
whose right hides prices sees no money lines, section 7).

**A tab or a fold.** A tab is a kind of content people look for separately (history, sign-in, rights, goods, delivery, payment);
a fold is a section of one kind of content (more fields, notes, photos). A fold's grey line gives the one or two values that tell
the section apart, in the section's order; one that runs past a line ends in "…", and the open fold says it whole (a long note).
A section of personal details or of a company's own fields names the filled ones, never their values, on two lines at most.
A sheet's own length is one screen, and it scrolls inside. **An order's page on a phone is the exception to the history being a tab**:
it is one page, and its history is an act of "⋯" (section 4.4, 2027-01-01).

- **A fold gives more than the page already says.** A section that would hold only what the head shows, or less than its own
  grey line, is no fold: its value stands as a plain field with its label, or is left out (2026-12-26: an order's fold "Khách
  hàng" held the code and the map of the customer its head had named, and its fold "Ngày" the days its own line said; both are
  gone, the days standing side by side).
- **Tabs stand in one row at 390, never two** (the human, 2026-12-23, of three tabs on two lines, and 2026-12-26: "the tabs
  became 2 lines"; the wrapping kept on 2026-12-19 is replaced). Tabs credo names keep short names, so that four fit with room
  at "Rất lớn" ("Ảnh", not "Bằng chứng giao hàng"). Tabs a company names (its own steps, on the driver's list) are a tally: one
  row of equal columns, each count large over its name, a long name breaking inside its own column (`PageTabs` with `tally`,
  `ui/src/components/organisms/PageTabs.tsx`), since no row of words holds names nobody at credo chose (question 1 of 1.1). In every row of words, with a count or without, the room at a tab's sides
  on a phone shrinks as the text grows alone, from 8 px a side at the normal size to 3 at the largest.

| Kind of screen                                      | First view, no scroll                                                                                                                                                       | Behind a fold                                                                                                                                        | Tabs                                                                                                                                      | Sheets                                                                 | Parts                                                                                                                                       |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| List                                                | the title with "+", the search and "Lọc", the first record within a thumb's reach, each row's name whole                                                                    | nothing                                                                                                                                              | the status chips, only while nothing else narrows                                                                                         | the filters, a row's "⋯"                                               | `ListTitleRow`, `SearchRow`, `FilterDrawer`, `GroupedList`, `ListRow`, `ActionMenu`, `Pager`                                                |
| Record page                                         | the card (above), the step press, the quick acts                                                                                                                            | every section, closed, its grey line saying what it holds; the danger zone last                                                                      | only where the record has more than one kind of content: facts first, at most four, short names, "Lịch sử" last, never repeating the head | "⋯" for the rest; an act that asks for something is a window; confirms | `PageShell`, `RecordSections` with `SectionCard`, `PageTabs`, `QuickActs`, `RecordActs`, `DangerZone`, `RecordTop`, `PageFoot`, `ActionMenu`, `Dialog` |
| Add                                                 | the few asked boxes and the foot, on one screen                                                                                                                             | "Thông tin thêm"; a longer add is steps (a shared part to make first: only the order's form has them today)                                         | none                                                                                                                                      | none                                                                   | `AddRecordDialog`, `Fold`                                                                                                                   |
| Edit                                                | the record's sections closed, the save bar with its count                                                                                                                   | every section; a refused one opens and stays open (section 4.4)                                                                                      | as the record's                                                                                                                           | none                                                                   | `useRecordEdit`, `SaveBar`                                                                                                                  |
| Settings landing                                    | menu rows as built                                                                                                                                                          | none                                                                                                                                                 | none                                                                                                                                      | none                                                                   | `MenuRow`, `MenuGroup`                                                                                                                      |
| A setting's page                                    | the title and the first box near it                                                                                                                                         | every section, closed, its grey line saying what it holds; a page of one section draws it open; a row's own form is a full-screen step (section 4.6) | two kinds of one thing, where the page has them                                                                                           | "Xem trước"                                                            | `SettingsSection`, `OpenableRow`, `PageTabs`, `Dialog`                                                                                      |
| Home                                                | the one main act ("Tạo đơn hàng", where the person may create orders) and only the rows where something waits; a row opens its list, a day's delivery notes or one delivery | none                                                                                                                                                 | none                                                                                                                                      | none                                                                   | `HomeBlock`                                                                                                                                 |
| Own page ("Hồ sơ của tôi"), "Khác", the first setup | as built; the own page takes the person page's form (folds), "Khác" is its rows                                                                                             | the own page's sections                                                                                                                              | none                                                                                                                                      | none                                                                   | `PageShell`, `SectionCard`, `MenuRow`                                                                                                       |
| The driver's day and its close                      | the day's cards by state; the close as one screen                                                                                                                           | as built                                                                                                                                             | by state                                                                                                                                  | the filter                                                             | section 4.10                                                                                                                                |
| The driver                                          | the next delivery whole: customer, call, map, amount, its press fixed at the foot                                                                                           | "Không giao được"                                                                                                                                    | by state                                                                                                                                  | the filter as radios                                                   | section 4.10; the model of this section, kept as it is                                                                                      |

- **Folds are closed when the page opens, every one,** each with its grey line (the human, 2026-12-05). A page with one section
  draws it open, with no fold. After a save, the sections it changed stay open.
- **What the phone leaves out holds at every width** (rule 2). How it folds is the phone's layout alone: from 768 a record's section is its card, drawn open (the add window's "Thông tin thêm" folds at every width).

Tabs that do not fit at 768 with the side menu open wrap to a second row.

## 4. Kinds of screen

Each kind is built from the top, at every width, from the parts named. A part is found in the gallery and its file; the contract
(what it fixes, what it takes) is its row in `GUIDELINE`. Parts live at three levels: atoms and molecules and organisms in
`ui/src/components/`, and the pieces that know a record or a server call in `ui/src/parts/`; a part never imports a page.

Every screen starts from `PageShell` (`ui/src/parts/PageShell.tsx`): it draws `PageHeader` (the one heading), wraps what follows in
the loading and failed states, and on a phone's record page draws the top row and, last, the page's foot. A screen writes no title of its own.

### 4.1 A list

[Customers at 1280](../../walk/specs/lists.spec.ts-snapshots/lists-1-customers-vi-1280-lists-full-linux.png),
[768](../../walk/specs/lists.spec.ts-snapshots/lists-1-customers-vi-768-lists-full-linux.png),
[390](../../walk/specs/lists.spec.ts-snapshots/lists-1-customers-vi-390-lists-full-linux.png);
[staff at 1280](../../walk/specs/piece-2.spec.ts-snapshots/staff-14-search-vi-1280-full-linux.png),
[768](../../walk/specs/piece-2.spec.ts-snapshots/staff-14-search-vi-768-full-linux.png),
[390](../../walk/specs/piece-2.spec.ts-snapshots/staff-14-search-vi-390-full-linux.png);
[orders at 1280](../../walk/specs/orders.spec.ts-snapshots/orders-1-list-vi-1280-orders-full-linux.png),
[768](../../walk/specs/orders.spec.ts-snapshots/orders-1-list-vi-768-orders-full-linux.png),
[390](../../walk/specs/orders.spec.ts-snapshots/orders-1-list-vi-390-orders-full-linux.png).

From the top, at every width:

1. **The title row** (`ui/src/components/organisms/ListTitleRow.tsx`, inside `PageShell`'s `head` on a phone). The title, then the
   add (`AddAct`): on a list a filled press with a short word ("Tạo đơn" on the orders, "Thêm" elsewhere; 2026-12-31), its
   spoken name the whole one; an add with no short word keeps the brand-coloured "+". The row stays at the screen's top while
   the list scrolls (a phone's bar has gone up with the page), 8 px of its own white over the press, and the search row stays
   under it. A wider screen has the add button with its
   words ("Thêm khách hàng"), a computer adds "Nhập từ Excel" where the list imports. A refresh icon is the age (the lone icon is kept, 2026-12-17): **the words of
   the age show only once the copy is a minute old at every width** (2026-12-17); a phone refreshes by a pull from the top
   (`PullMark`) and has no refresh icon; the pull is off while a record is edited, and a drag that starts inside a window never pulls. A bar-tab list's title is the list's title style; a record's name is one level down.
2. **The search and the filters** (4.2).
3. **The records.** A phone: plain white rows to the screen's edges (`GroupedList` of `ListRow`), a hairline between rows, a group
   under a small grey capital heading ("KHO · 2"); a list is never bordered cards (two exceptions: the driver's list by day, section 4.10, and the office's delivery notes of one
   day, a card for each driver with the name, the count and the day's close inside it). A tablet: one frame holding the rows, a hairline between them, except
   orders, which draw the phone's grouped plain rows at 768 too (2026-12-20), as a range of days of the office's delivery notes
   does below a computer's width (2026-12-27). A computer: a
   table (`DataTable` inside `RecordList`, the same parts at every width: `ui/src/components/organisms/RecordList.tsx`).
4. **The foot.** A list that is paged has a pager above a phone (the range, "1–20 / 33"; the range shows even for one page while a
   search or a filter narrows) and "Xem thêm" on a phone. **Orders** are read by day: day bands in sentence case, the page cut by `pageOfRows` (`ui/src/paging.ts`) with a pager, and a last
   offer "Xem 7 ngày trước đó" that reads earlier days. **Delivery notes** have no earlier-days button: a day or a range is chosen
   in the calendar. Staff is one ungrouped list.

**A row** (`ui/src/components/atoms/ListRow.tsx`) is one press that opens the record. It holds, in this order: the picture (a
person's alone: `PersonAvatar`, one letter on the department's colour; the other records start with their name), the name, one
grey line, an optional `Tag`, and "⋯" only where its menu holds two acts or more (one act is its own button).

- **The name** is dark on a phone and never a link; from 768 a table's name may be the record's link in the brand's text colour, and a tablet's framed rows count as a table here.
  A row stays one whole press.
- **The grey line** says only what the screen and its group do not already say, at every width. A phone row's code is the first
  part of the line, never beside the name; the line breaks between parts, never inside one; its tags go under it (2026-12-19).
  Only an exception is marked ("Đã khóa"); a normal state ("Hoạt động") is not. A person's department and position are never
  badges: they are `UnitWords`, the department's name in its colour then " · " and the position in grey, wrapping, at every width
  (2026-12-11).
- **A missing value** is a placeholder (`Placeholder`, italic, muted), never a gap.
- **A tablet's row** keeps the first quick act, the others joining the top of its menu; a computer's table draws every quick act as an
  icon.
- **An order's row on a phone and a tablet** (`ui/src/parts/OrderPhoneList.tsx`) has the customer's name, whole, with the
  status badge on its first line; the marks on their own line under them, only where there is one; then the code and the
  driver, the total and the payment words at that line's end and wrapping under it. The payment words are shown only where
  they ask for an act: delivered and not fully paid (decided 2026-12-23). Where the company turned on `rowGoods`, the row
  also says the pieces a unit after the code, the first two products and how many more ("Không nhập sản phẩm" for none), the
  delivery day until the order is finished, and why the last delivery note was cancelled, in the order page's own words; a
  computer's table then has a column "Sản phẩm" (2026-12-31).
- **A row's menu** is a popover from 768 and a sheet on a phone (a name over its acts, the dangerous one red, a grab handle, a pull
  down closes). A phone's left swipe holds the quick acts. A press on the row opens the record's page on a phone.
- **What a column shows is each person's choice** ("Cột"), the company's setting being where each person starts (2026-12-15); a
  computer's column can be resized, the width kept on the device only (2026-11-30). A column that holds a number has its heading,
  cells and total at the right.
- **In a computer's table a person's name stays on one line;** the record's own name column gives the room.
- **A column of a company's own choices or words** shows them whole where the table has room.
- **Urgent first** where a list is by day: urgent orders on top, on a light red ground, with "Gấp" red and "Quá hạn" amber
  (2026-12-19). An order drawn in a group on top (urgent, the viewer's turn) is not drawn again under its day.
  A flag stays on its row inside its own group ("Quá hạn" under the "Quá hạn" heading). A flag of this kind is a `NoteMark` (a solid pill, a flag and never a status), the single exception to "no solid
  badge" (section 5).

- **An order with no driver past its planned delivery day is late** where the company ticked it (`owedLate`).
- **A driver's stops are sorted in one mode** (2026-12-28), by whoever holds the sorting right and sees every note: one press on the
  delivery notes, "Xếp thứ tự giao", a driver, a day. "Xếp tự động", then each stop moves by its two arrows or a drag handle; one
  "Lưu" writes it, and nothing is stored before. A driver only reads the numbers.
  **Sorting is offered only from two** (2027-01-02): a driver's day has something to sort when two or more of its notes wait,
  from today on (`toSort`). Below that there is no press, the day is no choice of the sort page (with none at all it says
  "Không có phiếu nào cần xếp thứ tự."), a card says neither "Chưa xếp thứ tự" nor "Đã xếp lúc …", and an order changed and not
  saved is dropped.
- **A driver's card of one day holds "In {{count}} phiếu"** where the company prints slips.

**Sorting** is one arrow icon on a column's heading that cycles none, A→Z, Z→A; there is no sort menu (2026-12-03). With no sort
chosen, the staff list is in given-name order.

**The list's state is the address.** The search, the status, every filter, the sort, the page and its size are one `?f=` key
written by one helper (`ui/src/addressState.ts`), its defaults left out, ids and not names (so a rename keeps every link). Back
from a record returns the list as it was left, and a copied link shows the same list. Filters are kept for four hours per
company and person and dropped at sign-out.

**Ready when seen at:** 1280 (a table, quick acts as icons), 768 (rows in a frame, the bar fits one line), 390 (plain rows, the add at the
title row's end, the search under it, the bar's "Khác" lit where the list came from "Khác"; the first record within a thumb's reach of the app bar and no row's name cut).

### 4.2 The filter bar

The same shape above a phone, with a phone's drawer instead (parts: `ui/src/components/molecules/FilterBar.tsx`,
`ui/src/components/organisms/FilterDrawer.tsx`, `ui/src/components/atoms/SearchRow.tsx`, `ui/src/parts/ListNarrowing.tsx`).

- **Above a phone, one line:** the search (never narrower than its least width, so the filters yield first), a few selects, then
  "Thêm" opening a popover with the rest and the count of what is set inside it, a link icon that copies the address, and a
  filter-off icon while something narrows ("Bỏ lọc"). This is the same on a computer as on a tablet (the human, 2026-12-22, of the
  orders and delivery notes: "base on legacy app"; 2026-12-03 for the one line; the legacy draws this line only from its computer
  width, so at 768 the human's word is credo's own). **The count on "Thêm" is red from 768** (2026-12-22,
  "all yes, as recommended"); **a phone's "Lọc" count is the brand's tint, never red.** The link icon is drawn in the orders' and
  delivery notes' bars today; another list gets it when the human asks.
- **A phone:** the search box on the row under the title (sticky, the title row staying above it, always shown where the list can be searched), beside it one
  "Lọc" button (`FilterDrawer`) with the number of what is set, in the brand's tint (never red, unlike "Thêm"); a list with nothing to filter
  has the search alone. Both are a quiet grey field with no edge at rest, drawn 40 high in a press of 44, the box's hint at
  4.5:1 on that ground; the focused box wears the brand's ring (2026-12-31). A list with no record at all has no search row. The list narrows as a person types, once a syllable is
  whole (a Vietnamese letter takes several keystrokes); words already in the address show in the box, which is not focused.
- **The drawer** is a bottom sheet, "Lọc nhân viên": a section a filter, its chips wrapping, "Tất cả" first, the two-sided status
  last. It works on a draft: nothing narrows until "Xem N nhân viên"; closing drops the draft. When the draft keeps nobody the act
  reads "Không có nhân viên" and is disabled. "Bỏ lọc" sits in its foot. Where records lack the filtered value, "Chưa có …" is a
  choice that groups last, and it is always offered while it is set, so a row set to it never vanishes. The status opens on its
  active side. A chosen chip rings its department's dot in white.
- **The drawer's choices are true of its draft:** where the days are changed and not yet applied, its customers and drivers are
  not those of the old days.
- **Status chips** on a phone's list (orders: "Tất cả", "Nháp", "Mới" …) are plain words with their counts, the chosen in
  the brand's text with a line under its own width, scrolling sideways, each 44 px tall (2026-12-31). They are not drawn while a drawer filter other than the status is set; a search
  alone keeps them (2026-12-22): one way of narrowing shows at a time.
- **A searched select finds by the words its choices show, every typed word in any order, with no accents and no case;
  a customer's filter finds by the name and the phone, never the address or the code** (the human, 2027-01-01), in the
  bar and in a phone's drawer (`typedOptions`, `ui/src/listSearch.ts`).
- **From 768 every select is Mantine's `Select` or `MultiSelect`, never the browser's, and the dates are Mantine's date box in
  the Vietnamese order.** "Tất cả …" is a value in the text colour, never grey placeholder (`CountSelect`). A date range is
  pressed, never typed: in the calendar from 768, on the wheels on a phone. A long list in a phone's filter drawer is the
  pick sheet (section 4.5).
- **A set filter is always visible:** the count, the tint or its value in the row, one set in a computer's column menu too. Clearing takes one press. "Bỏ lọc" clears the
  search and the filters, never the status or the sort.

![The filter sheet on a phone](../../walk/specs/piece-2.spec.ts-snapshots/staff-45-chip-sheet-vi-390-full-linux.png)

[The filtered staff list at 1280](../../walk/specs/piece-2.spec.ts-snapshots/staff-43-filtered-vi-1280-full-linux.png),
[768](../../walk/specs/piece-2.spec.ts-snapshots/staff-43-filtered-vi-768-full-linux.png),
[390](../../walk/specs/piece-2.spec.ts-snapshots/staff-43-filtered-vi-390-full-linux.png).

### 4.3 The quick view

A panel from the list's right edge over the list, so that a person looks at one record after another and keeps their place
(decided 2026-12-13: "for all list page, drawer first, then go to detail after that"). The panel is `ui/src/components/organisms/Sheet.tsx`.

- **Own fields.** An order's and a note's quick view hold the company's own values that are set, under "Thông tin
  thêm" (4.4).
- **Where.** A computer, and from 768 in staff, customers, products and delivery notes. **A phone has none: the row opens the
  page. The orders list opens the page below the computer's width, tablet included** (the human, 2026-12-20, `pc-orders-list`). The tablet's quick view stays as built (decided 2026-12-22).
- **Which part.** `ui/src/parts/QuickView.tsx` is the staff's; customers and products draw `KindSheet`, orders `OrderSheet`, delivery
  notes `DeliverySheet`, each built on `Sheet`. A quick view's foot never passes a take-away.
- **What it holds.** The head (the name, one grey line with the code and what identifies the record, the picture a person's
  alone; the order's head: its status, "Gấp", payment, customer, day, total); the acts used every day, with their words, "Sửa"
  first, never one that takes something away nor one that asks for a person, a day or a photo; the page's sections in the same
  order, only the fields that hold a value (an order's note is its own section, never inside the customer's); one foot act that opens the full page ("Mở hồ sơ đầy đủ" for a person or a customer,
  "Mở trang đầy đủ" for the rest). The operator's console draws side views for its lists too, and a foot there may carry the
  page's own name ("Cài đặt công ty").
- **It is drawn at once** from what the list already has, with no wait; its width is the sheet's, whatever it holds. Escape, the
  cross or a press beside it closes it and the list is as it was.

[The staff quick view at 1280](../../walk/specs/piece-2.spec.ts-snapshots/staff-38-quick-view-vi-1280-full-linux.png),
[768](../../walk/specs/piece-2.spec.ts-snapshots/staff-38-quick-view-vi-768-full-linux.png);
[an order's at 1280](../../walk/specs/orders.spec.ts-snapshots/orders-21-quick-view-vi-1280-orders-full-linux.png);
[the row's menu at 1280](../../walk/specs/piece-2.spec.ts-snapshots/staff-39-row-menu-vi-1280-full-linux.png).

### 4.4 A record's page

[A customer at 1280](../../walk/specs/lists.spec.ts-snapshots/lists-10-customer-vi-1280-lists-full-linux.png),
[768](../../walk/specs/lists.spec.ts-snapshots/lists-10-customer-vi-768-lists-full-linux.png),
[390](../../walk/specs/lists.spec.ts-snapshots/lists-10-customer-vi-390-lists-full-linux.png).

From the top:

1. **The way back.** From 768 the title row's way back, named by the list it leads to ("‹ Khách hàng"). **A phone's record page
   has no app bar and no bottom bar: its way back and "⋯" are a row that stays on top** (`RecordTop`, drawn by `PageShell` from
   the page's `card`; 2027-01-01, in place of the dock of 2026-12-18): "‹" and the list's name, edge to edge, a line under it.
   It goes where it says: the browser's back where the list is the page before, so the scroll is as it was, else the list's own
   address with its range or search. It holds no shop's name (2027-01-01). While the record is edited "⋯" gives its place to
   "Hủy", and "‹" stays only where what was typed is kept (an order's draft). The driver's note, whose own foot holds the way
   back, has no top row. A page that failed or is not there keeps the bottom bar as its way out, with no app bar at its address.
   A record is marked once in `ui/src/nav.ts` (`record: true`). A finished page keeps the named way back alone, never an arrow
   beside it. **A page opened by a press opens at its top** (a new path; `useOpensAtTop`, in the frame, 2027-01-01): the
   browser's back and forward keep their scroll, and another tab, filter or screen over the same path does not move it.
2. **The head** (`PageHeader`, and on a phone the record's card). The picture (a person), the name, the code in the code face
   (`RecordCode`; a record named by its number draws no code line) and the one or two facts that identify it. The first card
   repeats no name, code, department or position (2026-12-20). The head's identifying facts are not said again in the first
   tab, and a phone number is in the contact card alone. A state shows only if it is the exception; the head's badges stand on
   their own line under the code.
3. **The acts.** From 768 the quick acts with their words beside the title (`RecordActs`), "Sửa" as the main one, the rare ones in
   "⋯". An act marked `tight` is a framed icon named by its tip at a tablet's width and takes its words from 1200 (a person's "Mã QR"
   and "Đặt mật khẩu", 2026-12-02). On a phone "Sửa" is at the foot and the quick acts sit under the head, icon over words
   (`QuickActs`). **The call is not a quick act: it is the phone number's own icon, next to the number**, a phone only, on the number's line while its section is folded too; "Xem bản
   đồ" sits under its address (2026-12-21). An act that asks for something (an order's "Sửa đơn", "Chuyển về
   nháp") is inside "⋯" at every width; **the change of one value is not there: it is the value's own pencil** (section 4.5); the status step that moves the record on is the main press: from 768 in the head's row, on a phone at the foot (`PageFoot`;
   2027-01-01, "yes"). The foot holds at most two, the next one at the right and the other at the left in equal halves, one a
   line with the next on top where a name does not fit its half; over them a fact the press needs (a shortage,
   "Thiếu 8 cái.") or what the last press was refused with. **An order's presses stand with no question over them**
   (2027-01-02, the human's words: "I think the question like these one is irrelevant, plz remove it, just the actions
   is enough"). The other presses are in "⋯", even where one alone. **The office's
   report of a delivery in the driver's place ("Đã giao") is in "⋯" on a phone, never at the foot** (2027-01-01: it is for
   good, and at the foot it reads as the next thing to do); a carrier's delivery stays at the foot. Where nobody may press,
   there is no foot. A second tap where a press of a phone's foot, bar or camera was, within half a second and with no tap elsewhere between, takes nothing; a
   press meant again and again (the sort page's "Hoàn tác") is not held; a phone's sheet of "⋯" holds off the second tap the same way (2027-01-02). **A delivered order's "Sao chép đơn" is a press of a phone's foot**, outlined, after any other, and then not in "⋯"; **"Tạo đơn" is in the "⋯" of every order's page on a phone**, right before "Sao chép đơn", since no menu stands on a record's page (2027-01-02). A person's or a customer's name on a record is bold and links to their page (the order's customer,
   2026-12-20). A row left with no quick act is not drawn. **From 768 a lone menu act is its own press in the row of the record's other presses,
   under no line of its own. From 768 to 1200, head acts that do not fit beside the picture stand under the whole head in one
   line; the main one never drops alone** (2026-12-27). **On a phone, at most four quick acts (the columns of `QuickActs`); the rest are in "⋯".**
   **Every record named is a link** (the human, 2026-12-26: "content should be link togethers whenever available"): a customer,
   a person, a product, an order or a delivery note named on a screen links to its page, for whoever may open it; anybody else
   reads the words (`ui/src/parts/personPaths.ts` holds each path with its right). In a table's cell or a small line the link is
   quiet, the weight of what surrounds it (`PersonName`'s `quiet`). Not a link: inside a row that is itself the press (every
   phone list), inside a form or a window that holds unsaved work, on the record's own page, a walk-in buyer, the owner's
   account with no person. A record deleted since opens its page's "not there", as the links that exist do.
4. **Tabs** (`PageTabs`), only if the record has more than its facts: its facts first and the default ("Hồ sơ", "Thông tin"), the
   others after, "Lịch sử" last. **A tab never repeats the head** (2026-12-19), and a tab that is one card draws no title on it. On a phone at most four tabs, in one row (section 3.1); a tab's panel keeps rule 10 where it is read, folding inside. An order's
   page on a phone is one page, with "Nội bộ" its only other tab and its history in "⋯" (2027-01-01).
5. **The sections** (`SectionCard` in `ui/src/components/organisms/SectionCard.tsx`, with `RecordSections`), one subject each:
   basic facts, contact, notes, the company's own fields. A computer draws cards in two columns (`DetailColumns` in
   `ui/src/parts/DetailCards.tsx`), a tablet one column, **an order one column at every width from 768, in the order of the work**
   (its facts, its goods with the save, the confirm, the cancel) with the goods table taking the card's whole width.
6. **The danger zone** (`DangerZone`), last: its title is "Khu vực nguy hiểm"; from 768 a card with each act in red with its
   words (today a pink box with icon-only acts, held for the partners; the drift list); on a phone the register's last row in red, folding. A cancel on a phone is that red row at the page's end, asked once in
   a sheet (2026-12-07). A step with boxes to fill is a full-screen dialog from a quick act.
   **A phone's last red press is never in reach of the foot by mistake:** what stands above it fills at least the first view, so
   the page opens with none of it in sight, and the press stands whole above the foot at the end (`data-last-press`, held by `PageShell`, 2026-12-30). The room left
   over stands right above the press, never inside the head or between the sections.

**The customer's card** (`CustomerCard` in `ui/src/parts/DeliveryNote.tsx`) is the one look of the customer a record goes to: on
an order, on a delivery note and on the driver's delivery (question 3 of 1.1). It holds the circle of letters, the name (bold, a
link for whoever may open them), the whole address and the phone each on its own line (on an order's page on a phone the two in one run, the number never
broken: the destination is not that page's subject, 2027-01-01), nothing cut, then "Gọi khách" (a phone
alone; the driver's page at every width) and "Bản đồ" (every width), the map being the customer's saved link, else a search for
the address (`CallAndMap` in `ui/src/parts/CallAndMap.tsx`); the two stand side by side at the normal text size on every
card, the driver's home's too, and stack only where a larger size needs it. **A customer's address whose point a delivery photo gave says so under it** ("Vị trí lấy từ ảnh giao hàng.", a grey caption), on the customer's page alone, reading and editing, for the main address and each other one; a pin the pencil moved says nothing (the human, 2026-12-31). **The destination is for everybody who reads the record** (the human,
2026-12-26: "Customer address and google map URL should be display clearly, for all users, not only the driver"); a grey run of
"phone · address" cut at the card's edge is never drawn. A quick view says the address with the way to the map under it. On an
order the card is at most a column wide from 768.
A customer's usual delivery address has its grey line under it.

**A delivery note's page** (`ui/src/pages/client/DeliveryPage.tsx`, its parts in `ui/src/parts/DeliveryNote.tsx`; the human,
2026-12-26) is a delivery slip: what it is and where it stands on top, where it goes in the middle, what it carries behind the
second tab. The head holds the number, "⋯", the badge with its marks, the delivered time and "Từ đơn"; never the day or the
driver. "Thông tin", always drawn, holds in this order the day (its pencil for whoever may move it) beside the driver (the name
bold, a link for whoever may open them; one over the other only where the width cannot hold both), the customer's card, the memo
for the driver and the money to collect. Then "Sản phẩm"; "Ảnh" where the note has photos, or where their read failed, said there with "Thử lại" (first, and open, on a note its driver
delivered); two photos or more a grid as on the order's page, one drawn whole; a photo with no picture stands in its frame (`PhotoGap`) with its caption and map link, "Ảnh quá hạn lưu" past the time the company keeps photos and "Không có ảnh" where the store has none, neither pressed nor read again (a photo that has a place says "Xem bản đồ" under its caption, on every screen that draws it, for whoever sees the photo, the note's driver too: the human, 2026-12-31; one with none has no link and no sentence, the band written on the photo saying why); and "Lịch sử" last, the note's part of its order's history, for whoever may open orders ("activity log tab on the
delivery pages too"). **The memo is the delivery's own, never the order's note:** it has its pencil, or with none the worded
add, for whoever may send an order while the note waits, and nothing is drawn for anybody else where there is none; the order's
note is read on the order, one press away by "Từ đơn". The office's quick view says both; the driver's page and quick view say
the memo alone. The
order's fields ticked "Trên phiếu" are read on the note and changed on the order, so a note's "Sửa thông tin thêm" opens the
note's own boxes alone. **A cancelled note** has one box under its head: "Lý do: …", or "Không ghi lý do", and under it who cancelled and when,
read from the order's history (question 2 of 1.1); with neither a reason nor a name to say, no box. A cancelled note
collects nothing, so no money to collect is drawn on it anywhere. The driver's own page is section 4.10's.

**A picked line is read as the table it was typed in** (`PicksTable` in `ui/src/components/molecules/PicksTable.tsx`): on an
order, its quick view, both notes, the customer's own link and the paper, under the line's row and across its width. The
first field's values run across in the product's own order, the last field's down, with only what the line holds: nothing
where there is none, never 0, and a total a row where there are two columns or more. Where its place is too narrow for
its columns it reads as text, a colour a line with its total at the end. On the paper it is in millimetres and a page's
end never parts it from its line. Where one line of text is enough (a folded card of the form, a correction, a give, the
history) it stays text (`PickLines`). A phone's list of goods is one everywhere (`LineRows`), inside the page's edges. Where a line holds no price (or the reader sees none) and no act, its quantity with the unit stands bold at the row's end, on the name's line, with nothing grey under the name; with a price, "10 cái × 120.000 đ" is under the name and the sum at the end (2027-01-01).

**An order's goods counted** (`GoodsCount`, `ShortAnswer`, `ui/src/goodsCount.ts`; only where the company's line counts at a
step, 2027-01-02). At that step "Kiểm hàng" is the one filled press, with no question over it. It opens a window over the order:
a product each, its boxes at what is ordered, a tick "Đủ hàng" that becomes "Thiếu n" as a figure is lowered, the short boxes bold
on amber; no box in hand as it opens. The foot is outlined ("Còn n sản phẩm chưa kiểm", a press goes to the next) until every
product is counted, then filled, saying what is confirmed. While two products or more are not counted, an outlined press
in the same foot counts them all ("Tất cả đủ hàng", after the first tick "Còn lại đủ hàng"), keeping every figure; a quiet
"Hoàn tác" then stands in its place until the next tick or figure. It sends nothing, and a second quick tap on the foot
takes nothing. An order with something missing shows what is there of what was ordered
on amber ("42/50"), what is missing in a line under its row, "Thiếu n" in the list's row, and one press, "Chọn cách giao", whose
sheet holds the answers with nothing chosen. While something is short "Giao ngoài" is not offered, whatever was answered,
since it hands over the whole order. Counting again and another answer are in "⋯" until a note is made. What the customer
went without stands grey under the goods.

**An order's page** (`OrderView` in `ui/src/parts/OrderView.tsx`, `OrderHead` in `ui/src/parts/OrderHead.tsx`; the human,
2026-12-26) follows the note's. The head holds the number, "⋯", the badge with its marks, the day it was placed and the total,
then the step's presses; never the customer. A side step's press is a plain one beside the next.
**An order delivered in part** of a company that names that reading says it on its badge, "Phần còn lại: <step>" under it.
An order gets no give and no "Giao ngoài" from a step the company does not give from. Below a computer's width the urgent mark
is an act of "⋯", so that the row of presses stays one row. The page opens with the customer's card. **While a delivery
note is live, or once it was delivered, the card says that note's address, phone and map,** where the goods go, for whoever may
see deliveries, and so does the order's quick view; else the order's own (2026-12-28: an order said the shop's address in Đà Lạt
while its note went to a coach office). **On a phone it is one page** (`OrderOnPhone` in `ui/src/parts/OrderOnPhone.tsx`;
2027-01-01, "yes, thank you" to one page with "Nội bộ" beside it and "Lịch sử" under "⋯"; it replaces the three tabs of
2026-12-19). Under the card stands the delivery day with its pencil, only while a delivery day is asked (the rest's too, of an order delivered in part, at every width), and once delivered
"Ngày giao", the time and the day it was; beside it, while a note lives, its number (a link for whoever may open it) and its
driver under it (the number on the day's own line and in its size, its "›" after it; the day's cell as narrow as the day needs, one over the other where the two do not fit), and where one was cancelled the sentence that says so, the row's whole width. That no note was made is not said:
the status and the foot say it. The day placed is the head's, "Đặt …", and so is the total. Then the order's note, where there
is one, its first three lines and then "Xem hết"; then "Sản phẩm", with the pieces a unit beside its title where there are two
products or more, every table open and no row of the total (rule 10's exception). With no product it says so, and what the
customer sent stands open there. Then a closed fold each: the customer's message, its first words in grey; the delivery, only
for a delivered order, one delivered in parts ("Phiếu giao hàng") or one sent outside ("Giao ngoài"); the goods the customer
returned; the payments; the own fields. A cancelled order says why in one box under its head, as a cancelled note does, never
inside the delivery's section. The customer's code is read on the customer's page, and the call is the card's press, not an
act of "⋯". "Lịch sử" is the last act of a phone's "⋯", for whoever reads the order: a screen over the page, titled "Lịch sử"
with the order's number and customer under it, read as it opens; "✕" and the phone's back both return to the order where it
was scrolled, and an address kept from the old tab (`?tab=history`) opens it over the order.
**An order sent outside and not yet delivered** has a pencil on the carrier and on the code; a code not there yet reads "Chưa có"
with its pencil for whoever may add it, and is left out for others and once delivered.
**Where the company keeps memos (`orderMemos`), a tab "Nội bộ" with its count stands beside the goods' tab from 768, before
"Lịch sử", and on a phone beside "Thông tin", the only tabs there (none where there are no memos)**: a box, then the
memos, newest first, each who and when and then the words, a thin line between two; its writer alone may delete one, for 5
minutes, the bin at the end of the first line, and it goes by itself. A draft whose form is
open from 768 has them in a card under it. With the setting off, the memos already written are read, with no box. No other
page but the quick view shows them, and never the driver, the customer or the paper (the human, 2026-12-31).

**A company's own fields of an order and of a delivery note** (`RecordOwn` in `ui/src/parts/RecordOwn.tsx`; the human,
2026-12-26: "allow user to add more custom field to sales orders and delivery notes"). Read, only the fields that hold a
value are drawn, name over value, two a row from 768; on an order's page they are a section "Thông tin thêm"
after the payments, a fold on a phone and, up to three values, open from 768; on a note's page they stand in "Thông tin" after the memo for the driver. **Up to three fields
stand open; four or more stand in one fold**, its grey line the names of the filled ones, closed as the page opens and opened by a
refused box, so that thirty leave a page as long as one row. They are changed by a worded act, "Sửa thông tin
thêm" ("Thêm thông tin" where none is held), which opens one window with a box a field: an order's on any
order not cancelled (a draft's are boxes of its own form), a note's by the office while the note is not cancelled. The
note carries the order's fields ticked "Trên phiếu" and its own; the driver reads both and fills none.

**From 768 an order's page and a delivery note's page are one screen with one card** (`RecordFacts`; the human,
2026-12-28: "for detail page, plz have a look at legacy app / no need to copy, but plz keep the style"). It replaces, from 768,
what the three paragraphs above say of their information tab; a phone's two pages are as they say. The way back, then one line:
the number and the badge with its marks (the day placed is a cell of the card, the total the foot of the goods' table). Then one
row of every act from the left (the step's presses, the other worded ones, "⋯"), all one height, the second acts alike, the
cancel last at its right end; a note's "In phiếu" is a press of the row, never in "⋯", and where "⋯" would stand alone over one
or two acts they are worded presses; what a press left is said under the
row, and nothing stands at the page's foot. A cancelled record's box follows. Then the card, always in view, its subjects
parted by a dashed line, a cell a fact (small grey capitals over the value, its pencil), two columns, four from 1200, none
for a fact not there: the customer (circle, name, the phone as text); the days, the driver and the delivery note's number with
its badge (the carrier and its code where sent outside; on a note the order's link and the money to collect), the address two
columns wide with the map as a quiet link after it, and the note or the memo for the driver two wide (an empty memo only for
whoever may write it: "Chưa có ghi chú" and the pencil); an order's delivered parts, a row a part; the company's own fields, a
cell each up to eight, more in one fold, with one quiet press; the payments. Under the card the tabs, no
"Thông tin": "Sản phẩm" first and open, the same table on both pages, with the same rights (the returned goods under it), "Ảnh" for a delivered one (first and open on a
note its driver delivered), "Lịch sử" last.

**From 768 a customer's, a product's and a person's page, while read, are drawn the same way** (the human, 2026-12-28:
"yes, apply the same style to customer, product and person pages"). What items 3, 5 and 6 above and "Which column" say of
the acts beside the title, the two columns, the danger zone and a person's "Hồ sơ" tab is, for these three, a phone's and
the edit's. The way back, then one line: the name and the code after it (a person: the picture, the name, the line of
today). While one of them is edited the head stays, "Hủy" where "Sửa" stood. One row of acts under it: "Sửa" first and filled, the others in words, "⋯"; one take-away stands red at the row's
right end, and where there is more than one (a person: the passkeys, the lock, the delete) all stand last in "⋯", none at
the end. Then the card (`RecordFacts`): a customer's phone, address with its map, note, other addresses and own fields; a
product's unit and price, its stock across the card's width with all its acts, own fields and note; a person's phones,
note, personal items and own fields. A card with nothing says "Chưa có thông tin". Under a person's card the tabs, no
"Hồ sơ": "Đăng nhập" first and open, the rights, "Lịch sử"; "Sửa" pressed anywhere but the rights opens the profile's boxes.

**Which column.** `DetailColumns` puts the facts of the record in the main (seven twelfths) and what is beside them in the side
column (five); below the medium break it is one column, the main first. A section's head is never set as small grey capitals
directly above its labels (2026-12-07), and a page's title is the name of the row that opens it (2026-12-02).

**On a phone, "thẻ và sổ"** (2026-12-05): the head is the record's card, the one bold place; under the tabs one ruled register, edge
to edge, a thin line between rows. **Each section folds**, closed when the page opens, its folded row saying in a grey line what it
holds; **the grey line is drawn only while the row is folded**, so an open row says it once (2026-12-24).
**While a record is edited its sections stay folded on a phone** (decided 2026-12-23), a press opening the one to change; a section
whose box is refused opens and stays open. From 768 every section stands open. After a save the sections it changed stay open and the rest fold. A value's own
change is a pencil right beside the value, at every width (section 4.5); the add of a value not there yet ("Thêm email"), and an
act that is no edit, keeps its words, at the end of its value's row on a phone and under the value from 768. The add of a value
not there yet stands at the value alone, never in the head or its "⋯" too.

**Empty values.** **A field with no value is left out at every width, reading** (2026-12-20); editing shows every box.
**A section with nothing at all draws its card with "Chưa có thông tin" on every record** (decided 2026-12-22; on a phone, the
fold's italic line). A person's page and its own-acts list are described in "History" below.

**History** is one list, newest first, by day under a grey sentence-case heading: an icon, what was done, to which record, the
time (`ui/src/components/atoms/ActList.tsx`). An order's, on a phone, is a screen over its page, opened from "⋯". On a phone every row is two lines, what was done, then who or what and the time. It names the fields that changed, never their values. A phone's row that names a
record or a person is one press (a chevron at its end), the code a link only where the press is not the whole row. A person's
own page ("Hồ sơ của tôi") adds basic information, how the person signs in and the last own acts.

**Rights** (`ui/src/components/organisms/RightsBox.tsx`) are grouped by area, a section each. On a phone they are read first: each
right's state and where it comes from while reading, the three-way choice only while editing. A three-way right draws its default pale and only a hand-set allow or
refuse filled; a phone draws the three as whole icons, a third of the row each, with their words said once above; a name sits above
its choices where the row is narrow; a field a person may not change is drawn greyed, with no hint; a box over three or more ticks
ticks them all, a dot marks a level that differs from the one above it. What a right needs is said once a needed right in its box, by
the words the box shows.

**Ready when seen at:** 1280 (two columns, danger card last), 768 (one column), 390 (card, folded register, top row, foot, danger row; read, as the page opens one screen, and with one fold or tab open about two: rule 10, by review; an order's page runs longer by its goods), in reading and editing, with a record that has no value in a field, a long name, and a person who may only read.

![A customer on a phone](../../walk/specs/lists.spec.ts-snapshots/lists-10-customer-vi-390-lists-full-linux.png)

### 4.5 Add, edit, save

- **The give's window ends with the boxes of the note's own fields,** where the company has any (4.4 says how many
  stand open); a new order's second step and a draft's form hold the order's.
- **Add** opens over the list: a dialog from 768, a full screen on a phone (`AddRecordDialog` in
  `ui/src/parts/AddRecordDialog.tsx`). It asks first for the few things needed; the rest folds under "Thông tin thêm". Only a
  required field carries a mark (\*). A dialog's kind icon starts its title row (2026-12-03). **A long add is a page in steps on a
  phone, not a dialog** (the new order, 2026-12-19; two steps, 2026-12-31; no preview, 2027-01-01). **The dialog stays from 768, and the
  order keeps its own page** (decided 2026-12-22; revisit only at the partners' word). A switch for a case that is rare
  ("khách lẻ") keeps the box it would hide off the screen.
- **A new order on a phone** (2026-12-31) is two steps under a head that stays in view: "‹", "Đơn hàng mới" with "Bước 1/2" under
  it, and "Hủy" in red words at the end, which asks nothing (the list offers "Nhập lại"). The arrow and the words at the end
  stand at the page's own edges; the step is a caption; a copied order's number is never broken. Step 1 is the customer and the days
  (below);
  step 2, whose head also says for whom, the day under the name and "Sửa" beside them, leading back, is what the customer sent, the products, the note and
  the company's own fields. The note is a line, "Thêm ghi chú", that opens its box with the cursor in it; a note already
  there (a kept order, a copy) stands open. The foot is pinned: at step 1 "Tiếp: Nhập thông tin", and **step 2's foot is the
  save** (2027-01-01: the preview that stood between them is gone; "yes, remove it"): where the company confirms at once,
  "Lưu", saying what the order holds, as the main press and "Lưu nháp" beside it in one row, else "Lưu nháp" alone. While it
  saves the press is busy; a save refused or failed says so under the head, in view, and everything typed stands. A form with
  no product, word or photo cannot be sent. Once saved, the order's page takes the form's place in the history: a way back
  leads where the person came from, never to the form, and a turn of the phone keeps the form and the microphone's window.
  From 768 the form is one page.
- **Whom the order is for and when it goes** (2027-01-01, every width): "Khách hàng" stands on a line with the switch "Khách
  lẻ" at its end, and the box under it holds the chosen name in bold, the customers A to Z after the five recent ones; under
  the box their phone and address, a line each, or that one is missing. "Khách lẻ" on, the boxes of the buyer stand in its
  place. Where the company takes a buyer with no name (`walkInNoName`), the phone is enough: the order is named "Khách lẻ ·"
  and the phone, and its card says "Khách lẻ" once, with no tag beside. Where a new order starts on tomorrow
  (`deliverTomorrow`), the delivery day has a fourth answer, "Chưa hẹn" (from 768, what the empty box says), and the four
  pills share the row, two rows of two at a large text size. An order with no day says "Chưa hẹn". The urgent switch is "Giao
  gấp".
- **A copy of an order** (2026-12-31) is a new order, since the days are never copied. It takes the buyer, the products at
  today's prices and the note; with no product, the customer's words, where the company takes orders by message. It takes
  no date, urgent mark, own field, photo or memo; photos left behind are said on that first visit. It opens at step 1. The
  copied note leaves the box while another buyer is chosen, until somebody types in it. An order of photos alone offers no
  copy.
- **Where the company offers the last order again** (`orderAgain`, 2027-01-02):
  - A new order whose customer is chosen, with no product, word or photo in it, offers "Sao chép đơn trước" above the
    product's box, with that order's day and pieces: the customer's newest confirmed or delivered order of the past five
    weeks with a product still listed. Never an older one over a day not read, and no line for a walk-in.
  - The press fills the products in place and keeps everything else typed; the form says which order, what was left out,
    and offers "Hoàn tác" while the products are as filled.
  - The old note is not copied: "Ghi chú đơn cũ" stands under the note with "Dùng lại", until it is used, a note is typed
    or another buyer is chosen.
  - A copy from an order's page opens at step 2 where the delivery day is filled too (`deliverTomorrow`); with no day
    filled it opens at step 1, so that the day is asked.
  - A phone's home has "Sao chép đơn" beside "Tạo đơn" in equal halves (2027-01-02), one a line, "Tạo đơn" on top, where a
    name does not fit: a sheet chooses the customer, then one of their confirmed or delivered orders of the past five weeks,
    five and "Xem thêm", never one older than a day not read. A press opens its copy; nothing is made before the save.
- **An order typed is kept on the device** (2026-12-27): three days, for that person alone, gone at sign-out. "Tạo đơn hàng"
  opens empty with the unsaved one offered; "Hủy" asks nothing and the list offers it back; an unsaved correction is offered on
  its order. What another changed meanwhile is said line by line and waits for one press.
- **The add window warns of a phone another customer holds** ("Số này đã có: {{name}}"), never stopping the add; over an order it
  offers "Chọn khách đã có". Where the company keeps usual addresses it takes one delivery address more. A pin put from a note is
  kept for the customer too, and the page says so.
- **A password made for somebody is shown once,** in a window shut by its own buttons alone: copying is the main press, and
  leaving with it neither copied nor sent asks first.
- **A form of lines** sets what adds on a sunken ground under its own title; the line in hand alone offers the company's ready
  numbers. Where there is no price column a line's note stands under its name, and with no unit column the unit goes with the
  figure.
- **A product whose fields are picked on the order is a card in the order as soon as it is chosen** (`PickCard`, 2026-12-31),
  its table open: the first field across, the last down, a total a row (`PickTable`; a block a row where a box would be under
  the press size). A figure typed is the line's as it is typed: no window, no "Thêm". With two products or more, the others
  fold to their figures and "Sửa" as one opens; a card with a wrong figure stays open. "Thêm màu", "Thêm size" add a value the
  product does not list, for this order alone, and its box takes the hand. "Bỏ mẫu này" takes the product off, with "Hoàn tác"
  while the page stays. A card with no figure is not saved. The foot's "Lưu" says what the order
  holds, a unit at a time. The correction of a confirmed order and the give open the same table in a window, whose "Hủy" drops
  what was typed there.
- **A correction that sends the order back** to its first step says so over the save, where the company ticked it.
- **Edit** happens on the record's own page, in the same sections, on the page's own form (`ui/src/useRecordEdit.ts`). "Hủy"
  stands where "Sửa" was. Editing keeps what was typed across a change of width (rule 8).
- **A correction of a confirmed order** is an edit: the page draws the head and the correction alone until it is saved or
  cancelled.
- **A value changed by itself** (the day of a delivery note, on the note and on its order; a person's login email) **is read with a
  pencil right beside it, drawn only for whoever may change it; the press opens a small window with the one box, "Hủy" and "Lưu"; a
  form never stands open on a page that is being read; the act is not in the page's "⋯" or its head too** (the human, 2026-12-26); a list row's "⋯" may offer it, since the row draws no pencil. The pencil is named
  by the act's words ("Đổi ngày giao"). "Lưu" waits until the box holds another value the server can take; a refusal is said inside
  the window, which keeps what was chosen, and "Hủy" drops both. A save closes the window and the page says what changed. Parts:
  `DetailField`'s `act` as a pencil (`ui/src/components/molecules/DetailField.tsx`), the day's window
  (`ui/src/parts/DeliveryDayMove.tsx`).
  A note's driver changes the same way, where the company ticked it; a driver's whole day moves by one press on their card.
- **Nothing opens over a window's title** until a press: no calendar or list opens by itself as the window does.
- **A date box on a phone is pressed and opens a sheet of three wheels, day, month, year,** in figures under "Ngày", "Tháng" and
  "Năm" (`DayBox`, `DaysBox`, `ui/src/parts/DayWheels.tsx`; 2026-12-28: "if possible, make it scrollable"). The box looks as
  before, its ✕ emptying it without opening. The sheet is headed by the box's label and the day with its weekday; "Hôm nay"
  and "Ngày mai" (or "Hôm qua" where no later day is taken) answer whole; "Xong" keeps; "Hủy", ✕, a press outside and a pull
  down change nothing. Only a day the box may hold can be kept (`ui/src/dayWheel.ts`), so a phone says no refusal of a
  day: a value no allowed day holds is paler, and the other wheels move to hold the one chosen. An empty birth date opens
  thirty years back. A range is two steps, "Từ ngày" with "Tiếp" (the given presets above the wheels), then "Đến ngày" with
  "Xong" and "Quay lại". From 768 the boxes are typed and picked on the calendar.
- **A day of an order and of its delivery is pills on a phone** (`DayPick`, `ui/src/parts/DayPick.tsx`; 2026-12-30: "for
  order date, delivery date, plz refactor it like this sample"): the label with the day and its weekday at the line's end,
  under it "Hôm nay", "Hôm qua", "Ngày khác" for the order's day and "Ngày mai", "Hôm nay", "Ngày khác" for a delivery's,
  the chosen one filled; a day the bounds refuse has no pill. "Ngày khác" opens the wheels; a day that may be empty is
  emptied by the filled pill again, or by "Xóa ngày" in the wheels. It stands on a new order, a draft, the give's window
  and the window that moves a note's day. The box above stays for every other day (a payment's, a person's, a company's own
  field), for a list's range, and from 768.
- **On a phone an order's quantity, its ready numbers and "Thêm" are drawn only once a product is chosen**
  (2026-12-30).
- **A place is chosen on the map, and it wins over the address's words** (2026-12-31): "Ghim trên bản đồ" stands under an
  address box, empty or not; taken beside an empty one, the address is written for it, and written anew for another
  place while not one letter of it is changed. The place stays over any change of the
  words (a saved pin says so), an emptied address beside it holds the save, and no "+ Đường dẫn Google Maps" is offered beside it.
- **Or a place comes from a delivery photo** (`placeFromPhoto`, section 7): an address nobody has pinned or linked takes the
  point of the driver's first good delivery photo, and the customer's page says where it came from (section 4.4). The pencil
  moves it and "Bỏ ghim" takes it off, after which the next good photo may set it. Unlike a place a person chose, it goes
  with the words it was taken for: words changed on the customer's page leave the address unpinned, with no sentence, and
  the next good photo of the new words may set it; the old words typed back bring it back.
- **The pin's window says how sure the lookup is** (2026-12-28), what it found standing in grey under its search box, which is
  searched at Enter or its press alone. The house number found, or a pasted link or two numbers that hold their place: "Kéo
  bản đồ để ghim đúng cửa.", "Dùng vị trí này" open. The street alone: "Chỉ tìm thấy đường, chưa thấy số nhà. Kéo bản đồ đến
  đúng cửa.". Nothing: "Không tìm thấy địa chỉ này. Kéo bản đồ đến đúng nơi.". No address: "Kéo bản đồ đến đúng nơi.". In the
  last three the press waits until the map is moved. A short link says that it holds no place. A Google Maps link pasted under
  the address pins the address typed.
- **A box of a list on a phone is pressed and opens a bottom sheet** headed by the box's label (`PickBox`, `PicksBox`,
  `RecordPicker`, drawn by `ui/src/parts/PickSheet.tsx`; 2026-12-28: "on mobile, I think it's more user-friendly to use
  drawer as selector"). The box looks as before, its ✕ emptying it without opening, and says its label and its value. The
  chosen row is tinted and in view. **One choice: a press on a row is the whole answer.** Several: ticks, sent at "Xong"
  alone. ✕, a press outside and a pull down change nothing. **A search stands only past 8 choices and is never focused by
  the app:** the keyboard opens when the person presses it, the rows and the foot staying above it. The first 50 rows are
  drawn, then "Xem thêm". **A customer's picker looks in the name and the phone alone, never the code or the address,
  here and in the typed box from 768** (the human, 2027-01-01). **A new order's customers open on the five of the newest
  orders** (2026-12-31), under "Gần đây", the chosen customer above them where it is none of the five, the others at "Xem thêm" under them; the search finds
  everybody. With no order held by the device, or 8 customers or fewer, the list is whole. The row that adds stays at the sheet's foot, naming the typed words. A carrier's name is chosen
  from those used before, "Tên khác" turning the sheet into one box; with none used before it is a box to type in. Words
  of one's own (a field of kind words) are typed. From 768 the boxes are Mantine's.
- **The label sits above its box,** dark and semibold; a hint sits under the box only where it is a must (rule 4). An error stands
  under its box with an icon, in red, and replaces nothing; it goes as soon as the box is typed in. A box on a computer's settings page is the width of what it holds, never page wide; a phone's forms are full width. A switch has its
  sentence beside it; one at its row's end, its words before it, wears a box's label's weight (2026-12-30). An input's text is large enough that a phone does not zoom the page on focus.
- **The save bar** (`ui/src/components/organisms/SaveBar.tsx`) appears at the first change and stays at the foot, above a phone's
  bar: "N thay đổi chưa lưu", "Hoàn tác", "Lưu thay đổi". No page explains it in advance. A computer's bar starts at the side
  menu's edge, its buttons at the end. A settings page gives a number only where each change is one box or one tick (a
  one-switch page, languages, branding, the ticks page); where the bar would count sections it says that there are changes. A
  record's bar counts its changed boxes, and gives no number where a whole set (a person's rights, a customer's other places)
  changed.
- **A box that comes back holding a wrong value says so as the form opens.**
- **A dialog's or page form's foot** is "Hủy" then the main act, at the end. On a phone a window's are full width, the main
  act first; a page's foot is `PageFoot`'s two halves, the main act at the right.
  A record's save bar may keep its buttons at the width of their words on a phone (held for the partners). The sort page's
  foot is an exception: it stays at the screen's foot at every width, since a long day's end is out of view, and on a phone
  "Hoàn tác" at the left and "Lưu" at the right share one row (`PageFoot`, `pinned`).
  A window's foot stays in view at every width while its form scrolls.
- **A form is closed while its photos are being sent** (2026-12-30): from the press until the save ends, where it has photos to
  send, every box, picker, ✕ and paste is off and faded, so nothing typed is dropped; a send that fails opens it with all of it. A save
  with no photo to send leaves it open.
- **A form says its own refusals under its boxes**; the browser's own bubble is never shown (`noValidate`).
- **A code is a box like the name** (2026-12-15): whoever may edit may change it in the same save; a code already taken is said at
  its box with whose it is.
- **A field a person may not change** is drawn disabled, without its hint, the label staying.
- **After a save** (a new order's too: "Đã tạo đơn.", or "Đã lưu đơn hàng." for a draft, on the order's page until its next version) the page says so once (`ui/src/components/organisms/SaveMessage.tsx`) and stays where it was. If someone else
  saved first, a warning offers their version ("Tải thông tin mới nhất"); nothing is overwritten.
- **A phone number** has one box for bare digits and one part to read, 0912-345-678; the call is a phone's alone.

[Editing a person at 1280](../../walk/specs/piece-2.spec.ts-snapshots/staff-37-editing-vi-1280-full-linux.png),
[768](../../walk/specs/piece-2.spec.ts-snapshots/staff-37-editing-vi-768-full-linux.png),
[390](../../walk/specs/piece-2.spec.ts-snapshots/staff-37-editing-vi-390-full-linux.png);
[the save bar at 1280](../../walk/specs/piece-1.spec.ts-snapshots/24-save-bar-vi-1280-chromium-linux.png),
[390](../../walk/specs/piece-1.spec.ts-snapshots/24-save-bar-vi-390-chromium-linux.png);
[a conflict at 1280](../../walk/specs/lists.spec.ts-snapshots/lists-15-customer-conflict-vi-1280-lists-full-linux.png);
[a new order at 1280](../../walk/specs/orders.spec.ts-snapshots/orders-2-new-vi-1280-orders-full-linux.png) and
[390](../../walk/specs/orders.spec.ts-snapshots/orders-2-new-vi-390-orders-full-linux.png).

### 4.6 A settings section

[The settings list at 390](../../walk/specs/piece-1.spec.ts-snapshots/23-settings-list-vi-390-chromium-linux.png);
[office settings at 390](../../walk/specs/piece-2.spec.ts-snapshots/office-5-settings-vi-390-full-linux.png) (the 1280 bases still draw the landing as cards: a departure, D4 of the drift list).

- **The landing** ("Cài đặt", `ui/src/pages/client/SettingsPage.tsx`) is a menu list: plain grouped rows, each with an icon, a title
  and, only where there is a value to say, a grey line of what it holds ("Đang bật"), an arrow at the end. The rows are what the company's `SettingsShown` shows
  (section 7), grouped by `ui/src/settingsGroups.ts`. A menu row's grey line wraps to two lines at most, ending in "…"; its icon
  and arrow keep their size.
- **A settings list** (the landing, the operator's company page and its ticks page) is one column of plain rows at most
  `WIDTHS.column` wide, a hairline under every row from 768; its **group heads are small grey capitals** (`TYPE.groupLabel`) at
  every width, a block's head on its own line above its groups. Where the page's own width holds two columns and a gap (a
  computer), the groups go two to a line, each whole in its own column (`ui/src/components/atoms/GroupColumns.tsx`), never a row
  alone beside an empty half (2026-12-22, `settings-balance`: "maybe 2 columns is better, too many white space on the right
  (PC)").
- **A setting's page** is a way back ("‹ Cài đặt"), a title, then a section's head in its own column beside its content from
  1280 (`SettingsSection`); below that the label above the box. Boxes are the width of what they hold; no framed panels (the operator console's forms included; their frames go when the held staff boxes are released); a switch
  sits at its row's end beside its sentence; a tick sits near its name, but a list of settings may put it at the row's end, as a switch; "Chọn ảnh" at the end of its row; "Xóa logo" is a red word.
  A page keeps what a person typed while a save bar is up; one save bar, the same as a record's, for all its sections: no section
  draws a save button of its own. A row or option never saved is removed at once, with no question.
- **The console's page of a company** draws what the company's own page draws; beside each step and colour it shows the settings file's
  code too, for whoever writes the file; a company's screen shows no code.
- **On a phone a settings page folds its sections** (decided 2026-12-23; `SettingsSection`'s `fold`): closed as the page opens, each
  with a grey line that names only what its section holds, drawn only where there is a value to say. A row's own form (a department's or a position's rights, a custom field) opens as a full-screen
  step with "Xong" fixed at its foot, above what scrolls (`OpenableRow`), which closes it and saves nothing by itself. From 768 both stay in place. A custom field's name has its own line on a phone, its kind and its tick under it.
- **A live preview** sits beside its form at 1280 and folds into a drawer ("Xem trước", its words kept, never a bare eye icon) on
  a phone. A preview that says it holds unsaved changes draws every part from the draft, the generated icons too. On a tablet a preview that is not the form's own folds as on a phone or sits beside the form; the first box starts near the title.
- **A window opened from a line is titled with what tells that line from its neighbours.**
- **A map of statuses** (the flow page: one card a kind, steps numbered from 1, a badge and the button each step wears) shows the
  button in the company's colour per step. A side step is drawn a step in from the path. Where the goods are counted, the page says
  so: the count's words in a frame beside that step, and under each of the two steps after it "Đơn có sản phẩm: bấm “…”" (their own
  buttons stay, for an order with no products). A step's sheet holds its name, its button, its colour and its icon (the design's
  twelve by name, and "Không có" where the step draws none of credo's by itself), then how the step is gone by under a closed fold
  "Cách đi" (ticks: a side step, orders given from this step alone, what is not delivered comes back here, and goods counted at this
  step). The count's tick stands on every step of the shop's own path; where no side step comes right after it with another step
  after that, it is closed with one sentence of what it needs; ticked, a box "Tên nút kiểm hàng" set in under it holds the company's
  own words (`countAct`), said by the press, the count's window, the history and "… lại". A press that would take the count (a
  removal, "Lên", "Xuống", the side step's tick) says so before it is made. At "Đã giao" a box for the name of an order delivered in
  part, with that name's colour and icon while it holds one. At the step "the goods left", under the switch that records it, a tick:
  the driver takes the goods before reporting (`left.first`), gone with the step.
- **A new settings group** is an entry of `SHOWN_GROUPS` in `shared/src/config.ts`, a row of `ui/src/settingsGroups.ts` and a tick on
  the operator's ticks page; a new company's root sees Branding alone (`STARTING_SHOWN`).
- **A list a company writes** (its reasons, `ReasonSettings` in `ui/src/parts/ReasonSettings.tsx`) is a box a line with its
  remove beside it and the add under them, gone at the most the list holds. It opens on the list in force, credo's where the
  company saved none; an empty box is left out at the save, and two alike are refused at the box.
- **A setting that removes stock** removes it from every screen (section 7).

### 4.7 A confirm and an act that takes away

[Deleting a person at 1280](../../walk/specs/piece-2.spec.ts-snapshots/staff-44-delete-vi-1280-full-linux.png),
[390](../../walk/specs/piece-2.spec.ts-snapshots/staff-44-delete-vi-390-full-linux.png);
[a customer's at 1280](../../walk/specs/lists.spec.ts-snapshots/lists-23-customer-delete-asked-vi-1280-lists-full-linux.png);
[an order's confirm at 1280](../../walk/specs/orders.spec.ts-snapshots/orders-3-confirm-vi-1280-orders-full-linux.png).

| Step                            | How it looks                                                                                                                                                                                            |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The act that opens the question | red words in the danger zone or "⋯", never a filled button; a company's step colour may dress it                                                                                                        |
| The question                    | a dialog from 768 and a sheet on a phone (`ui/src/components/organisms/Dialog.tsx`): the kind's icon on the title row, "Khóa tài khoản?", the record's name and code, one line each of what will happen |
| The last press                  | a filled red button that repeats the act ("Khóa tài khoản", "Xóa nhân viên"), above "Hủy" in a sheet                                                                                                    |
| What cannot be undone           | says so once, in the dialog, or on the act's own page where it has one; the person's delete also asks for the code to be typed (a full screen on a phone, since a box is typed in)                      |

A milder way out is named where there is one ("Nếu chỉ cần chặn đăng nhập, hãy khóa tài khoản"). An act that cannot run now is
drawn disabled with its reason beside it. Deleting a saved thing is red; removing a line from the form being edited is a plain
button. A company's removal is a page of its own, a red notice and a typed code. The question is asked once.

A window with no box to type in opens on its main act where leaving it loses work.
A step that cannot be undone and takes nothing away ("Xác nhận đã giao") is asked first; its last press is the act's own, not red.

### 4.8 States

| When            | The screen shows                                                                                                                                                                                                                                                                             | Part                                        |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Loading         | what the device already has, at once; a spinner only when it has nothing                                                                                                                                                                                                                     | `ui/src/components/organisms/PageState.tsx` |
| Failed to load  | one line and "Thử lại"; a list already on screen stays                                                                                                                                                                                                                                       | `PageState`, `FormMessage`                  |
| Nothing yet     | centred: a round mark, a bold title ("Chưa có nhân viên nào"), a grey line only where there is something to say, one full-width add button; on a phone the title row and its "+" stay, from 768 the centred add is the one add                                                               | `PageState`                                 |
| Nothing matches | centred: "Không tìm thấy “…”", the act that fits what narrowed: "Bỏ tìm kiếm" for a search alone, "Bỏ lọc" for filters (never the status); a record found only on the other status side is offered ("Xem nhân viên đã khóa"); an empty status side with nothing narrowing is the title alone | `PageState`                                 |
| Not allowed     | an act the person has no right to is not drawn; a page the person may not open is `PageState` `forbidden`, "Không có quyền truy cập"; a person with no right at all sees "Chưa có trang khả dụng"                                                                                            | `PageState`                                 |
| Saving          | the pressed button waits; it cannot be pressed twice                                                                                                                                                                                                                                         | `ActionButton`                              |
| An old copy     | the list stays, the icon is the age (the words from a minute old); "Không thể kiểm tra; đang hiển thị bản đã lưu." in red when a check fails                                                                                                                                                 | `ui/src/parts/CopyAge.tsx`                  |
| A newer version | an offer in the page's flow, or a warning fixed at the top edge, each with its reload act                                                                                                                                                                                                    | `NewVersion`                                |

A page that holds nothing yet ("Sắp ra mắt") needs its title alone; the round mark, the grey line and the button are the
nothing-yet state of a list that holds no record. A phone's states are listed in full; **the tablet's and
the computer's nothing-matches is a departure until the phone's form is drawn there** (departures list, held for the partners).

An empty tab, day or range is a centred state too. A list read by weeks says since which day where nothing matches ("Không tìm
thấy từ {{day}}."). A save that fails or is refused is said where the person can see it: the
message is brought into view, on a page as in a window. A message that tells a person to copy or pick something shows that thing.

**A photo's square says one of six things** (2026-12-30; two more 2027-01-02): being made small ("Đang xử lý ảnh"); its
address being read ("Đang tải ảnh"); not read or not loaded, a grey picture mark, with "Không tải được ảnh." and "Thử lại"
once under the squares; past the time the company keeps photos ("Ảnh quá hạn lưu"); not in the store ("Không có ảnh");
not arrived ("Ảnh chưa gửi xong"), only where the addresses were read, and under them the way on where neither the server
nor this device has it. **"Too old" is the server's answer, never the phone's clock, and such a photo is given no address;
"Không có ảnh" is said only where the store answers that it has none** (a 404, asked once after the picture did not draw):
no network, a late address or a refusal stays "Không tải được ảnh.". A photo drawn alone or in a grid (`ProofList`) says
the same.

**How fresh the data is.** A list people open all day (staff, customers, products) is kept on the device: it is drawn at once
with a quiet check beside it, the rows change in place, and nothing refreshes under a person's hands while editing. **For a new
feature decide one thing:** a list the size of a company's staff, read all day, is kept and checked; one that grows without end
(orders) is read a part at a time, by week. How it works inside is in [`docs/memo/ui.md`](../memo/ui.md).

### 4.9 Menus, sheets and popovers

- **"⋯"** (`ui/src/components/atoms/ActionMenu.tsx`) holds two or more acts, the dangerous last in red; a popover from 768, a sheet
  on a phone. From 768 one act is its own button; on a phone's record page "⋯" holds it even where alone (section 4.4).
- **A drop-down's list** never makes the page wider than the screen.
- **A list or popover opened inside a window** stands above the window's title and foot. **A picture opened in a window** fills
  the window's width.
- **A sheet's acts** stay at its foot; what it holds scrolls above them.
- **A short choice or a confirm on a phone is a bottom sheet** sized to what it holds, with a grab handle and a title (`MenuSheet`,
  `PickerSheet`); a dialog with a box to type in fills the screen.
- **A choice from a list on a phone is a bottom sheet, never a drop-down** (2026-12-28: "can we have a wrapper too";
  section 4.5). A sheet opens with no box focused: no keyboard until a press ("don't display the keyboard right away,
  disturbing").
- **A popover** opens under its button, ending at the button's end (`ButtonPopover`); a tooltip shows only where a pointer hovers
  and the width is not a phone's.
- **An icon alone** only where everyone reads it (add, edit, back, close, search, more, copy the link, clear); any other act keeps
  its words ("Xem trước" keeps them on a phone). The same act is icon-only at every width or none. Refresh stays a lone icon from 768.
- **A camera** is a full screen: the live picture whole, one line, one round button; the picture taken is then shown whole, to
  be used or taken again, before the page holds it (`CameraView`).

### 4.10 A role's screen on the move (the driver)

[Today's deliveries at 1280](../../walk/specs/driver.spec.ts-snapshots/driver-1-today-vi-1280-driver-full-linux.png),
[390](../../walk/specs/driver.spec.ts-snapshots/driver-1-today-vi-390-driver-full-linux.png);
[one delivery at 768](../../walk/specs/driver.spec.ts-snapshots/driver-2-request-vi-768-driver-full-linux.png),
[390](../../walk/specs/driver.spec.ts-snapshots/driver-2-request-vi-390-driver-full-linux.png);
[the day's delivery notes at 1280](../../walk/specs/reconcile.spec.ts-snapshots/reconcile-1-requests-vi-1280-reconcile-full-linux.png).

**A driver's screen holds only what the delivery in hand needs:** who, where, what to say to them, how much, what goods, and
never the order's note (the human, 2026-12-26: "Driver should only see what really mater to them, no irrelevant information
here (they drive the motobike on the road, not in the office, things must quick and exact)").

A role whose work is on the move (a driver) has its own home and its own bar, built from the same parts and drawn at 390 first,
the tablet and the computer only wider. It is the model of section 3.1: one delivery is one screen, its one press fixed at the
foot. Money is shown only to a person whose right allows it. The back square stands beside the foot's press in every state of a
note, a held photo's too. A row that wraps never starts its next line with the dot.

- **The list** (`ui/src/pages/client/MyDeliveriesPage.tsx`): a tab for each waiting step of the company's line, then "Đã giao"
  and "Đã hủy" (every cancelled note of the driver's, whoever cancelled it), a tally on a phone (section 3.1). A waiting tab's notes are cards by day, a late group in red (the one
  exception to "a list is never bordered cards", section 4.1). **A control with nothing to narrow is not drawn:** "Lọc" only
  where the tab holds a note or a filter is set, "Chỉ gấp" only where a note is urgent or it is on (2026-12-26). A phone's filter
  is a sheet of radios. The home marks every late delivery, the rows under the big card too.
- **Where the driver takes the goods first** (the line's `left.first`, off; 2026-12-31), what they hold and what is still at
  the shop are never mixed. The tabs are the waiting steps' and "Đã giao"; the cancelled of the last seven days are its last
  card, with their reasons, not in its count. At the step before the goods leave each card has a tick of its own, a finger's
  size, beside the part that opens the note; one note waiting alone is ticked as the list is first read, never again. One
  press, "<the step's button> · n phiếu", stands over the company's bar, which stays; the notes are written one by one, a note
  cancelled or changed said by its number while the next goes on, and no answer stops there with the rest still ticked. A card
  on its way ends with "Gọi khách" and "Bản đồ", outside its link. A cancelled note the driver did not end themselves stands
  over the waiting tabs until its page is opened on that device (`ui/src/parts/TakeNotes.tsx`). On the note, nothing is
  reported before the goods are taken: the foot is that press alone, held photos or not; then the outlined red "Không giao
  được" beside the filled press, and over a held photo "Xong, đã giao" alone. The reasons open in the page under a head that
  folds them again.
- **A sorted day's stops wear their numbers** and "Đã xếp lúc"; a note with no location counts and is last. The driver moves
  none.
- **The company's own values** of the note stand under the memo for the driver, name over value with no section's name,
  only those held (4.4).
- **A delivery** (`ui/src/pages/client/MyDeliveryPage.tsx`): the customer's card (its letters are the first letter of each of the
  last two words of the name before its first comma; of the whole name where nothing stands before it), the memo for the driver,
  the amount to collect large, the goods (a picked line's table under it, 4.4), and a **fixed foot** with the one main press ("Chụp ảnh giao hàng", or the company's
  own step before it) beside the back square. A delivery that cannot be made is an outlined red fold, not a main press: the
  company's reasons, then "Lý do khác" with its box (question 6 of 1.1).
- **A cancelled note says its status and why, and nothing more** (the human, 2026-12-26: "plz just show / - status /
  - reason"): its badge and, where a reason was given, one box, "Lý do: …". The status is said once, by the badge; the
    day under the head reads "Phiếu ngày …", no day still to come. A delivered note's head line says when it was delivered, in place of its day, as the office's does. No sentence says who
    cancelled, and none tells the driver what to do (question 2 of 1.1).
- **A photo can still be taken after the report** (2026-12-26; question 5 of 1.1). The photos held as "Báo không giao được" is
  pressed go with it; a cancelled note's foot is "Chụp ảnh", then "Chụp thêm", up to the most a note holds, each sent as "Dùng
  ảnh" is pressed. A delivered note takes its driver's photos the same way until that day is closed for them, its press quiet
  beside the back square (nothing is left to do, so no filled press); once closed it offers none and its foot is the way back
  to the list. The office reads them all in the note's tab "Ảnh", on a note it marked delivered too.
- **A note changed since its driver last opened it says "Vừa đổi"** (2026-12-30), where the company marks it: on the list and
  the home beside its other marks; on the note's page, and its quick view from 768, beside the day where the day changed and
  beside the goods where they did (lines, or what the customer sent where there are none). It is a mark in an information's
  blue, no sentence and no press. Opening the note is seeing it, on that device alone; the mark stays until the page or view
  is left. A waiting note alone, never once the driver has set off, and never on an office screen.
- **No photo is lost** (2026-12-26). A photo is kept on the device, for this company and person, until it is sent or removed
  (a sign-out and seven days let it go). A held photo is counted with the ones already sent. A report that did not go is
  said as not reported, before anything about its photos. One not sent on a note that no longer waits stays in view over the foot, "Chưa gửi
  {{n}} ảnh", with "Gửi lại"; the driver's list marks its note "Chưa gửi ảnh". A refusal says its own reason (the day is closed,
  the most is reached); the network is named only where no answer came. A photo that did not load says "Không tải được ảnh."
  with "Thử lại". The camera asks for "hàng đã giao", but for "hàng" alone on a cancelled note.

## 5. The look, as meanings

A screen never names a colour, a size or a gap: it names a meaning, and a part turns the meaning into a value. `literals.test.ts`
holds the part that code can hold (no hex or rgb outside `ui/src/design-system/`, no numbered shade, no number in `fw=` or
`fz=`, no palette name in `c=`; `Intl.` only in `ui/src/day.ts`, `ui/src/number.ts` and `ui/src/order.ts`).

**Every colour is made from the company's one colour** by the rules of `ui/src/design-system/brandPalette.ts`, so a company's
colour changes them all. **Fixed colours are named sets only:** a step's (`shared/src/status-colours.ts`'s `STATUS_COLOURS`),
a note's mark (`ui/src/design-system/tokens.ts`'s `NOTE_MARKS`), the photo's stamp, and the warning dot's orange and the white
on a tip. The greys the driver's, the day close's and the order's screens still type are an open question, not yet
answered: whether they join the sets or go.

| Meaning          | Where it is used                                                                                                                                                                                                      |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Brand            | the main act (unless its step has a colour of its own), the open tab, a link, the focused box, a set filter's tint, the lone "+"                                                                                      |
| Danger           | the words that open a dangerous act (unless its step has a colour of its own), the last red press, an error, the danger zone, "Gấp". Red words on white are one lighter red, the danger's shade 6; on a pink ground (a badge, a tag, a notice, the danger zone's card) they keep the dark one (2027-01-02) |
| Success, warning | a state's badge, a save that worked, a notice before something changes; "Quá hạn" is warning                                                                                                                          |
| A department     | a person's circle (one letter, white on it) and the department's name, the same colour everywhere; one of the palette's slots stored on the department, the server's; none: a white circle in a dashed ring           |
| A company's step | one of a fixed set of colours by name (`FLOW_COLOURS` in [`shared/src/flow-config.ts`](../../shared/src/flow-config.ts)), for its badge and for the button that reaches it; a step with none keeps its stage's colour |
| Grey             | secondary words, empty values, lines, anything locked or off (a locked person: a pale circle with a padlock)                                                                                                          |

- **Badges.** There is no solid badge for a state. A badge is a light ground with dark words of the same colour, in plain case at
  every width (`StatusBadge`; `Tag`). A status badge has no edge and no icon: a step's icon is its button's (2026-12-31). A value chosen from a list (a contract type) is a `ValueBadge`: the brand's one light tone,
  the same for every value. A state tag shows only for the exception. The `NoteMark` flag (a solid pill with an icon) is not a
  state: it flags an urgent or a late record and stands in no badge's place.
- **Text.** One typeface, Be Vietnam Pro, bundled; the styles are the type table `TYPE` in `ui/src/design-system/tokens.ts` (a list's title, a page's
  title, a state's or a sheet's title, a row's name, a value, a row's grey line, a badge, a group label). A group head's and a
  settings list's heads are small grey capitals (a home block's head is none of these: a heading in sentence case, semibold and
  dark, and its counts plain bold figures at the row's end, the urgent in danger's ink and the late in warning's, 2026-12-31); **a record's card titles and field labels at 768 and 1280 are also small
  capitals today, and are held for the partners** (decided 2026-12-22; the departure list keeps it); **on an order's and a
  delivery note's card they stay** (the human, 2026-12-28: "no need to copy, but plz keep the style"). **A text size is in rem and grows with "Cỡ chữ", and a height that holds text grows by `--credo-scale`**; `ui/src/design-system/literals.test.ts` holds it (no `fs-` token in px, `components/` read as screens are). Muted words are one caption
  part (`Caption`), and no `c="dimmed"` stands in a screen (decided 2026-12-22).
- **Space and lines.** Gaps, the page's side, a card's inside, corners and shadows are named in `tokens.ts` (`SPACING`, `RADII`,
  `WIDTHS`, `TOKENS`); rows are parted by one thin grey line; one line stands between two things and none around nothing; a card at a door (sign-in, sign-up, waiting) uses one alignment; shadows belong to what floats (a dialog, a menu, the save bar),
  never to a card. `Stack`, `Group` and `SimpleGrid` with a named gap (`xs` to `xl`) are allowed in a screen (decided 2026-12-22). A number, a colour, a weight or a `style={{}}` is a look and belongs in a part.
- **Pictures and icons.** Only a person has a picture: a round photo, or one letter on their department's colour. Every other
  record starts with its name. Icons come from one set, at the sizes `ICON_SIZES` names, one size step larger on a phone and
  scaling with "Cỡ chữ" (`PHONE_ICON_SIZES`). A password's act draws a key; the padlock is locking's alone (2026-12-05). Presses are at least the touch size below 1200, a checkbox or a switch with its
  label counted as one press.
- **Buttons** come from `ActionButton` by meaning: a `meaning` prop: main (filled, the company's colour), another (default look), `plain`, quiet (subtle),
  danger (red filled), quiet danger (red subtle); `GUIDELINE.buttons` maps the looks a screen still draws to a meaning. A button's
  words fit one line; a quick act under a person's head whose decided words are long may take two, the icons level (2026-12-24).
- **A stranger to the page** (a camera, a map) is a part too.

![Customers' delete asked on a phone](../../walk/specs/lists.spec.ts-snapshots/lists-23-customer-delete-asked-vi-390-lists-full-linux.png)

**Paper** (the delivery slip, `SlipPaper`) is black on white in points, so "Cỡ chữ" does not move it: the total and the signatures
never part, a number or a phone never breaks.

## 6. The words

A screen holds no sentence: it writes `t('group.key')` and both dictionaries hold the key at the same path.

- **The shortest that a Vietnamese speaker would say.** A button is the act's verb, with its object only where two things could be
  meant ("Thêm nhân viên"), never "Xác nhận" or "này". Nothing the screen already shows; no word for an act an icon says;
  one name a thing (`ui/src/i18n/terms.ts`, `TERMS`: "vị trí", not "chức vụ"; "khóa", not "cho nghỉ"; "xóa" only for deleting;
  "Hủy"; "Khu vực nguy hiểm"; staff are sent "thông tin đăng nhập", never a "lời mời"). The `TERMS` page wins over a mock's word.
  A press is named by its button's words.
- **A missing value is words**, never a gap: "Chưa có phòng ban".
- **A sentence is true of the record it stands on, in every way the record can have come to be so** (question 2 of 1.1), and
  it reads as a person would say it: where a natural sentence does not come, a plain general word is right ("Đã cập nhật"; the
  human, 2026-12-26: "plz just mention: updated or some general term is enough here").
- **A state is said only where exceptional.** An explanation only where needed, then short; an irreversible warning once, in the
  act's dialog or on its own page.
- **Both dictionaries.** `ui/src/i18n/en.ts` and `ui/src/i18n/vi.ts` have the same keys; a Vietnamese value is never left the
  same as the English one except the listed names; a missing key shows as itself. Add the English key, the Vietnamese at the same
  path, then use it; if the word names a thing in `TERMS`, use its one name, and add a `TERMS` line when a thing is named two ways.
- **Never a formatter in a screen.** Numbers (`ui/src/number.ts`: 1.250.000 in Vietnamese, 1,250,000 in English; money in dong),
  days (`ui/src/day.ts`: 14/02/2022 in the screen's language, the whole date wherever a screen names a day, today and yesterday
  by their word before it) and phones (0903-111-001) have one home each.
  A person types plain digits; the app groups them.
- **The tests that hold them:** `ui/src/i18n/i18n.test.ts` (same keys; no Vietnamese left the same as the English),
  `ui/src/i18n/terms.test.ts` (no variant of a `TERMS` entry left outside its exceptions), `ui/src/i18n/words.test.tsx` (each door
  draws exactly its dictionary's keys), `scripts/src/words.test.ts` (the partners' word-list round trip; runs when the app's words
  move) and `visual/src/terms.test.ts` (the walks page's own Vietnamese against `TERMS`). The words review's criteria are
  the words criteria page on the `orchestrator` branch.

## 7. What a company's settings change on a screen

**Every kind of business is a company's settings and records, never a screen or a branch** (code rule C32 in
[code](code.md#rules-the-human-gave)). No code in `ui/src` reads which kind or which client a company is. A company's kind is an
entry of `shared/src/demo-kinds.ts`, written by `pnpm seed --kind`, and nothing in `ui/` reads it. **A need the settings cannot say
yet is a general feature: a company's setting, off by default, that a kind's entry turns on, so every other company sees what it
saw.** A screen therefore reads a setting through its part; it never asks "is this a trade" or "is this a client".

| A setting (its home)                                                                                                                                 | What a screen shows or hides                                                                                                                                                     | The part that reads it                                                |
| ---------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| The company's name, colour, a white header or menu, an icon strip (`shared/src/config.ts`)                                                           | the frame, the doors, every tint and main button                                                                                                                                 | `ui/src/design-system/brandPalette.ts`, `ui/src/frame/Shell.tsx`      |
| Languages and the default one                                                                                                                        | the language row, every dictionary key, number and day formats                                                                                                                   | `ui/src/useClientBoot.ts`                                             |
| Prices required or optional (`prices`)                                                                                                               | whether a price box is required, the first-choice ask; money shows where a price is typed and a sum only where every line is known; the person's right still decides who sees it | `ui/src/parts/PricesAsk.tsx`, `ui/src/sees.ts`                        |
| Stock on or off (`stock`)                                                                                                                            | the product tick, the stock column, a product's figures, an order line's goods                                                                                                   | `ui/src/parts/ProductStock.tsx`, `ui/src/parts/KindSheet.tsx`         |
| The orders' rows say the goods (`rowGoods`) | a phone's and a tablet's order row adds the pieces, the products, the delivery day and why a note was cancelled; a computer's table adds "Sản phẩm" | `ui/src/orderGoods.ts` |
| Reconciling on or off (`reconcile`)                                                                                                                  | the close of a driver's day and the closed days                                                                                                                                  | `ui/src/pages/client/DriverDayPage.tsx`                               |
| The company's reasons (`failReasons`, `cancelReasons`; none saved: credo's three; a saved line that is credo's own is read in the reader's language) | the choices under the driver's "Không giao được" and in the office's cancel of a note and of an order, each ending in "Lý do khác"                                               | `deliveryReasons` and `orderReasons` in `ui/src/parts/OrderParts.tsx` |
| Which settings groups the company is shown (`shared/src/settings-shown.ts`)                                                                          | the landing's rows and each group's page                                                                                                                                         | `ui/src/companySections.ts`, `ui/src/settingsGroups.ts`               |
| The order's and the delivery's steps as one line (`shared/src/line.ts`, `shared/src/flow-setting.ts`)                                                | status badges everywhere, an order's step buttons, the step's colour and icon, the day's delivery notes; a side step, the one step an order is given from, where the rest of a part goes and how it reads, each off | `StatusBadge`, `MoveRow`, `ui/src/parts/FlowView.tsx`                 |
| The staff setup (departments, positions, which personal items, its own fields)                                                                       | the staff list's columns, a person's page, the quick view, the add dialog, the import                                                                                            | `ui/src/sees.ts`, `ui/src/parts/staffTable.tsx`                       |
| A company's own fields on customers and products (`shared/src/extra.ts`)                                                                             | list columns, the record's section, forms, the import                                                                                                                            | `ui/src/listFields.ts`, `ui/src/listColumns.ts`                       |
| A company's own fields of orders and of delivery notes                                                                                               | the order's form, page and quick view; the note's pages and quick views, the driver's too; the give's window                                                                     | `ui/src/parts/RecordOwn.tsx`, `ui/src/parts/NoteOwn.tsx`              |
| Codes' format (prefix and digits per kind of record)                                                                                                 | how a code reads, in the settings and on every screen                                                                                                                            | `ui/src/parts/DocumentSetupPage.tsx`                                  |
| The shop's place (`shopPlace`) and the sorting right                                                                                                 | "Xếp thứ tự giao" and the right's tick; with no place, no automatic order                                                                                                        | `ui/src/pages/client/DeliverySortPage.tsx`                            |
| A place from a delivery photo (`placeFromPhoto`), off, and only beside `shopPlace` (2026-12-31) | the tick under Delivery notes, drawn once the shop's place is set; "Vị trí lấy từ ảnh giao hàng." under an address so pinned; off, no report writes a place | `ui/src/parts/OrderRulesSettings.tsx`, `ui/src/parts/PhotoPlaceLine.tsx` |
| Order rules (`owedLate`, `repackOnCorrect`, `usualPlaces`), each off                                                                                 | late with no driver; a correction goes back to the first step; a customer's usual delivery address                                                                               | `ui/src/parts/OrderRulesSettings.tsx`                                 |
| Memos on an order (`orderMemos`), off (2026-12-31)                                                                                                   | a tab "Nội bộ" on an order's page (on a phone its one other tab, "Thông tin" beside it) and a section of its quick view; the box only while ticked                                                                                                                    | `ui/src/parts/OrderMemos.tsx`                                            |
| A walk-in buyer with no name (`walkInNoName`), off (2027-01-01) | the name is not asked where a phone is given; the order reads "Khách lẻ · " and the phone; off, the name is asked and the server refuses one without | `ui/src/parts/OrderForm.tsx` |
| A new order set to deliver tomorrow (`deliverTomorrow`), off (2026-12-30)                                                                            | a new order's and a copy's form opens with the planned day on tomorrow, and "Chưa hẹn" is offered for the delivery day; never a draft, a correction or a kept order; the filled day alone is no typed work                        | `ui/src/parts/useTypedOrder.ts`                                       |
| A customer's last order offered again (`orderAgain`), off (2027-01-02) | the line "Sao chép đơn trước" on a new order; a copy opens at the products where the day is filled; the old note waits for "Dùng lại"; off, no line, a copy opens at step 1 with its note; on a phone's home "Sao chép đơn" beside "Tạo đơn", off, "Tạo đơn hàng" alone | `ui/src/parts/LastOrder.tsx`, `ui/src/parts/useCopyActs.tsx`, `ui/src/parts/CopyFromHome.tsx` |
| Orders with no products (`orderByMessage`), off (2026-12-30)                                                                                          | the box of what the customer sent, open over the products (no switch: an order with no product and a word or a photo is sent as one with none, 2026-12-31), and that content wherever the products are read; an order that holds one is read with the setting off too | `ui/src/parts/OrderMessage.tsx`                                       |
| What the customer sent said in place of typed (`speakMessage`), off, and only where `orderByMessage` is on (2026-12-31) | the tick under Orders; on a phone a microphone at the end of the box, which opens the full screen of the driver's reason, line breaks kept and the words added to the box's own; the box still takes typing and a long-press paste; from 768, and off, no microphone | `ui/src/parts/SpokenInput.tsx`, `ui/src/parts/OrderMessageBoxes.tsx` |
| Goods counted at a step (the line's `count`), none (2027-01-02) | "Kiểm hàng", or the company's own words (`countAct`), in place of the moves to the next step and the side step after it, the count's window, the shortage on the order and its row, the answers; the tick in the step's sheet (4.6); none, no new press, word or row | `ui/src/parts/GoodsCount.tsx`, `ui/src/parts/useCountActs.ts` |
| A driver who takes the goods first (the line's `left.first`), off (2026-12-31) | the driver's ticks, press and tabs, "Gọi khách" on a card on its way, the cancelled note told, the note's foot (4.10); the tick in the step's sheet (4.6) | `shared/src/line.ts`, `ui/src/driverTabs.ts` |
| A mark on a changed note (`changedMark`), off (2026-12-30) | the driver's "Vừa đổi" on their list and home, and on the note beside the day or the goods that changed | `ui/src/useChanged.ts` |
| How long delivery and order photos are kept (`photoYears`), for ever (2027-01-02) | a section "Thời gian lưu ảnh" under Delivery notes, "Giữ mãi" or 1, 2, 3 or 5 years, a shorter time saying what it deletes; an older photo reads "Ảnh quá hạn lưu"; none saved, no photo is hidden | `ui/src/parts/PhotoYearsSettings.tsx`, `ui/src/parts/usePicture.ts` |
| Ready quantities (`quantityPicks`), none saved                                                                                                       | the presses under the line in hand                                                                                                                                               | `ui/src/parts/QuantityBox.tsx`                                        |
| A product's own field picked on the order (`pickedOnOrder`)                                                                                          | a card a product with its table of boxes in a new order's and a draft's form, the same table in a window on a correction and a give; the line's picks on the order and the note, as a table (4.4)                                     | `ui/src/parts/PickTable.tsx`                                           |
| Changing a note's driver (`changeDriver`), off                                                                                                       | the driver's pencil and the day's press on a driver's card                                                                                                                       | `ui/src/pages/client/DeliveryPage.tsx`                                |
| Paper slips (`deliverySlip`), off                                                                                                                    | "In phiếu" on a note and a driver's card                                                                                                                                         | `ui/src/parts/SlipPaper.tsx`                                          |
| A customer follows their orders by a private link (`customerTracking`), off (2026-12-30) | "Gửi link theo dõi" on a customer's page for who may edit customers and see orders, its window, the phone on the customer's page `/track`; off, no press anywhere and no link opens | `ui/src/parts/TrackLinkDialog.tsx` |
| Rights (department, position, person, in three layers)                                                                                               | which acts a screen offers; the guard is the server's, never the screen's                                                                                                        | `ui/src/sees.ts`                                                      |

**A setting that removes a whole kind of figure removes it from every screen.** Stock does (`stockKept` in `ui/src/page.ts`: the
product tick, the stock column, an order line's goods). The price setting only decides whether a price is required
(`pricesRequired`); money shows where it was typed (the human, 2026-12-20: "some tenant don't want to share pricing
information… easy to use config so they can disable pricing management right the first time"). A company's own value is a record's `extra`, never a column added to the code.
**The baseline is every setting at its default** (a price, stock or reconciling that was never chosen counts as on; a new company starts with stock and reconciling off); a setting moved from its default adds or removes what it names, and nothing else moves. **Where config cannot say a need at all, the tier above holds: that client's own page, at the human's call (C32); ask the human, never branch.**

**How a screen reads them.** Settings reach a screen as `PageProps` (`ui/src/page.ts`), built by `ui/src/ClientApp.tsx` and
`ui/src/useClientBoot.ts`; the readers are `pricesOn`, `stockOn` and `reconcileOn` in `shared/src/config.ts`. A right is `can(page.user, '<area>.<right>')` from
`shared/src/permissions.ts`, with the helpers of `ui/src/sees.ts`. A step's word, colour and icon come from `useStatusWords` in
`ui/src/flow.ts`. Data is read through `useCopy` and `useLoad` (`ui/src/copies.ts`, `ui/src/queries.ts`), never a call of a screen's own.

**A new kind of record** is an entry of `LISTS` when it fits the list and record pages (`ListPage`, `KindRecords`, `KindSheet`,
`RecordPage`, `ui/src/listSheet.ts`), and has its own pages only when it does not. **A new place** is a `nav.ts` entry (`guard`,
`record`); the phone's bar holds home and three, the rest go to "Khác".

A company's words (a step's name, a department, a position) are read at every call and never frozen at load. A company's step
colours and a company's codes are settings with a part each.

**The demo's in-browser fake server** (`ui/src/fake.ts`) is the seed's stand-in and counts as the seed under C32 (the human, 2026-12-23). **No
setting turns off a phone's create and edit:** the rights hide the acts (decided 2026-12-22).

## 8. Building or changing a screen

1. **Write who reads it and what they do next,** on a phone first, then on a computer. That decides the layout, not the fields.
   Say which settings of a company's might change it (section 7) and name no kind or client.
2. **Answer the six questions of 1.1 in the plan,** before any code: the longest data it must hold, each sentence with the fact
   it reads, the one place of each fact, the sister screens, what follows each act, the lists that are a company's.
3. **Choose the first view (section 3.1):** the name, the code and the one or two facts that identify a record; everything else
   is a fold, a tab or a sheet.
4. **Build in this order, each from the parts named above, phone first** (2026-12-22): the list (4.1) with its filters (4.2);
   the quick view (4.3) where the list draws one; the record's page (4.4); add and edit (4.5); the take-away act and its confirm
   (4.7); the empty and failed states (4.8). Start a list from the gallery's "The list page" and a record from its "The record
   page" (`ui/src/design-system/entries.tsx`). A page made only for a computer (the import) is the one exception.
5. **Where no part fits, decide on your recommendation** (2026-12-26: "just fix, don't ask me yes or no"). It becomes a part, its gallery entry and its row in `GUIDELINE`, in that order, then the
   screen draws it. Run `ui/src/design-system/Gallery.entries.test.tsx`.
6. **Words** (section 6) as the screen is built, never after: both dictionaries, then `i18n.test.ts` and `terms.test.ts`.
7. **The checks the code can hold:** `literals.test.ts` (no style in a screen), the part's own test, `guideline.test.ts`, the
   screen's test at full coverage of its changed functions and branches, and the walk for the three widths.

**Ready when seen,** in a picture and not only in the code:

- **at 390, 768 and 1280,** in Vietnamese and in English, and at 390 by rule 10: one screen as it opens, about two with one
  fold or tab open;
- **with a company's own longest data** (question 1 of 1.1), with no record, one record and many;
- **in every state the record can be in,** each state's words read against question 2: waiting, done, cancelled with a reason
  and with none, and whatever a person can still do there (question 5);
- **beside its sister screens** (questions 3 and 4): the same thing looks the same on each;
- **with nothing matching,** a failed load and a failed save;
- **at the largest text size** ("Rất lớn"), nothing cut, the way back still there;
- **as a person who may only read** (the acts that need a right are not drawn);
- **as a company with every setting at its default, and as one with each moved from its default**, the two baselines of section 7;
- no screen scrolls sideways; no press under the touch size below 1200; a width turned mid-edit loses nothing.

## 9. Where the legacy app differs and credo's way stands

Each row is credo's way, with the date it was decided where there is one; a row with no date is credo's current way, kept until the human decides otherwise.

- **A phone creates and edits** (decided 2026-12-22: no setting). The legacy's pictures show no add and no "Sửa" on a phone's list or record (one list, the
  delivery requests, keeps a "+"); credo's phone has full-screen forms and staged pages (current way).
- **A tablet has its own layout** (a closed side menu, framed rows). The legacy's 768 is **its phone's layout stretched to the
  width** (a bar of five icons at the foot, a bordered card a record, the filter as a bottom drawer); its computer shell starts
  near 1025. Credo's break is 1200 and the width reacts to a resize (2026-12-02); the legacy decided at load.
- **A quick view has no take-away act** (2026-12-13); the legacy's wide drawer holds "Sửa" and "Xóa".
- **A whole record is edited at once with one save bar and its count;** the legacy edits per field (a small pencil beside a
  value) or per card, with a toast and no count. Credo took the pencil for the one value that is changed by itself (2026-12-26,
  section 4.5), and nothing else of it.
- **No hint by default** (2026-12-20); the legacy writes help text under many boxes.
- **No "⋯" or row button in the legacy's list; credo has both** where two acts or more (round 5, 2026-12-05); the legacy's
  orders table ends each row with one small icon, its other lists with none.
- **Thin lines between rows; no zebra** (round 5); plain rows on a phone, not a card a row.
- **An empty state has a round mark, a title, a sentence and an act** (2026-12-11); the legacy's is one dim line with no act
  ("Không tìm thấy …"), its table's headings and its bar staying above it and a small orange filter-off icon the only way out.
- **One word a thing** (`TERMS`); the legacy has several for one state.
- **Danger by the company's step colour with the last press red** (2026-12-19); the legacy's follows the action (orange, green,
  red): a pink card of outlined acts on a customer and a product, a row of every act under the title on an order and a delivery
  note, and a question of one sentence with a filled button in the act's colour, never a typed code.
- **No solid status badges** (2026-12-11); the legacy's status is filled.
- **The age is a quiet check once a minute, words only past a minute** (2026-12-17); the legacy shows "N phút trước" with a refresh button.
- **A record's code can be changed** by whoever edits the record (2026-12-15); the legacy's cannot after creation.
- **Not adopted:** no search box under a few rows, and no pager under 100 rows (the legacy's two small rules): credo keeps the
  search always and pages at its own size.
- **Short pages on a phone** (2026-12-22). The legacy's phone list runs as one long page with no pager, and its record page folds;
  credo pages a list by `PAGE_SIZE`, or cuts it by its day or range (orders and delivery notes), and holds rule 10 where a page is read.
- **A "Khác" page** is the phone's, with a profile first (2026-12-22); the legacy's "More" is the fifth icon of a bar that has
  icons and no words, where credo's keeps its words (section 4.9).
- **A phone's and a tablet's list** is, in the legacy, one bordered card a record with a label before each value and no pager;
  credo's is plain rows with one grey line and a pager or "Xem thêm" (section 4.1). The legacy's table has zebra rows, and its
  filter bar is one line only from its computer width, with a drawer and "Áp dụng" below it (credo's "Xem N …", section 4.2).
- **An order's and a delivery note's page from 768 keep the legacy's style** (2026-12-28, section 4.4): one row of acts, one
  framed card of small capitals over values, the tabs under it. Not taken: solid badges, a typewriter face for a number,
  "Hành động khả dụng", "Quay lại", a pink ground for an urgent record, a dash for an empty value.
- **A record's page** on a phone and a tablet agrees with credo in folded sections, no app bar and the status acts at the page's foot; it puts
  a floating dock with a camera button beside it, where credo has a top row and a foot, and on a computer shows the created and
  updated times in the head, which credo's does not.

## 10. Open points

1. The greys the driver's, the day close's and the order's screens still type (section 5): whether they join the named sets
   of fixed colours or go. Recommended: they join, each named for what it means, so no screen types a grey.
2. A fold that holds one short value (a customer's phone, a product's stock, an order's carrier): section 4.4 lets it stand, its
   line drawn only while folded (2026-12-07), yet a person presses to read what the line said. Recommended: such a value is a
   plain field, and a fold is kept for what its line cannot hold (a long note, several values).

A difference or a gap nobody has decided is written here with a recommendation, and is **not a rule** until the human answers;
the answer then moves into the section it touches.

Revised 2026-12-24, the human's words "yes to both, as recommended" to the week's review: a code or number is never broken (R27); a cancel drops what was typed (R16); the user menu's pages need no way back from 768 (R34); the driver's list is the exception to no bordered cards (R30); a tablet's framed rows count as a table (R31); a flag stays on its row in its own group (R32); a chosen chip's dot is ringed (R35); the console's lists are named for side views (R41); one named way back on a finished page (R44); the call stays on the number's line while folded (R36); nothing opens over a window's title (R26); a settings grey line only where there is a value, naming only its section (R40); a settings tick may end its row (R37); no framed panels on the console's forms (R38); "Xong" fixed at a step's foot (R42); a title alone for "coming soon" (R39); the driver's home marks late rows (R33); one line between two things (R25); one alignment at a door (R43); fixed colours are named sets (R10); a text size grows with "Cỡ chữ" (R11).

Revised 2026-12-26, the human's words "plz recheck again the list of fixes today, and update the UI guideline to prevent similar mistake in future sessions": the page is the one a screen is judged by (the head, section 2); the six questions (1.1); a fold gives more than the page says and tabs stand in one row (3.1); the customer's card, an order's page, a note's "Ảnh" and "Lịch sử" and its cancelled box (4.4); a list a company writes (4.6); the driver's tally, a cancelled note, a photo after the report (4.10); a sentence true of its record (6); the reasons as a setting (7); section 8 asks the six questions and a picture. Taken in from the `ui-fix` skill, where alone they stood: the search by syllable, the pull while editing, the filter's none choice and other side, the title under the way back, the head's badges, the rights read first, a button's one line, the key.

Revised 2027-01-01, the human's words "yes" to the partner's ask that an order's next button move to the foot of the phone's page: a record's way back and "⋯" stay on top and its next act stays at the foot, in place of the floating dock (sections 3.1 and 4.4).

Revised 2027-01-01, the human's words "keep internal note , but still keep a tab for internal discussion too" and "yes, thank you": an order's page on a phone is one page, "Nội bộ" its one other tab and "Lịch sử" in "⋯" (rule 10, sections 3.1, 4.4, 7).
