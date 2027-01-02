import {
  HEADER_WASHES,
  ICON_SIZES,
  MENU_WASHES,
  ON_BRAND,
  RADII,
  ROLES,
  SIZES,
  SPACING,
  TOKENS,
  TONES,
  TYPE,
  WEIGHTS,
  WIDTHS,
} from './tokens';

/**
 * What holds a rule: the file of a check that goes red when it is broken, or a person's review.
 * A check is the repository path of its file, which `guideline.test.ts` reads.
 */
export type HeldBy = { check: string } | 'review';

/**
 * Whether the app follows a rule today: `yes`, or the open item that moves the screens that do not.
 */
export type Followed = 'yes' | { item: number };

/** One rule: what it says, why, what holds it, and whether the app follows it yet. */
export type Rule = {
  says: string;
  why: string;
  heldBy: HeldBy;
  followed: Followed;
};

/** The charter: the guideline's first page, which a coder reads before any rule. */
export type Charter = {
  /** What the guideline is for, in the human's words. */
  goal: string;
  /** What credo is, so a choice fits the product and not one trade. */
  credo: string;
  /** The two readers of the guideline and what each does with it. */
  readers: { reader: string; does: string }[];
  /** Where each reader looks for a choice, by what is needed, in the order to look. */
  lookHere: { need: string; where: string }[];
  /** The rules that hold for every screen and every part. */
  rules: Rule[];
};

/** Every colour role a screen reads: the roles, the text on the client's colour, the washes. */
export type RoleName =
  | keyof typeof ROLES
  | (typeof ON_BRAND)[number]
  | keyof typeof HEADER_WASHES
  | keyof typeof MENU_WASHES;

/** The shadows a screen draws: Mantine's `lg` and `xl`; the frame draws none. */
export type ShadowName = 'lg' | 'xl';

/** The kinds of value a screen writes as text, each with its one place. */
export type FormatName = 'money' | 'date' | 'time';

/** The states a note stands beside: the note is drawn at the top of that state of the values page. */
export type NoteAbout = 'tones' | 'styles' | 'widths' | 'icons' | 'formats';

/**
 * The values page, the design-system coder's reference: what each value is for, one line each. A
 * value of a table is typed over its table's keys, so one with no line is a type error; the shadows
 * and the formats have no table of their own, so their names are written here.
 */
export type Values = {
  roles: Record<RoleName, string>;
  styles: Record<keyof typeof TYPE, string>;
  weights: Record<keyof typeof WEIGHTS, string>;
  sizes: Record<keyof typeof SIZES, string>;
  tones: Record<keyof typeof TONES, string>;
  spacing: Record<keyof typeof SPACING, string>;
  widths: Record<keyof typeof WIDTHS, string>;
  icons: Record<keyof typeof ICON_SIZES, string>;
  corners: Record<keyof typeof RADII, string>;
  shadows: Record<ShadowName, string>;
  formats: Record<FormatName, string>;
  /** What a coder reads first in a state, where a rule or a name is not yet followed. */
  notes: { about: NoteAbout; text: string }[];
};

/** The theme's tables, by name: what a part may decide from. */
type Tables = {
  TONES: typeof TONES;
  TYPE: typeof TYPE;
  WEIGHTS: typeof WEIGHTS;
  SIZES: typeof SIZES;
  SPACING: typeof SPACING;
  WIDTHS: typeof WIDTHS;
  ICON_SIZES: typeof ICON_SIZES;
  RADII: typeof RADII;
  ROLES: typeof ROLES;
  TOKENS: typeof TOKENS;
};

/** One key of one of the theme's tables: a key that is not there is a type error. */
type ThemeKey = { [T in keyof Tables]: { table: T; key: keyof Tables[T] } }[keyof Tables];

/** What a screen passes a part: its words or its act (`content`), or what it means (`meaning`), never a style. */
type Take = { prop: string; is: 'content' | 'meaning'; line: string };

/** What a part decides, in words, and the theme keys it reads to decide it. */
type Decision = { what: string; from: ThemeKey[] };

/** One kind or state of a part, as its entry draws it: the tone it wears and the role it speaks. */
export type PartState = {
  name: string;
  tone?: keyof typeof TONES;
  /** The look a button of this meaning is drawn in: filled, the default look, subtle (a quiet danger's red words too), or red filled. */
  look?: 'filled' | 'default' | 'subtle' | 'red';
  role?: 'alert' | 'status' | 'note';
  line: string;
};

/**
 * One part's contract, the data its entry draws: what a screen gives it, what it decides from the
 * theme, the rule it serves, what holds it, and whether it is built (`followed` naming the open
 * item that builds a part to come).
 */
export type Contract = {
  /** The name of the part's entry in the gallery. */
  part: string;
  takes: Take[];
  decides: Decision[];
  /** What the part fixes in its own code and no table holds: its spoken role, its place. */
  fixes: string[];
  states: PartState[];
  /** The opening words of the charter's rule it serves. */
  serves: string;
  heldBy: HeldBy;
  followed: Followed;
  /** Set on a built part the screens already draw, which they do not all follow yet. */
  used?: true;
};

/** What a screen asks of a button: the main action of the page, another, a quiet one, a danger. */
type ButtonMeaning = 'main' | 'other' | 'quiet' | 'danger';

/**
 * The looks the screens draw a `Button` in today (its variant, `red` where its colour is red), and
 * the meaning each becomes when the screens move to `ActionButton`: red stays only on a danger,
 * and a danger is only a delete's last step, so a red outline or red subtle button becomes another
 * meaning.
 */
export type DrawnButtons = Record<
  'filled' | 'filled red' | 'default' | 'default red' | 'subtle' | 'subtle red' | 'outline red',
  ButtonMeaning
>;

/**
 * The design guideline, as text a coder or an agent reads from the top: the gallery draws it, the
 * typecheck holds its shape, so a rule that does not say what holds it is a type error. A choice a
 * screen's coder meets that is not here is asked, and its answer is written here as a rule.
 */
export const GUIDELINE: {
  charter: Charter;
  values: Values;
  contracts: Contract[];
  buttons: DrawnButtons;
} = {
  charter: {
    goal: 'Decide the design once, so whoever codes a screen makes as few look-and-feel choices as possible, and the app stays consistent anyway.',
    credo:
      'Credo is one platform that many small and medium companies in Vietnam share, its modules added over time. It is not one trade’s app: a choice fits any of them, and a company’s own colour, name and logo are what differ.',
    readers: [
      {
        reader: 'A screen’s coder',
        does: 'Picks parts and passes them content and meaning (a main action, a danger), never a colour, a size, a gap or a weight. A choice no part offers is asked, then written here as a rule or as a part.',
      },
      {
        reader: 'A design-system coder',
        does: 'Owns each part’s look, read from the theme, and changes it when it needs changing. A new part matches the existing ones, and the gallery is the check. The values and their use lines below are this coder’s reference. Takes the feedback of product owners, sales or the human, in their own words, and turns it into a change of a part or a rule.',
      },
    ],
    lookHere: [
      {
        need: 'A screen’s coder: a piece to build a screen from',
        where: 'A part, in Atoms, Molecules or Organisms.',
      },
      {
        need: 'A screen’s coder: how a page is laid out',
        where: 'The page base, in the Pages group: the frame, then a page drawn from parts only.',
      },
      {
        need: 'A screen’s coder: what a screen says or offers',
        where:
          'The part’s contract, in the panel beside its entry: what a screen gives it and what it decides. A rule that holds for every screen is in the rules below.',
      },
      {
        need: 'The human or a partner: how a screen looks',
        where:
          'Pages, under Kinds of page: each page in its states, a phone’s among them. The colour theme and the sample language are picked in the top bar.',
      },
      {
        need: 'A design-system coder: a colour, a text style, a gap, a width, an icon size or a corner',
        where:
          'A value and its use line, in Foundations. A screen’s coder does not pick these: the part does.',
      },
      {
        need: 'Anything else',
        where:
          'Nowhere else: another screen of the app or the legacy app is not a source, since each may be one of the choices still to be made.',
      },
    ],
    rules: [
      {
        says: 'A choice this guideline does not make is asked, never guessed, and its answer is written here as a rule the first time.',
        why: 'A guess becomes a second way, and the app stops looking like one app.',
        heldBy: 'review',
        followed: 'yes',
      },
      {
        says: 'A screen picks parts, never a style: it passes a part content and meaning (a main action, a danger), and never a colour, a size, a gap or a weight.',
        why: 'A look written in a screen is one more place to change and one more way to differ; in a part it changes once, and the design-system coder keeps the new look matching the old.',
        heldBy: 'review',
        followed: { item: 651 },
      },
      {
        says: 'A part’s look (a tone, a variant, which of today’s looks becomes which meaning) is the design-system coder’s to decide and keep consistent, never asked of a person outside it; feedback on the look comes from product owners, sales or the human in their own words, and the design-system coder turns it into a change of a part or a rule.',
        why: 'The people who see the app say what they see and want, not which variant draws it; a look chosen by many hands is a second way, and the design-system coder is the one who keeps the app one app.',
        heldBy: 'review',
        followed: 'yes',
      },
      {
        says: 'On a phone’s title row the page’s one main act is its icon in the brand’s colour (IconAction’s `accent`), never a filled button.',
        why: 'The row stays one line of 44 px, and the page has one main act, which the brand’s colour marks.',
        heldBy: { check: 'ui/src/components/atoms/IconAction.test.tsx' },
        followed: 'yes',
      },
      {
        says: 'A kind of page (a list, a detail, a form) is written when its first page is built, from the page base’s slots, and a person looks at it before a second page of that kind is built.',
        why: 'A kind guessed before any page needs it is a second way; one drawn from a real first page, judged once, is the pattern the next pages copy.',
        heldBy: 'review',
        followed: 'yes',
      },
      {
        says: 'A screen writes no numbered shade of a palette and no palette’s name (`c="red"`, `color: "green"`, `--mantine-color-orange`); a colour is a meaning from `TONES`; text on the client’s colour comes from the on-brand values, never from a white written in the screen. Mantine’s own slots (`--mantine-color-body`, `-text`, `-default-border`, `-default-hover`) and an avatar’s `color="initials"` are allowed.',
        why: 'The client’s colour changes every shade, so a shade written in a screen reads on one colour and fails on another.',
        heldBy: { check: 'ui/src/design-system/literals.test.ts' },
        followed: 'yes',
      },
      {
        says: 'A part’s text takes a style of the type table, never a number for a weight or a size, and a screen’s running text is the theme’s body; the weights and sizes of their own tables are the design-system coder’s, and the values page says what each is for.',
        why: 'A style named once changes once, and a number written in a screen cannot be found again.',
        heldBy: { check: 'ui/src/design-system/literals.test.ts' },
        followed: 'yes',
      },
      {
        says: 'A page has one main action, drawn as the filled button, and any other act is the other or the quiet one; a danger is red only at the last step of a delete: an act on one record, as switching a person off, is confirmed in a dialog over its page, and what changes a company for good keeps a page of its own (open item 306). A step’s button, the filled one included, and the opening press of a take-away may wear the colour the company picked for it (one of the thirteen step colours); the page still has one filled button, a button with none picked looks as it always did, and a take-away’s question and its last press stay as they are.',
        why: 'Two filled buttons ask the person to choose between equals, and a red button before the last step cries danger where there is none; the person finds the next step by its look. A record’s act is asked where the record is, and what cannot be undone for a whole company is asked where nothing else is.',
        heldBy: 'review',
        followed: 'yes',
      },
      {
        says: 'The act that opens the confirm of a delete (a menu’s item, a sheet’s foot) wears the danger tone in its words and is never filled; the red button is the confirm’s own last press. Red words on white are the danger’s one lighter red (shade 6); on a pink ground they keep the dark one.',
        why: 'The opening act warns without shouting, so the one filled red button a person meets is the one that cannot be taken back.',
        heldBy: { check: 'ui/src/components/atoms/ActionMenu.test.tsx' },
        followed: 'yes',
      },
      {
        says: 'A part sits in a level and imports only from the levels below it, never from its own level, with two exceptions the lint names: an atom may draw `Tooltip` and `BottomSheet` (the act sheet is drawn in the bottom sheet’s frame), and every component imports its own stylesheet alone, never a sibling’s. An organism is a block of a page, whatever it holds; below that the content test stands: an atom holds no other part of ours (but those two), a molecule holds at least one atom of ours. A part that holds only Mantine’s pieces is an atom. A page’s whole frame (the door’s) is a template, and `DoorPage` is the doors’ template, filed as an organism.',
        why: 'The levels keep a part’s weight in view, and a part that reaches upward, or sideways, cannot be used on its own. One test, by what a part contains, puts parts of the same shape at the same level whoever builds them.',
        heldBy: { check: 'eslint.config.js' },
        followed: 'yes',
      },
      {
        says: 'A molecule holds at least one atom of ours; today’s ones that hold none (`ChoiceCard`, `FormMessage`, `NumberingFields`, `SectionTitle`) are named in the check and move to atoms when next touched.',
        why: 'The level test is only a rule if a check can read it, and a molecule with no atom is an atom filed higher.',
        heldBy: { check: 'ui/src/design-system/Gallery.entries.test.tsx' },
        followed: 'yes',
      },
      {
        says: '`ui/src/parts/` holds a piece that knows a record, a server call or a screen’s own words, drawn by a screen and mounted by no route; it never imports `pages/`. A piece that only draws a look, whatever its use count, is a component with its gallery entry. A module with no screen in it goes to the top level.',
        why: 'Without the line, parts of one shape went to different homes by each coder’s guess; what knows the app stays out of the design system, and what only looks goes in.',
        heldBy: { check: 'eslint.config.js' },
        followed: 'yes',
      },
      {
        says: 'Every look a screen needs is a part in the gallery first, with its entry, even at its first use, and the screen draws that part; it never copies another screen’s drawing. A part that is not a look (it decides nothing of Mantine’s) is not made one.',
        why: 'The human’s answer of 2026-11-29: a part made at its first use cost one deletion in eight hours, while a page built under the rule of three was copied from another screen and drifted. The rule of three is dropped.',
        heldBy: 'review',
        followed: { item: 704 },
      },
      {
        says: 'The app is light only, whatever the device asks.',
        why: 'The human’s answer: the legacy is light only, and a second set of values is not worth carrying yet.',
        heldBy: { check: 'ui/src/frame/Providers.test.tsx' },
        followed: 'yes',
      },
    ],
  },
  values: {
    roles: {
      surface: 'The ground of a page and of a card.',
      'surface-sunken':
        'A ground one step below the page: a table’s header, a field’s well, a quiet panel.',
      text: 'Body text and headings on a surface: a near-black at the company’s hue.',
      'text-muted':
        'Text one step softer than body: a hint, a note, a label that should not compete.',
      border: 'A hairline inside one surface: a card’s edge, a divider, a table’s rule.',
      'border-strong':
        'A line that must be seen: a field’s edge, the divide between two blocks of a page.',
      'hover-ink':
        'A faint dark wash over any ground under the pointer: a row or a link that can be pressed.',
      'brand-text':
        'The client’s colour as text on white: a name that is also a link, the current marker; darker where the colour is too pale to read.',
      'brand-tint':
        'The palest wash of the client’s colour: a row under the pointer, a quiet highlight.',
      'brand-tint-strong':
        'One step stronger than brand-tint: a selected row, a chip standing on a tint.',
      'brand-line': 'A hairline in the client’s colour: the edge of a highlighted block.',
      'on-brand-tint':
        'Text on brand-tint and brand-tint-strong: the company’s colour where it reads there, else darkened until it does.',
      tip: 'The ground of a small hint that floats over the page, as the side strip’s tip.',
      'on-tip': 'Text on tip.',
      'warning-text':
        'Text that warns, in the warning colour made from the company’s, dark enough to read on white.',
      'warning-dot':
        'A small dot in one fixed orange, the same for every company’s colour, bright enough to read as orange and not brown: where a value differs from the one above it.',
      'on-filled': 'Text and icons on a button filled with the client’s colour.',
      'on-header': 'Text and icons on the header, which wears the client’s colour.',
      'on-menu': 'Text and icons on the side menu’s ground.',
      'header-hover': 'The wash on a header item under the pointer.',
      'header-chip': 'The wash behind a small chip in the header, as the language chip.',
      'header-badge': 'The wash behind a count or a mark in the header.',
      'language-edge': 'The edge of the language chip.',
      'language-picked': 'The wash on the language chosen.',
      'menu-hover': 'The wash on a menu item under the pointer.',
      'menu-current': 'The wash on the menu item of the page the person is on.',
    },
    styles: {
      pageTitle: 'The title of a page, once a page: a level-2 heading.',
      listTitle:
        'The title of a list on a phone, in its title row: a level-2 heading at `TYPE.listTitle`’s size, semibold, so the page keeps one title and a list reads as a top-level screen.',
      stateTitle:
        'The title of a phone’s empty or no-match state: a level-2 heading at `TYPE.stateTitle`’s size, semibold.',
      filterButton:
        'The words of the filter button on a phone: semibold, at `TYPE.filterButton`’s size.',
      groupLabel:
        'A group’s header in a phone’s list ("KHO · 2"): semibold, in capitals, spaced, in muted text.',
      rowTitle:
        'The title of a folded section on a record page on a phone: semibold, dark, in sentence case, with a grey line under it of what it holds.',
      sectionLabel: 'The title of a block inside a page: small capitals, semibold and wide.',
      fieldLabel: 'The name of a field or of a fact: small capitals, spaced, in grey.',
      fieldLabelPhone: 'The name of a field on a phone: sentence case, in grey.',
      fieldValuePhone:
        'The value of a field on a phone: dark, the loudest word of an opened section.',
      body: 'Any running text and any value a person reads.',
      bodyStrong: 'A name or an amount that must stand out from the text around it.',
      caption: 'A note under or beside content: small and grey.',
      credential:
        'A value to copy in its card (a sign-in name, a made password, a link): semibold, drawn in the code face (`TOKENS.codeFace`).',
      confirmLine: 'A confirm’s sentence of what will happen: in the secondary text’s grey.',
    },
    weights: {
      label:
        'A small name beside a value: a fact’s name over its value, a count. `WEIGHTS.label`; a field’s own label takes the emphasis weight, and a field’s error, after its small alert icon, this one.',
      emphasis:
        'A name or an amount that must stand out from the text around it, and a small label that must be seen. `WEIGHTS.emphasis`.',
      title:
        'A heading: a page’s title and a block’s title, a touch tighter (`TOKENS.titleSpacing`). `WEIGHTS.title`.',
    },
    sizes: {
      chip: 'The language chip’s size in the header, which a screen’s prop and the frame’s stylesheet both draw. `SIZES.chip`.',
      avatarRow:
        'A person’s avatar in a table’s or a tablet row’s, beside their name. `SIZES.avatarRow`.',
      avatarList: 'A person’s avatar in a phone list’s row, beside their name. `SIZES.avatarList`.',
      avatarPage:
        'A person’s avatar on their own page, where it is the picture shown large. `SIZES.avatarPage`.',
      avatarPagePhone:
        'A person’s picture on their own page on a phone: a circle, at the left of their name. `SIZES.avatarPagePhone`.',
      avatarLetterPhone: 'The letter in that circle, semibold. `SIZES.avatarLetterPhone`.',
      avatarIconRow:
        'The person icon of a person not named yet in a table’s row, about half the circle. `SIZES.avatarIconRow`.',
      avatarIconList: 'The same in a phone list’s row. `SIZES.avatarIconList`.',
      avatarIconPage: 'The same on the person’s page. `SIZES.avatarIconPage`.',
      avatarIconPagePhone: 'The same on the person’s page on a phone. `SIZES.avatarIconPagePhone`.',
      dialogTile:
        'A confirm dialog’s tile, at the start of its title row, beside the title. `SIZES.dialogTile`.',
      dialogWide:
        'A wide dialog’s width from 768 (the logo window, whose preview stands beside its fields), never over the screen. `SIZES.dialogWide`.',
      searchLeast:
        'The least a list’s search box is drawn wide, so its hint reads and a row of many filters never squeezes it. `SIZES.searchLeast`.',
      field:
        'A field’s height, and a full-width button’s, on a phone (below 768 px), grown by the text size (a list’s search box keeps the press’s size, as the filter button beside it); from 768 px the press (`PRESS`) stands, and from 1200 px Mantine’s own. `SIZES.field`.',
      swatchPalette: 'A colour sample in a palette’s button, with its tick. `SIZES.swatchPalette`.',
      swatchTrigger: 'A colour sample in the colour picker’s trigger. `SIZES.swatchTrigger`.',
      swatchChoice:
        'A colour sample among the picker’s choices, with its tick. `SIZES.swatchChoice`.',
      swatchStep: 'A step’s number in its tint, grown by the text size. `SIZES.swatchStep`.',
      swatchTile: 'A picture’s mark drawn on the company’s colour. `SIZES.swatchTile`.',
      fileMark: 'The thumbnail of a picture in the settings file’s table. `SIZES.fileMark`.',
      notesDay: 'A day’s box in the notes card’s head, from 1280. `SIZES.notesDay`.',
      notesTotal: 'The notes card’s tablet row: the total’s column. `SIZES.notesTotal`.',
      notesState: 'The notes card’s tablet row: the state’s column. `SIZES.notesState`.',
      previewColumn:
        'The settings’ preview column beside a group’s form, from 45 rem. `SIZES.previewColumn`.',
      previewColumnWide: 'The same column from 60 rem. `SIZES.previewColumnWide`.',
      orderNameLeast:
        'The least an order line’s product name is drawn wide before it wraps. `SIZES.orderNameLeast`.',
      orderBadge:
        'The least width the status badge keeps beside the customer’s name on a phone’s order row. `SIZES.orderBadge`.',
      flowMain:
        'The flow editor’s first card’s basis, grown by the text size, so the cards stack when the row is narrower. `SIZES.flowMain`.',
      flowSide: 'The flow editor’s other cards’ basis, grown by the text size. `SIZES.flowSide`.',
      moneyCard: 'The money card of a day’s close, held in view from 768. `SIZES.moneyCard`.',
      driverPage:
        'The driver’s one delivery: its column and its head, at most. `SIZES.driverPage`.',
    },
    tones: {
      danger:
        'Something failed or will destroy: an error, a delete’s last step. Made from the company’s colour.',
      success:
        'Something worked: a saved, sent or finished message, a done status. Made from the company’s colour.',
      warning:
        'Something needs care before it goes on: a caution, a status that waits for the person. Made from the company’s colour.',
      info: 'Something to know with nothing to fix: a neutral note, a state that asks nothing. The greys, at the company’s hue.',
    },
    spacing: {
      xs: 'Between the parts of one small thing: an icon and its word, a header’s items, a field and the note under it.',
      sm: 'Between the fields or rows of one block that belong together: the fields of a form’s group, a list’s rows.',
      md: 'Between the contents of one card, and the padding of a card on a phone.',
      lg: 'Between the blocks of a page, and the padding of a section card.',
      xl: 'Between the big parts of a long page, as the steps of a setup, and the padding of a centred card on a wide window.',
    },
    widths: {
      card: 'A card that stands alone in the middle of the window: the sign-in card, the loading page, the unknown-company page. `WIDTHS.card` at most, the whole width below it.',
      column:
        'A page that is one column of text and fields: the own-password page, a column of a settings list (the company page’s rows, the ticks, Cài đặt’s landing; two such columns side by side where the page holds them), a settings section’s body and the operator’s forms (the root’s password, a company’s delete, a new company, a move). `WIDTHS.column` at most.',
      field:
        'A field of a form of several, a day field too: the order’s driver and its send day; a lone box (the default language) and the settings file’s acts. `WIDTHS.field` at most.',
      amount: 'A field that holds an amount: the cash a driver takes in. `WIDTHS.amount` at most.',
      date: 'A field that holds a day and stands alone, outside a form of several: the deliveries’ day, a day shown on its own. `WIDTHS.date` at most.',
      quantity:
        'The box of a quantity on an order’s line, beside its own label. `WIDTHS.quantity`.',
      quantityPhone:
        'The same box on a phone, between its minus and plus; it narrows where the line would not fit. `WIDTHS.quantityPhone`.',
      digits:
        'A box for a few digits, beside another: the first setup’s staff-code number of digits. `WIDTHS.digits`.',
      colour:
        'A colour box with its swatch, beside its label: the logo maker’s colour. `WIDTHS.colour`.',
      table:
        'A table’s least width, in the list table part: below it the table scrolls sideways and its columns keep their room. `WIDTHS.table` at least.',
      cardTable:
        'A table’s least width where its card shares the row with another: the first setup’s departments, whose card inside is narrower than a table’s least with the side menu open. `WIDTHS.cardTable` at least.',
      sheet:
        'A record’s quick view drawn from the right over its list: the drawer’s width from 768, whatever it holds: `WIDTHS.sheet` or `TOKENS.sheetShare` of the screen’s width, the larger, never wider than the screen; a phone’s takes most of the height from the bottom instead.',
      reason:
        'The least width of a reason beside its act: the staff settings’ “still people” caption beside its button; below `WIDTHS.reason` it takes a line of its own.',
      popover:
        'A popover that opens under a button: the filter bar’s “More”, the columns’ choice, and a column’s menu. `WIDTHS.popover`.',
      popoverChoices:
        'A popover of choices named by records, whose names are long: the places of a delivery order. `WIDTHS.popoverChoices`, never wider than the page less its margins.',
      popoverTwo:
        'The filter bar’s “More” where it holds ranges of days: two columns, `WIDTHS.popoverTwo` at most and never wider than the page less its margins.',
      iconTab:
        'The browser-tab sample of the icon preview in the branding settings: the tab’s chip, the whole width below it. `WIDTHS.iconTab`.',
      iconHome:
        'The home-screen sample of the icon preview in the branding settings: the tile under which the company’s name is cut at one line. `WIDTHS.iconHome`.',
    },
    icons: {
      inline:
        'An icon beside a title or a back link: a section’s title tile, a page’s back arrow. `ICON_SIZES.inline`; on a phone `PHONE_ICON_SIZES.inline`.',
      field:
        'An icon in a search field or at the end of a row: a search field’s magnifier, a row’s arrow. `ICON_SIZES.field`; on a phone `PHONE_ICON_SIZES.field`.',
      button:
        'An icon on a button, in the left side of a form’s field (the sign-in fields’), and a header’s control. `ICON_SIZES.button`; on a phone `PHONE_ICON_SIZES.button`.',
      bar: 'The phone bar’s more mark, the one icon set on a bar below the page. `ICON_SIZES.bar`; on a phone `PHONE_ICON_SIZES.bar`, and the bottom bar’s own icons `PHONE_ICON_SIZES.tab`, grown by the text size’s scale while their words keep their size (`PHONE_ICON_SIZES`).',
      mark: 'The company’s mark on the header and the sign-in card, with a thin stroke. `ICON_SIZES.mark`.',
    },
    corners: {
      xs: 'Not drawn by a screen today: `RADII.xs`, for a mark of a few pixels.',
      sm: 'A small tile or a badge: a section title’s icon tile, a logo on the sign-in card, a status badge. `RADII.sm`.',
      md: 'The default: a card, a paper, a photo, a button and a field. `RADII.md`.',
      lg: 'Not drawn by a screen today: `RADII.lg`, which the frame’s own stylesheets write for one corner; they write a smaller corner three times, which no step here names; the account chip takes `md`, the default step above. A bottom sheet’s top corners are `TOKENS.sheetCorner`, a size of their own.',
      xl: 'A round pick: the colour swatches on the settings page. `RADII.xl`.',
    },
    shadows: {
      lg: 'A card that floats over a ground of its own: the sign-in card.',
      xl: 'A card that must lift off its page: the door card.',
    },
    formats: {
      money:
        'An amount in dong is written by `useMoney`, a price without its unit by `priceOf`, a plain number by `numberOf` and a number’s marks by `marksOf`, all in `ui/src/number.ts`, never by a formatter in a screen.',
      date: 'A day is written by `dayOf` for a saved time and `shownDay` for a day as `YYYY-MM-DD`, both in `ui/src/day.ts`, in the language shown.',
      time: 'A time of day is written by `timeOf` in `ui/src/day.ts`, to the second on 24 hours, in the language shown.',
    },
    notes: [
      {
        about: 'tones',
        text: 'A screen names a meaning (danger, success, warning, info), never a Mantine colour. A check refuses a palette’s name in a screen (`literals.test.ts`, case 1); a yellow has no meaning and is warning. Not yet: `dimmed` (about 50 uses) has no meaning of its own: muted words are `Caption`, and the screens move to it part by part (open item 651).',
      },
      {
        about: 'styles',
        text: 'A text takes a style of this table; a size or a weight on a Text is written only where no style fits, with a comment saying why. Not yet checked: review holds it, and about 17 Text lines set one with no comment (open item 651).',
      },
      {
        about: 'widths',
        text: 'A width is named by its use, never a number. Not yet: the screens write the numbers: 440 px is written 3 times, 420 and 240 twice, 560 and 320 once, and two more are in no list: 155 (a filter) and 200 (the search field’s least). The most common width of all, a table’s least, is in a list now: `TableScroll` writes the `table` width of 640, the design-system coder’s choice, and no screen writes one; open item 651 moves the rest.',
      },
      {
        about: 'icons',
        text: 'An icon size is named by where the icon sits, never a number. Not yet: the sign-in, the scan page, the gallery’s own samples and a few parts still write the size as a number; open item 651 moves them.',
      },
    ],
  },
  /**
   * Each part's contract, one row a part: a redraw of a contract edits its row here and nothing
   * else, since the gallery's entry draws the row and the tests read it.
   */
  contracts: [
    {
      part: 'FormMessage',
      takes: [
        {
          prop: 'kind',
          is: 'meaning',
          line: 'What the message is: error, warning, success, info, or saved (the one after a save).',
        },
        { prop: 'title', is: 'content', line: 'A line above its words, as a record’s code.' },
        {
          prop: 'standing',
          is: 'meaning',
          line: 'That it is a note the page read when it loaded, not the outcome of an act: spoken as a note.',
        },
        {
          prop: 'act',
          is: 'content',
          line: 'The act the message offers beside its words, an `ActionButton`: the part lays it out under the words.',
        },
        {
          prop: 'onClose',
          is: 'content',
          line: 'What the cross at its end does: the page stops drawing the message. Given none, no cross is drawn.',
        },
        {
          prop: 'children',
          is: 'content',
          line: 'Its words; one site still passes words and a read-only field (item 658).',
        },
        {
          prop: 'reveal',
          is: 'meaning',
          line: 'Whether it is brought into view as it appears: what a press came to may stand far from the press. A count of refused presses brings it again as it rises.',
        },
      ],
      decides: [
        {
          what: 'Its colour, from its kind: error red, warning orange, success and saved green, info gray.',
          from: [
            { table: 'TONES', key: 'danger' },
            { table: 'TONES', key: 'warning' },
            { table: 'TONES', key: 'success' },
            { table: 'TONES', key: 'info' },
          ],
        },
        { what: 'Its text, the theme’s body.', from: [{ table: 'TYPE', key: 'body' }] },
      ],
      fixes: [
        'Its spoken role: alert for an error or a warning (a conflict is a warning), status for the rest, note for a standing one.',
        'Its place: the whole width of the column it sits in, even a left-aligned one, no margin; where it sits, and the gap above it, are its column’s.',
      ],
      states: [
        { name: 'Error', tone: 'danger', role: 'alert', line: 'Something failed.' },
        {
          name: 'Warning',
          tone: 'warning',
          role: 'alert',
          line: 'Something needs care, as a conflict.',
        },
        { name: 'Success', tone: 'success', role: 'status', line: 'Something worked.' },
        { name: 'Info', tone: 'info', role: 'status', line: 'Something to know, nothing to fix.' },
        { name: 'Saved', tone: 'success', role: 'status', line: 'The message after a save.' },
        {
          name: 'Standing',
          tone: 'warning',
          role: 'note',
          line: 'A note the page read when it loaded, with the record’s code above its words.',
        },
        {
          name: 'With an act',
          tone: 'danger',
          role: 'alert',
          line: 'The words with an act under them, as a failed load’s retry.',
        },
        {
          name: 'With a cross',
          tone: 'success',
          role: 'status',
          line: 'The words with a cross at their end, which closes them: the notice of what a setup made.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/design-system/guideline.test.ts' },
      followed: { item: 651 },
      used: true,
    },
    {
      part: 'NumberingFields',
      takes: [
        {
          prop: 'value',
          is: 'content',
          line: 'The prefix and the digits as typed: both are text, read as a numbering only for the example.',
        },
        {
          prop: 'onChange',
          is: 'content',
          line: 'What a typed box does: the page keeps the new value.',
        },
        {
          prop: 'example',
          is: 'content',
          line: 'The whole example line for a numbering the back end would take, so each kind of code words its own.',
        },
        {
          prop: 'error',
          is: 'content',
          line: 'A refusal said under the prefix box, as one kind’s prefix being the other kind’s.',
        },
        {
          prop: 'refused',
          is: 'meaning',
          line: 'That a save was not sent for what these boxes hold: the wrong one is brought into view, again at each refused press.',
        },
      ],
      decides: [{ what: 'Its text, the theme’s body.', from: [{ table: 'TYPE', key: 'body' }] }],
      fixes: [
        'Its two boxes in one row that wraps, the prefix first; the digits box takes digits only to read.',
        'Its example line dimmed and small under the boxes, drawn only while the boxes hold a numbering the back end would take.',
      ],
      states: [
        { name: 'Numbering', line: 'The two boxes and the first code under them.' },
        { name: 'Not a numbering', line: 'The digits box holds 0: no example line is drawn.' },
        { name: 'Refused', line: 'A refusal under the prefix box.' },
        { name: 'On a phone', line: 'The boxes one under the other at a phone’s width.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/molecules/NumberingFields.test.tsx' },
      followed: 'yes',
    },
    {
      part: 'SaveMessage',
      takes: [
        {
          prop: 'outcome',
          is: 'meaning',
          line: 'What the last save of the record left: saved, failed, not allowed, refused by the server, met a newer record; none draws nothing.',
        },
        {
          prop: 'words',
          is: 'content',
          line: 'The words of each outcome, and of the conflict’s reload; a refusal with no words draws nothing.',
        },
        {
          prop: 'onReload',
          is: 'content',
          line: 'What the conflict’s reload does: the page reads the record again.',
        },
      ],
      decides: [],
      fixes: [
        'Each message is a `FormMessage`: saved in the saved kind, a failure, a refusal and a “not allowed” as errors, a conflict as a warning with its reload act.',
        'Where it sits is its column’s: the whole width, above the form.',
      ],
      states: [
        { name: 'Saved', line: 'The save is done.' },
        { name: 'Failed', line: 'The save failed; what was typed is kept.' },
        { name: 'Not allowed', line: 'The person may not save.' },
        { name: 'Refused', line: 'The server refused the values.' },
        { name: 'Changed by someone else', line: 'A newer record exists, with its reload act.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/organisms/SaveMessage.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'NewVersion',
      takes: [
        {
          prop: 'state',
          is: 'meaning',
          line: 'Which bar: the offer of a newer page, or the refusal of a save made on an old one.',
        },
        {
          prop: 'onReload',
          is: 'content',
          line: 'What the one button does: the page is read again.',
        },
      ],
      decides: [],
      fixes: [
        'Each bar is a `FormMessage` with the reload as its act: the offer an info note in the page’s flow, the refusal a warning fixed at the top edge above whatever is open.',
        'The words are the part’s own: what happened and what to press.',
      ],
      states: [
        { name: 'The offer', line: 'A newer page is served; no form is open.' },
        { name: 'The refusal', line: 'A save was turned away; what was typed is still there.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/organisms/NewVersion.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'PageState',
      takes: [
        {
          prop: 'state',
          is: 'meaning',
          line: 'Which state the page is in: loading, failed, forbidden, nothing, empty, or not found.',
        },
        {
          prop: 'title',
          is: 'content',
          line: 'The title of a state that has one: forbidden, nothing, empty or not found; a loading or a failed state draws none.',
        },
        {
          prop: 'onRetry',
          is: 'content',
          line: 'The act of a failed load’s retry; with none given, no retry is drawn.',
        },
        {
          prop: 'add',
          is: 'content',
          line: 'The act of an empty list’s add button, an `ActionButton` the screen passes, only where the page’s heading offers none; drawn in no other state.',
        },
        {
          prop: 'mark',
          is: 'content',
          line: 'The icon of the round pale mark (64) that begins the empty state of a list that has never had a record; drawn in no other state.',
        },
        {
          prop: 'children',
          is: 'content',
          line: 'Its words, as text and no more, where a state has any; a failed load, given none, says the dictionary’s own.',
        },
      ],
      decides: [
        { what: 'The title’s style.', from: [{ table: 'TYPE', key: 'pageTitle' }] },
        {
          what: 'The title’s style on a phone, in an empty or a nothing state.',
          from: [{ table: 'TYPE', key: 'stateTitle' }],
        },
        { what: 'The message’s style.', from: [{ table: 'TYPE', key: 'caption' }] },
        {
          what: 'The failed state’s colour, as the error message draws it.',
          from: [{ table: 'TONES', key: 'danger' }],
        },
        {
          what: 'The gap between its title, its message and its add.',
          from: [{ table: 'SPACING', key: 'xs' }],
        },
      ],
      fixes: [
        'Its loader and the loader’s spoken name, the dictionary’s loading words, and its least height while it loads, 240.',
        'Its failed message: an error message, the whole width of the column, over its retry.',
        'Its retry button: a default button under the failed message, left-aligned, with the dictionary’s retry words.',
        'Its spoken role: alert for a failed load, status for the rest, none while loading.',
        'Its look in an empty or a nothing state: centred, the title over its grey line, then its add; a no-match list is the grey line and its button alone. The others stay at the left.',
        'On a phone, in an empty or a nothing state: the block 48 above and below and 28 at the sides, the title in `TYPE.stateTitle` in the text’s ink (12 under the mark), its words 6 under it at 14 in grey, its acts 18 under them.',
      ],
      states: [
        { name: 'Loading', line: 'The page’s data is on its way.' },
        {
          name: 'Failed',
          tone: 'danger',
          role: 'alert',
          line: 'The data did not come; a retry follows.',
        },
        { name: 'Forbidden', role: 'status', line: 'The person may not open the page.' },
        { name: 'Nothing', role: 'status', line: 'No page is open to the person yet.' },
        {
          name: 'Empty',
          role: 'status',
          line: 'A list with nothing in it, centred; an add button follows.',
        },
        {
          name: 'First time',
          role: 'status',
          line: 'A list that has never had a record: the round pale mark with the list’s icon, then the title, its grey line and the add.',
        },
        { name: 'Not found', role: 'status', line: 'The address names nothing.' },
        {
          name: 'No match, on a phone',
          role: 'status',
          line: 'On a phone: a title, its grey line and one act under it, centred.',
        },
        {
          name: 'No match, on the other side, on a phone',
          role: 'status',
          line: "On a phone, when the search finds no one here but finds some on the other side: the search's title, a grey line with how many are there, and one act that shows that side.",
        },
        {
          name: 'First time, on a phone',
          role: 'status',
          line: 'On a phone, a list that has never had a record: the mark, the title, the words and a full-width add.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/design-system/guideline.test.ts' },
      followed: { item: 651 },
      used: true,
    },
    {
      part: 'ActionButton',
      takes: [
        {
          prop: 'meaning',
          is: 'meaning',
          line: 'What the act is to the page: the main action, another act, a quiet one, a danger, or a quiet danger (red words with no fill).',
        },
        { prop: 'children', is: 'content', line: 'Its words.' },
        { prop: 'onClick', is: 'content', line: 'The act it performs.' },
        {
          prop: 'to',
          is: 'content',
          line: 'The address it goes to, where the act is a move to another page: it is then drawn as a link.',
        },
        {
          prop: 'href',
          is: 'content',
          line: 'An address outside the app, as a phone call’s `tel:`: it is then drawn as a link that leaves the router.',
        },
        {
          prop: 'submit',
          is: 'meaning',
          line: 'That it sends the form it sits in, instead of performing an act of its own.',
        },
        {
          prop: 'busy',
          is: 'meaning',
          line: 'That its act is under way: it shows a loader and takes no second press.',
        },
        {
          prop: 'disabled',
          is: 'meaning',
          line: 'That its act cannot be taken yet: it takes no press.',
        },
        { prop: 'icon', is: 'content', line: 'A small picture before its words.' },
        {
          prop: 'label',
          is: 'content',
          line: 'The name a screen reader says for it, where its words alone do not say which one it is (one in each row of a table).',
        },
        {
          prop: 'wide',
          is: 'meaning',
          line: 'That it takes the width of its block, as a phone’s sheet draws its buttons.',
        },
        {
          prop: 'visibleFrom',
          is: 'meaning',
          line: 'The width from which it is drawn (a tablet’s, or a PC’s); a narrower screen never shows it.',
        },
        {
          prop: 'actColour',
          is: 'content',
          line: 'The colour a company picked for the act, one of the thirteen step colours by name: a main is filled in it with white words, another is outlined in it (a white ground, its words and edge in the colour); a quiet one, a danger and a quiet danger never take it, and with none the button looks as it always did.',
        },
        {
          prop: 'actIcon',
          is: 'meaning',
          line: 'The icon the company gave the status the act moves to, one of the six by name: it is drawn before the words of a coloured main or another; none draws no icon.',
        },
        {
          prop: 'opens',
          is: 'meaning',
          line: 'That its press opens a dialog, which a screen reader is told (a quiet act that opens a sheet); a status’s own look does not take it.',
        },
        {
          prop: 'expanded',
          is: 'meaning',
          line: 'Whether what its press opens (a popover) is open now, which a screen reader is told; none says nothing.',
        },
        {
          prop: 'tall',
          is: 'meaning',
          line: 'A main or another at a status button’s size, in a row where the two stand together.',
        },
      ],
      decides: [
        {
          what: 'A danger’s colour: red, filled.',
          from: [{ table: 'TONES', key: 'danger' }],
        },
        {
          what: 'Its label’s weight: Mantine’s own button weight, 600.',
          from: [{ table: 'WEIGHTS', key: 'emphasis' }],
        },
      ],
      fixes: [
        'Its look from its meaning: the main action filled in the client’s colour, another the default look, a quiet one subtle, a danger red filled, a quiet danger red subtle; a main or another given the company’s colour for its act wears it (filled, or outlined) in place.',
        'Its size: Mantine’s small, one size for every button.',
        'Its width: its words’ own, even in a column that stretches (and its place in a row unmoved), so no screen needs a wrapper or an `alignSelf` for it.',
        'Its place is its column’s, not its own: a page has one main action and a danger is only a delete’s last step, which the part cannot count; case 7 of the screens-on-parts plan holds one main a page file, and the rest, a danger’s place and a part drawn on a page, is the review’s, as the rule says.',
      ],
      states: [
        { name: 'Main', look: 'filled', line: 'The page’s one main action.' },
        { name: 'Other', look: 'default', line: 'Another act, as cancel or back.' },
        {
          name: 'Quiet',
          look: 'subtle',
          line: 'An act the page offers with no weight, as a link.',
        },
        {
          name: 'Danger',
          look: 'red',
          tone: 'danger',
          line: 'A delete’s last step, in the dialog or on the page that confirms it.',
        },
        {
          name: 'Quiet danger',
          look: 'subtle',
          tone: 'danger',
          line: 'An act that removes what is saved, in a row of quiet acts (a picture’s remove): red words, no fill.',
        },
        { name: 'Busy', line: 'Its act is under way: a loader before its words, no second press.' },
        { name: 'Disabled', line: 'Its act cannot be taken yet: dimmed, no press.' },
        {
          name: 'Wide, on a phone',
          line: 'At the width of its block, as a phone’s sheet draws it, tall enough for a thumb (44 px).',
        },
        { name: 'With an icon', line: 'A small picture before its words.' },
        {
          name: 'In a colour',
          line: 'A company’s colour for the act: the thirteen on a filled button and on an outlined one, beside the default look of each.',
        },
      ],
      serves: 'A page has one main action',
      heldBy: { check: 'ui/src/design-system/guideline.test.ts' },
      followed: 'yes',
    },
    {
      part: 'StatusBadge',
      takes: [
        {
          prop: 'status',
          is: 'meaning',
          line: 'Which state the record is in: an order’s, a delivery request’s, or a person’s working or left (archived).',
        },
        {
          prop: 'word',
          is: 'content',
          line: 'The company’s own word for where the record stands, in the person’s language; none draws the state’s own word. The colour stays the state’s.',
        },
        {
          prop: 'stepColour',
          is: 'meaning',
          line: 'The colour the company gave the step, one of its thirteen by name (the four meanings and the nine department hues): the chip is drawn in it in place of the state’s; none draws the state’s own.',
        },
        {
          prop: 'size',
          is: 'meaning',
          line: 'The chip’s height: the usual (`md`, 26 px), the small of a list row (`sm`, 24) or the smallest, a chip inside a line (`xs`, 22); the words follow it.',
        },
        {
          prop: 'size',
          is: 'meaning',
          line: 'How tall the chip is: `md` (26) by default, `sm` for a list row (24), `xs` for a chip in a line (22). None draws `md`, as before.',
        },
      ],
      decides: [
        {
          what: 'Its colour, from its status: green for what is done or active, orange for what waits, red for cancelled, gray for a draft or inactive.',
          from: [
            { table: 'TONES', key: 'success' },
            { table: 'TONES', key: 'warning' },
            { table: 'TONES', key: 'danger' },
            { table: 'TONES', key: 'info' },
          ],
        },
      ],
      fixes: [
        'Its word, the dictionary’s for the status, in the person’s language, unless the company’s own word is given.',
        'Its look: a light ground with dark words of the same colour, no edge and no icon, in plain case at every width.',
        'Its word is never cut: whole at every width, as a tag’s (a delivery request’s “waiting” at 768 too).',
      ],
      states: [
        { name: 'draft', tone: 'info', line: 'An order still to be confirmed.' },
        { name: 'confirmed', tone: 'warning', line: 'An order confirmed, its delivery to come.' },
        { name: 'fulfilled', tone: 'success', line: 'An order delivered.' },
        { name: 'cancelled', tone: 'danger', line: 'An order or a request cancelled.' },
        { name: 'waiting', tone: 'warning', line: 'A request waiting for its delivery.' },
        { name: 'delivered', tone: 'success', line: 'A request delivered.' },
        { name: 'active', tone: 'success', line: 'A person who is working and may sign in.' },
        {
          name: 'inactive',
          tone: 'info',
          line: 'A person who has left: switched off, their record kept.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/atoms/StatusBadge.test.tsx' },
      followed: { item: 651 },
      used: true,
    },
    {
      part: 'PageShell',
      takes: [
        { prop: 'title', is: 'content', line: 'The page’s title.' },
        { prop: 'actions', is: 'content', line: 'What acts on the whole page, beside its title.' },
        {
          prop: 'status',
          is: 'meaning',
          line: 'Whether the page’s data is loading, failed or ready.',
        },
        { prop: 'onRetry', is: 'content', line: 'The act of a failed load’s retry.' },
        {
          prop: 'back',
          is: 'content',
          line: 'The way back to where the person came from: its address and its words; none draws none.',
        },
        {
          prop: 'recordStatus',
          is: 'meaning',
          line: 'The status of the record the page shows (an order’s, a request’s or a person’s); none draws none.',
        },
        {
          prop: 'subtitle',
          is: 'content',
          line: 'The line under the title (a code, a day, an intro); none draws none.',
        },
        {
          prop: 'lead',
          is: 'content',
          line: 'The record’s picture, before the title; none draws none.',
        },
        {
          prop: 'head',
          is: 'content',
          line: 'A phone’s own title row, drawn in place of the way back and the heading (a list’s ListTitleRow); none draws them.',
        },
        {
          prop: 'card',
          is: 'content',
          line: 'A record’s head on a phone, with the way back: its code (none for a record named by its number), words, the unit’s words, the list’s name, its edit and its other acts; none draws the heading as before.',
        },
        {
          prop: 'foot',
          is: 'content',
          line: 'A record’s next act on a phone, drawn last and gone while the record is edited; none draws none.',
        },
        {
          prop: 'ownBack',
          is: 'meaning',
          line: 'That the page’s own foot holds the way back: no top row is drawn.',
        },
        { prop: 'children', is: 'content', line: 'The page’s body, drawn when its data is ready.' },
        {
          prop: 'level',
          is: 'meaning',
          line: 'The page’s kind for its title’s size on a phone: a tab page’s or a list’s (`list`, the list title’s size) or a form’s or a record’s (`page`, the default).',
        },
      ],
      decides: [
        {
          what: 'The title’s style.',
          from: [
            { table: 'TYPE', key: 'pageTitle' },
            { table: 'TYPE', key: 'listTitle' },
          ],
        },
        {
          what: 'The gap between the heading row and the body: the larger, but the smaller under a phone’s own title row.',
          from: [
            { table: 'SPACING', key: 'lg' },
            { table: 'SPACING', key: 'xs' },
          ],
        },
      ],
      fixes: [
        'The heading: drawn by `PageHeader` on every page, the title first, what acts on the page beside it; the shell writes no title of its own.',
        'Where the way back sits: above the title, drawn by `BackLink`; the record’s status: beside the title, and the subtitle: under it, close, both drawn by `PageHeader`.',
        'Where a failed or loading state sits: in the place of the body, under the header row.',
        'Given no `back` and no `recordStatus`, it draws neither; twelve pages pass a `back` (the person, the record, the driver’s day and the driver’s delivery, and the operator’s eight: the staff record items, the sign-in methods, the root password, the client’s move and delete, the new client and its made page, the colleague’s delete), and the rest of the operator’s and the import’s ways back stay `ActionButton`s until open item 651 moves them.',
      ],
      states: [
        { name: 'Ready', line: 'The data is here: the heading row, then the body.' },
        { name: 'Loading', line: 'The data is on its way: the heading row, then a loader.' },
        {
          name: 'Failed',
          line: 'The data did not come: the heading row, then a message and a retry.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/design-system/guideline.test.ts' },
      followed: { item: 651 },
      used: true,
    },
    {
      part: 'PageHeader',
      takes: [
        { prop: 'title', is: 'content', line: 'The page’s title.' },
        {
          prop: 'heading',
          is: 'content',
          line: 'Drawn in the page’s heading in place of the title’s words.',
        },
        { prop: 'actions', is: 'content', line: 'What acts on the whole page, beside its title.' },
        {
          prop: 'status',
          is: 'meaning',
          line: 'The status of the record the page shows, a chip beside the title; none draws none.',
        },
        {
          prop: 'statusWord',
          is: 'content',
          line: 'The company’s own word for where the record stands, said in the chip in the status’s colour; none says the status’s own word.',
        },
        {
          prop: 'statusColour',
          is: 'meaning',
          line: 'The company’s own colour for where the record stands, one of its thirteen by name: the chip is drawn in it; none draws the status’s own.',
        },
        {
          prop: 'subtitle',
          is: 'content',
          line: 'The line under the title (a code, a day, an intro), dimmed; none draws none.',
        },
        {
          prop: 'lead',
          is: 'content',
          line: 'A record’s picture, before the title: a person’s avatar; none draws none.',
        },
        {
          prop: 'back',
          is: 'content',
          line: 'The way back to where the person came from: its address and its words; on a phone the chevron and the parent’s name in the one title row.',
        },
        {
          prop: 'phoneAct',
          is: 'content',
          line: 'The page’s main act on a phone: the accent icon at the title row’s end, drawn once.',
        },
        {
          prop: 'titleless',
          is: 'meaning',
          line: 'That the title is already drawn (a phone’s title row), so the heading leaves it out.',
        },
        {
          prop: 'card',
          is: 'content',
          line: 'A record’s head on a phone, with a way back: its code (none for a record named by its number), the words before it, the unit’s words below (a locked record’s chip on their line), the list’s name and its edit.',
        },
        {
          prop: 'level',
          is: 'meaning',
          line: 'The page’s kind for its title’s size on a phone: a tab page’s or a list’s (`list`, the list title’s size) or a form’s or a record’s (`page`, the default).',
        },
        {
          prop: 'phoneBack',
          is: 'content',
          line: 'The way back a phone’s title row draws where the page has no `back` of its own: More’s, for a page a row of the More page opened.',
        },
        {
          prop: 'tag',
          is: 'content',
          line: 'A word beside the title, as the console’s “Root” on a page the root may set: drawn in the page from a PC’s width, never in a phone’s title row; none draws none.',
        },
      ],
      decides: [
        {
          what: 'The title’s style.',
          from: [
            { table: 'TYPE', key: 'pageTitle' },
            { table: 'TYPE', key: 'listTitle' },
          ],
        },
        {
          what: 'The gap between the title and its subtitle, and between the title and its chip.',
          from: [{ table: 'SPACING', key: 'xs' }],
        },
      ],
      fixes: [
        'Its alignment: the title block at the start, the actions at the end, on one line where they fit.',
        'The title block (title, tags, chip and line) is one unit, and the actions a second which wraps under the whole block, so a wrap never splits a title from its line; on a phone the actions are one row below the block, and a record’s picture stands at the left of its words, small.',
        'The chip beside the title, drawn by `StatusBadge`, and the subtitle under it, dimmed: one way on every page.',
      ],
      states: [
        { name: 'With actions', line: 'The title, and the page’s actions beside it.' },
        { name: 'Title only', line: 'The title alone.' },
        {
          name: 'With status and subtitle',
          line: 'The title with the record’s chip, its line under it.',
        },
        { name: 'With a tag', line: 'The title with a tag after it, the way back above.' },
        {
          name: 'A person',
          line: 'The avatar, the name, its tag and chip, the line under them and the acts beside.',
        },
        {
          name: 'On a phone',
          line: 'The title and its line together, the acts in one row below them.',
        },
        {
          name: 'A person on a phone',
          line: 'The title row (the way back, the pencil) over the avatar, the name, the line with the code in the code face and the unit’s words below.',
        },
        {
          name: 'A person on a phone, editing',
          line: 'The same, with the title row ending in the cancel.',
        },
        {
          name: 'With a way back, on a phone',
          line: 'The way back and the page’s main act in one title row, the title not drawn again.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/design-system/guideline.test.ts' },
      followed: 'yes',
    },
    {
      part: 'SectionCard',
      takes: [
        {
          prop: 'icon',
          is: 'content',
          line: 'The icon of the section, never its size; a section may have none.',
        },
        { prop: 'title', is: 'content', line: 'The section’s title.' },
        {
          prop: 'asWritten',
          is: 'meaning',
          line: 'Whether the title is drawn as written, never in capitals: a record’s own name, or a plain section’s title among a form’s boxes.',
        },
        { prop: 'children', is: 'content', line: 'What the section holds.' },
        {
          prop: 'figure',
          is: 'content',
          line: 'A figure at the end of the title of a record’s open row on a phone (a sum of pieces).',
        },
        {
          prop: 'record',
          is: 'meaning',
          line: 'Whether it is a section of one record’s page: on a phone it is then the register’s open row, its title in sentence case with a thin line under it.',
        },
        {
          prop: 'plain',
          is: 'meaning',
          line: 'Whether it sits inside a frame already (a fold): it is then drawn plain at every width, so the frames are not nested.',
        },
        {
          prop: 'bare',
          is: 'meaning',
          line: 'That it is drawn with no title and no fold, open, where the tab already names it.',
        },
        {
          prop: 'fold',
          is: 'meaning',
          line: 'That it is a record’s register row on a phone, folded as `RecordSections` says once for the page: the section’s id, or `true` for none.',
        },
        {
          prop: 'line',
          is: 'content',
          line: 'The grey line under the folded title; empty, the page’s `nothing` words in italic.',
        },
        {
          prop: 'lineTwo',
          is: 'meaning',
          line: 'That the grey line names several things and may take two lines.',
        },
        {
          prop: 'call',
          is: 'content',
          line: 'The words and the `tel:` address of the number the line says: the folded row draws a phone icon right after the number.',
        },
        {
          prop: 'failed',
          is: 'meaning',
          line: 'That a box inside is refused: the folded row opens, and stays as the person then leaves it.',
        },
        {
          prop: 'unlined',
          is: 'meaning',
          line: 'Whether what it holds ends in a line of its own, so a phone’s open row of a record draws none under it.',
        },
      ],
      decides: [
        {
          what: 'Its padding.',
          from: [{ table: 'SPACING', key: 'lg' }],
        },
        {
          what: 'On a phone, a record’s section’s title style and the space above it.',
          from: [
            { table: 'TYPE', key: 'groupLabel' },
            { table: 'SPACING', key: 'lg' },
          ],
        },
        {
          what: 'The gap between its title and what it holds.',
          from: [{ table: 'SPACING', key: 'md' }],
        },
        {
          what: 'The icon’s size beside the title.',
          from: [{ table: 'ICON_SIZES', key: 'inline' }],
        },
        { what: 'Its edge.', from: [{ table: 'ROLES', key: 'border' }] },
      ],
      fixes: [
        'Its tile: a small grey tile behind the icon, and its corner.',
        'Not yet: the screens pass the icon’s size themselves, 14 px, and the edge is Mantine’s own; open item 651 moves them into the part.',
      ],
      states: [
        { name: 'Default', line: 'A title over what the section holds.' },
        {
          name: 'A record’s, on a phone',
          line: 'The register’s open row: the title in sentence case over its content, a thin line under it, no fold, no tile.',
        },
        {
          name: 'A record’s sections, set once',
          line: 'Inside `RecordSections`, on a phone: one folded with its line, one empty with the `nothing` words, one a save changed, open.',
        },
        {
          name: 'Editing on a phone, folded',
          line: 'Inside `RecordSections` that folds the edit: the sections stay folded, each pressed open to change; the one whose box is refused opens.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/design-system/guideline.test.ts' },
      followed: { item: 651 },
      used: true,
    },
    {
      part: 'DangerZone',
      takes: [
        {
          prop: 'rows',
          is: 'content',
          line: 'The record’s dangerous acts: for each, its title, the line that says what it does where its dialog does not, the icon of its button, what the button does and, where a company picked one, its colour: on a phone the row’s icon and title wear it in place of red (the zone’s title, triangle and fold stay red).',
        },
        {
          prop: 'collapsible',
          is: 'meaning',
          line: 'Whether, on a phone, the zone is the page’s last row, its title in red words, folded when the page opens.',
        },
      ],
      decides: [
        { what: 'Its padding.', from: [{ table: 'TOKENS', key: 'cardPadding' }] },
        {
          what: 'The gap between its title and its rows.',
          from: [{ table: 'SPACING', key: 'md' }],
        },
        {
          what: 'Its tint, its edge and its title’s colour: the danger tone’s.',
          from: [{ table: 'TONES', key: 'danger' }],
        },
        { what: 'Its title’s style.', from: [{ table: 'TYPE', key: 'sectionLabel' }] },
        { what: 'A row’s line under its title.', from: [{ table: 'TYPE', key: 'caption' }] },
        { what: 'A row’s title.', from: [{ table: 'WEIGHTS', key: 'emphasis' }] },
        { what: 'The warning triangle’s size.', from: [{ table: 'ICON_SIZES', key: 'inline' }] },
      ],
      fixes: [
        'Its title: “Khu vực nguy hiểm”, in capitals beside a warning triangle; a screen does not word it.',
        'Its buttons: framed icon buttons named by the row’s title, never red, since red is a delete’s last step, in its dialog.',
        'Its rows: parted by a dashed line.',
      ],
      states: [
        { name: 'Two rows', tone: 'danger', line: 'Lock the account and delete the person.' },
        { name: 'One row', tone: 'danger', line: 'A locked person: the delete alone.' },
        {
          name: 'A row in a colour, on a phone',
          line: 'Opened on a phone: one row’s icon and title in the colour a company picked, the other red, the zone’s title red above them.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/organisms/DangerZone.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'DetailColumns',
      takes: [
        { prop: 'main', is: 'content', line: 'The blocks that identify the record.' },
        {
          prop: 'side',
          is: 'content',
          line: 'The blocks that act on it; none for a page without.',
        },
      ],
      decides: [{ what: 'The gap between its columns.', from: [{ table: 'SPACING', key: 'lg' }] }],
      fixes: [
        'Its columns by width: two from 992 px (the main seven twelfths, the side five), one below with the main first.',
        'With no side, the main takes the full width at every width.',
      ],
      states: [
        { name: 'Main and side', line: 'Two columns on a wide window.' },
        { name: 'Main only', line: 'The main takes the whole width.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/design-system/guideline.test.ts' },
      followed: 'yes',
    },
    {
      part: 'FieldPair',
      takes: [{ prop: 'children', is: 'content', line: 'The two fields of a row.' }],
      decides: [{ what: 'The gap between its fields.', from: [{ table: 'SPACING', key: 'md' }] }],
      fixes: ['Its columns by width: two a row from 768 px, one below.'],
      states: [
        { name: 'Two fields', line: 'Two fields beside each other, or one over the other.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/design-system/guideline.test.ts' },
      followed: 'yes',
    },
    {
      part: 'CopyAge',
      takes: [
        { prop: 'checkedAt', is: 'content', line: 'The time of the last check, in milliseconds.' },
        {
          prop: 'failed',
          is: 'meaning',
          line: 'The last check failed: the copy drawn is the one before it.',
        },
        { prop: 'checking', is: 'meaning', line: 'A check is running now: the icon spins.' },
        { prop: 'onRefresh', is: 'content', line: 'What the icon does: check again.' },
        {
          prop: 'quiet',
          is: 'meaning',
          line: 'Where the page refreshes by a pull (a phone): the words alone, with no icon.',
        },
      ],
      decides: [
        { what: 'The words’ style.', from: [{ table: 'TYPE', key: 'caption' }] },
        { what: 'The failure’s colour.', from: [{ table: 'TONES', key: 'danger' }] },
        { what: 'The check icon’s colour.', from: [{ table: 'TONES', key: 'info' }] },
      ],
      fixes: [
        'Its words: shown only once the copy is a minute old or more (or a check failed), then minutes, hours and days, read again every 15 seconds; a copy under a minute old shows the icon alone, from 768 as on a phone.',
        'Its failure: the age, then the failure line, in the danger colour; `CopyFailed` says the failure alone, nothing while reads succeed.',
      ],
      states: [
        { name: 'Just checked', tone: 'info', line: 'The icon that checks now, and no words.' },
        {
          name: 'Checked a while ago',
          tone: 'info',
          line: 'The age and the icon that checks now.',
        },
        { name: 'The check failed', tone: 'danger', line: 'The age, then the failure line.' },
        {
          name: 'The failure alone',
          tone: 'danger',
          line: 'The failure line, for a page that draws no age.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/design-system/guideline.test.ts' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'BrandPreview',
      takes: [
        {
          prop: 'code',
          is: 'content',
          line: 'The company’s code where its page knows it: a name with no letter the app can draw is drawn as the code’s, as the real header draws it.',
        },
        { prop: 'name', is: 'content', line: 'The company’s name, in the header and on the card.' },
        {
          prop: 'logo',
          is: 'content',
          line: 'The company’s logo on the card; none draws the maker’s letter.',
        },
        {
          prop: 'headerLogo',
          is: 'content',
          line: 'The logo the header draws, as the app header does; none draws the maker’s letter.',
        },
        {
          prop: 'headerLogoOnColour',
          is: 'content',
          line: 'The logo for the coloured header, drawn bare there in place of the header’s logo; none draws that logo on a white tile.',
        },
        {
          prop: 'formatted',
          is: 'content',
          line: 'The name typed as HTML, drawn in the header and on the card; none draws the name.',
        },
        {
          prop: 'description',
          is: 'content',
          line: 'The short line under the name on the card; none draws none.',
        },
        {
          prop: 'changed',
          is: 'meaning',
          line: 'The name or the description of the card that changed and is not saved yet: outlined.',
        },
        { prop: 'brand', is: 'content', line: 'The brand colour the two pictures wear.' },
        {
          prop: 'letters',
          is: 'content',
          line: 'The company’s mark letters, where it was given any: the drawn logos show them; none draws the name’s own.',
        },
        { prop: 'whiteHeader', is: 'meaning', line: 'Whether the header is drawn white.' },
      ],
      decides: [
        { what: 'The gap between its two pictures.', from: [{ table: 'SPACING', key: 'lg' }] },
        {
          what: 'The gap between a caption and its picture.',
          from: [{ table: 'SPACING', key: 'xs' }],
        },
      ],
      fixes: [
        'Its block: a titled section card, the header over the sign-in card, each under its caption.',
        'Its pictures: hidden from a reader and out of the tab order; only the title and the two captions are read.',
        'The card stops at its title: the fields under it carry nothing the settings set.',
        'Its header’s logo: chosen by HeaderLogo, as the app’s header chooses it.',
      ],
      states: [
        {
          name: 'A coloured header',
          line: 'The header in the brand colour, the card with its logo.',
        },
        { name: 'A white header', line: 'The header white, as the switch says.' },
        { name: 'A card with no logo', line: 'The card with the name alone.' },
        {
          name: 'A formatted name',
          line: 'The formatted name, its colours given way on the coloured header and shown on the card, with the description.',
        },
        {
          name: 'A logo for the coloured header',
          line: 'The coloured header wearing the logo for it bare, the card the logo.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/parts/BrandPreview.test.tsx' },
      followed: 'yes',
    },
    {
      part: 'IconPreview',
      takes: [
        {
          prop: 'name',
          is: 'content',
          line: 'The company’s plain name, beside the tab icon and under the tile.',
        },
        { prop: 'tabIcon', is: 'content', line: 'The picture drawn in the browser tab.' },
        { prop: 'appIcon', is: 'content', line: 'The picture drawn in the home-screen tile.' },
      ],
      decides: [
        { what: 'The gap between its two pictures.', from: [{ table: 'SPACING', key: 'lg' }] },
        {
          what: 'The gap between a caption and its picture.',
          from: [{ table: 'SPACING', key: 'xs' }],
        },
      ],
      fixes: [
        'Its pictures: a browser tab with the icon at sixteen pixels, and a tile of sixty with rounded corners.',
        'The name cut at one line, in the tab and under the tile.',
        'Its pictures: hidden from a reader and out of the tab order; only the two captions are read.',
      ],
      states: [
        { name: 'Uploaded', line: 'A picture the company uploaded, in the tab and in the tile.' },
        {
          name: 'Drawn',
          line: 'The mark drawn from the colour and the first letter, where none was uploaded.',
        },
        {
          name: 'A long name',
          line: 'A name too long for one line, cut in the tab and under the tile.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/parts/IconPreview.test.tsx' },
      followed: 'yes',
    },
    {
      part: 'IdentityFields',
      takes: [
        { prop: 'name', is: 'content', line: 'The company’s name as typed.' },
        { prop: 'formattedName', is: 'content', line: 'The name with formatting as typed, HTML.' },
        { prop: 'description', is: 'content', line: 'The short description as typed.' },
        {
          prop: 'changed',
          is: 'meaning',
          line: 'The fields that differ from what is saved: each carries the mark “Edited”.',
        },
        {
          prop: 'foldOpen',
          is: 'meaning',
          line: 'Whether the formatted name’s fold is drawn already open, as the walk opens it before typing there.',
        },
        { prop: 'onChange', is: 'content', line: 'The act of each typed change, with its field.' },
      ],
      decides: [
        { what: 'The gap between its fields.', from: [{ table: 'SPACING', key: 'md' }] },
        {
          what: 'The gap between the formatted name, its preview and the preview’s caption.',
          from: [{ table: 'SPACING', key: 'xs' }],
        },
        { what: 'The preview’s weight.', from: [{ table: 'WEIGHTS', key: 'title' }] },
      ],
      fixes: [
        'Its fields: the name, a two-row text area for the formatted name, then the description.',
        'Its preview: the name as BrandName draws it, redrawn with each key typed, under a caption.',
      ],
      states: [
        { name: 'Empty', line: 'The name alone, the preview showing it plain.' },
        {
          name: 'A formatted name',
          line: 'The formatted name and the description, the preview formatted.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/parts/IdentityFields.test.tsx' },
      followed: 'yes',
    },
    {
      part: 'PictureField',
      takes: [
        { prop: 'label', is: 'content', line: 'The field’s name, beside the picture.' },
        {
          prop: 'picture',
          is: 'content',
          line: 'The picture as it stands; none draws the mark of the letter on the colour.',
        },
        {
          prop: 'none',
          is: 'content',
          line: 'What the drawn mark is called to a reader, where there is no picture.',
        },
        { prop: 'letter', is: 'content', line: 'The letter of the drawn mark.' },
        { prop: 'brand', is: 'content', line: 'The brand colour the drawn mark is drawn on.' },
        {
          prop: 'choose',
          is: 'content',
          line: 'The name of the button that chooses a file, to a reader.',
        },
        {
          prop: 'chooseText',
          is: 'content',
          line: 'The words the button shows where they are shorter than its name; its name by default.',
        },
        {
          prop: 'remove',
          is: 'content',
          line: 'The name of the red words that remove the picture, to a reader; drawn only with a picture.',
        },
        {
          prop: 'removeText',
          is: 'content',
          line: 'The words the remove act shows where they are shorter than its name; its name by default.',
        },
        {
          prop: 'message',
          is: 'content',
          line: 'The outcome of the last try, saved or an error, with its words; none draws none.',
        },
        { prop: 'onChoose', is: 'content', line: 'The act of a file chosen, told its file.' },
        { prop: 'onRemove', is: 'content', line: 'The act of the picture removed.' },
      ],
      decides: [{ what: 'The weight of its label.', from: [{ table: 'WEIGHTS', key: 'label' }] }],
      fixes: [
        'Its gap between parts: 6 px, as the settings page had it.',
        'Its order: the picture at the left, the label and the buttons beside it, then the message.',
        'Its picture: 56 px square (48 on a phone), fitted inside, hidden from a reader; where none is stored, the drawn mark with its name for a reader.',
        'Its buttons: choose is another meaning, remove is a quiet one.',
      ],
      states: [
        { name: 'With a picture', line: 'The picture beside its choose and remove.' },
        { name: 'None', line: 'The drawn mark beside the choose.' },
        { name: 'Refused', line: 'The picture, with the refusal under it as an error.' },
        { name: 'Saved', line: 'The picture, with the saved message under it.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/parts/PictureField.test.tsx' },
      followed: 'yes',
    },
    {
      part: 'BackLink',
      takes: [
        { prop: 'href', is: 'content', line: 'The address it leads back to.' },
        { prop: 'children', is: 'content', line: 'Its words.' },
        {
          prop: 'label',
          is: 'content',
          line: 'The full words a reader of the screen hears as its name, where the words drawn are short.',
        },
        {
          prop: 'onClick',
          is: 'content',
          line: 'What it does when pressed, before the move: it may stop the move to ask first.',
        },
        {
          prop: 'tall',
          is: 'meaning',
          line: 'Whether it is a phone title row’s way back: a chevron and its words.',
        },
        {
          prop: 'alone',
          is: 'meaning',
          line: 'With `tall`, whether no title stands beside it: it then takes the room its row leaves, not the whole row.',
        },
      ],
      decides: [
        { what: 'Its colour.', from: [{ table: 'ROLES', key: 'brand-text' }] },
        { what: 'Its arrow’s size.', from: [{ table: 'ICON_SIZES', key: 'inline' }] },
      ],
      fixes: [
        'Its arrow, before the words, and the small gap between them.',
        'Its text size: Mantine’s small.',
        'Its press: 44 px high below 1200 (a phone and a tablet), its own height from 1200.',
        'Drawn by `PageShell` for each page’s way back (twelve pages) and by the record page’s not-found line; not yet: the operator’s and the import’s nine ways back are `ActionButton`s, which open item 651 moves to this one.',
      ],
      states: [{ name: 'Default', line: 'An arrow, then its words.' }],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/design-system/guideline.test.ts' },
      followed: { item: 651 },
      used: true,
    },
    {
      part: 'DataTable',
      takes: [
        {
          prop: 'columns',
          is: 'meaning',
          line: 'Each column: its heading, whether it holds a number, whether its cells stay on one line, the control that follows its heading (a column menu), and whether the heading is said to a reader alone (a column of one icon).',
        },
        {
          prop: 'rows',
          is: 'content',
          line: 'The rows, a cell for each column; a name that opens a page or its quick view is a link. A row may carry a `band` (a group’s head, a day, in sentence case) drawn across the table above it, and its own `ground` (an urgent order’s).',
        },
        {
          prop: 'total',
          is: 'content',
          line: 'The cells of a total line, one for each column; none draws no line.',
        },
        {
          prop: 'widths',
          is: 'content',
          line: 'The columns’ widths this device kept, by each column’s key; a key no column has is ignored.',
        },
        {
          prop: 'onWidths',
          is: 'content',
          line: 'How the page keeps the widths once a drag ends; none leaves the columns unresizable.',
        },
        {
          prop: 'stickyFirst',
          is: 'meaning',
          line: 'Keeps the first column in sight while the table scrolls sideways; a list of many columns asks for it.',
        },
        {
          prop: 'label',
          is: 'content',
          line: 'The table’s name for a reader (a screen reader, a test); none leaves it unnamed.',
        },
        {
          prop: 'least',
          is: 'meaning',
          line: 'The table’s least width where a card shares the row (a width of `WIDTHS`); none keeps the table’s own.',
        },
      ],
      decides: [
        {
          what: 'The total line’s weight.',
          from: [{ table: 'WEIGHTS', key: 'emphasis' }],
        },
        {
          what: 'Its least width, below which it scrolls sideways.',
          from: [{ table: 'WIDTHS', key: 'table' }],
        },
      ],
      fixes: [
        'A number’s side: a column that holds a number has its heading, cells and total at the right.',
        'A one-line column (a phone number, a status) never wraps its heading or cells; the table’s scroll takes what the width cannot.',
        'Given `onWidths`, each heading has a grip on its right edge (drag, double-click to reset, arrow keys, Home to reset) and the widths are kept in this device’s storage only, never sent; no column is narrower than its longest heading word.',
        'A column with a control keeps each part of its heading, between “ · ”, whole on one line, and the control follows the last word.',
        'Its rows under the pointer: every row lit, at the theme’s colour.',
        'Its table sits in `TableScroll`, which writes the least width; no screen writes one.',
        'Given `stickyFirst`, the first column’s heading and cells stay at the left edge while the rest scrolls under them: their ground is opaque, and a lit row lights them too.',
        'A row’s `band` is one row across every column, in sentence case, grey on the head ground; with no band a table draws exactly as before.',
      ],
      states: [
        {
          name: 'Order lines',
          line: 'An order’s lines, their numbers and a total line at the right.',
        },
        { name: 'A list', line: 'A list whose name opens its quick view or its page.' },
        {
          name: 'Many columns',
          line: 'A table wider than its frame: it scrolls sideways and the first column stays in sight.',
        },
        {
          name: 'By day',
          line: 'Rows under a band for each day, the numbers at the right, an urgent row on its own ground.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/molecules/DataTable.test.tsx' },
      followed: { item: 651 },
    },
    {
      part: 'RecordLines',
      takes: [
        {
          prop: 'headings',
          is: 'content',
          line: 'The table’s five headings: product, unit, price, quantity and amount.',
        },
        {
          prop: 'lines',
          is: 'content',
          line: 'Each line: its cells for the table and, for a phone, the grey line under its name and its amount at the row’s end; for goods being edited, a `note` (a line in the warning tone: under the price from 768, under the grey line on a phone) and an `act` (a plain quiet button: the table’s last column from 768, with no heading, under the amount at the row’s end on a phone, 44 px); with `to`, its name is a quiet link to the product’s page.',
        },
        {
          prop: 'total',
          is: 'content',
          line: 'The total’s label and its amount, drawn last in bold.',
        },
        {
          prop: 'rows',
          is: 'content',
          line: 'Draws the phone’s ruled list at every width, for goods in a narrow place such as a quick view’s panel (`WIDTHS.sheet`).',
        },
        {
          prop: 'prices',
          is: 'meaning',
          line: 'Whether the price and amount columns and each row’s sum are drawn; false for a person who does not see prices (default: drawn).',
        },
        {
          prop: 'totalShown',
          is: 'meaning',
          line: 'Whether the total row is drawn; false leaves it out where the sum is not for this person to see (default: drawn).',
        },
        {
          prop: 'unitUnder',
          is: 'content',
          line: 'For a card narrower than the table: the unit under the name in place of its column, and the table at the card’s width (default: a column of its own).',
        },
        {
          prop: 'underLine',
          is: 'meaning',
          line: 'That the phone’s list stands under a tab’s line, so its first row draws none of its own.',
        },
        {
          prop: 'strong',
          is: 'meaning',
          line: 'That the table’s names are bold: an order’s goods read or being edited.',
        },
        {
          prop: 'more',
          is: 'content',
          line: 'The press that draws the next lines of a long record.',
        },
      ],
      decides: [
        {
          what: 'The total’s weight, and the grey line’s text.',
          from: [
            { table: 'TYPE', key: 'bodyStrong' },
            { table: 'TYPE', key: 'caption' },
          ],
        },
      ],
      fixes: [
        'From 768 the goods are a table, drawn by `DataTable`, the three numbers at the right.',
        'On a phone each line is a row of the one ruled list, the name over its quantity, unit and price, its amount at the end; the total is the last row.',
        'A name wraps and is never cut.',
        'With `rows` the goods are the phone’s ruled list at every width; the table is the default from 768.',
        'A line’s `note` is in the warning tone and its `act` a plain quiet button, never a filled one; the page keeps the removal in its own state.',
      ],
      states: [
        { name: 'From 768', line: 'The goods as a table, the total line at the right.' },
        { name: 'On a phone', line: 'The goods as rows, the total last.' },
        {
          name: 'Being edited',
          line: 'The goods as a table with a moved price said under the price and a removal at the end of each line.',
        },
        {
          name: 'Being edited, on a phone',
          line: 'The goods as rows with a moved price said under the grey line and a removal under each amount, 44 px high.',
        },
        {
          name: 'In a narrow panel',
          line: 'From 768, the goods as the phone’s ruled list in a panel `WIDTHS.sheet` wide, the total last.',
        },
        {
          name: 'Being edited, in a narrow card',
          line: 'The goods being edited as a table below 1200, the unit under the name, every removal whole.',
        },
        {
          name: 'Under a tab’s line, on a phone',
          line: 'Inside the page’s edges, a line between rows alone, the names and amounts bold.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/organisms/RecordLines.test.tsx' },
      followed: 'yes',
    },
    {
      part: 'PickTable',
      takes: [
        { prop: 'grid', is: 'content', line: 'The rows, the boxes of each and their names.' },
        { prop: 'texts', is: 'content', line: 'What each box holds, kept by the caller.' },
        { prop: 'onTexts', is: 'content', line: 'The boxes’ texts after a key or a press.' },
        { prop: 'picks', is: 'content', line: 'The company’s ready numbers.' },
        {
          prop: 'most',
          is: 'meaning',
          line: 'What is left in each box, for a give: more is wrong.',
        },
        {
          prop: 'atMost',
          is: 'meaning',
          line: 'A box over what is there says “at most”: a count, where `most` is what was ordered.',
        },
        {
          prop: 'marked',
          is: 'meaning',
          line: 'The boxes drawn bold on amber: those a count found short.',
        },
        {
          prop: 'focus',
          is: 'meaning',
          line: 'The box that takes the hand, a new `ask` each time it is asked for.',
        },
      ],
      decides: [
        {
          what: 'The names and totals in bold, the column heads as captions.',
          from: [
            { table: 'TYPE', key: 'bodyStrong' },
            { table: 'TYPE', key: 'caption' },
          ],
        },
      ],
      fixes: [
        'A table where every column is a press wide or more, else a block a row.',
        'One row alone has no total column.',
        '“Enter” goes on to the next box, from the last to the window’s main press.',
      ],
      states: [
        { name: 'A table', line: 'Three colours across four sizes, each row with its total.' },
        { name: 'One row', line: 'One field, or one colour: no total column.' },
        { name: 'A block a row', line: 'More sizes than a phone holds: a block a colour.' },
        { name: 'In its card, open', line: 'The card of a new order’s product, its table open.' },
        { name: 'In its card, folded', line: 'The same card folded to its figures and “Sửa”.' },
        { name: 'Counted short', line: 'A count’s boxes, one lowered and marked on amber.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/parts/PickTable.test.tsx' },
      followed: 'yes',
    },
    {
      part: 'ColumnMenu',
      takes: [
        {
          prop: 'column',
          is: 'meaning',
          line: 'The column’s heading, which names the button and its dropdown.',
        },
        {
          prop: 'sort',
          is: 'meaning',
          line: 'The order the column is in (A to Z, Z to A or none); leaving it out gives the column no sort.',
        },
        {
          prop: 'onSort',
          is: 'content',
          line: 'What the screen does when another order is picked, or none.',
        },
        {
          prop: 'values',
          is: 'content',
          line: 'The values to pick from and the keys chosen now; leaving it out gives the column no value list.',
        },
        {
          prop: 'onValues',
          is: 'content',
          line: 'What the screen does with a new choice; none chosen clears the filter.',
        },
        {
          prop: 'formula',
          is: 'meaning',
          line: 'The formula as typed now, whether it is for a date or a number, and whether a text is understood; leaving it out gives the column no formula.',
        },
        {
          prop: 'onFormula',
          is: 'content',
          line: 'What the screen does with a formula it understands; an empty one clears the filter.',
        },
      ],
      decides: [
        { what: 'The button’s size.', from: [{ table: 'ICON_SIZES', key: 'button' }] },
        {
          what: 'The button’s colour once something is set.',
          from: [{ table: 'ROLES', key: 'brand-text' }],
        },
        { what: 'The button’s colour at rest.', from: [{ table: 'ROLES', key: 'text-muted' }] },
      ],
      fixes: [
        'Its button: a small icon after the heading, grey at rest and in the theme’s colour while the column is sorted or filtered; its name says so (“Sort by Staff (A → Z)”, “Filter by Contract type (filtered)”).',
        'A filter’s dropdown: 280 px wide, drawn where it stands and placed against the window, never in a portal; each line reads whole.',
        'A sort has no dropdown: its icon is pressed to turn the order on, none, then A to Z, then Z to A, then none; the icon is two arrows at rest and one arrow up or down while set, and a tooltip names it on hover.',
        'A value filter is Excel’s: a search (a part of a value, no case, no accents), “Select all”, the values and the empty cell last; the ticks are a draft kept by “Apply” or Enter (not while a syllable is being typed), and the draft is dropped when the dropdown closes; with nothing ticked “Apply” is off, and everything ticked with no search is no filter.',
        'A formula filter is one box with its three hint lines under it; a formula not understood keeps the dropdown open with its message in the danger tone and changes nothing; an empty one clears the filter.',
      ],
      states: [
        {
          name: 'Sort',
          line: 'The icon in its three states, none, A to Z and Z to A, each pressed on to the next.',
        },
        { name: 'Values', line: 'A search, “Select all” and the values, each ticked or not.' },
        {
          name: 'Formula',
          line: 'The formula box with its hints, and its message where it is not understood.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/molecules/ColumnMenu.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'Panel',
      takes: [{ prop: 'children', is: 'content', line: 'What the panel holds.' }],
      decides: [
        { what: 'Its edge.', from: [{ table: 'ROLES', key: 'border' }] },
        { what: 'Its padding.', from: [{ table: 'SPACING', key: 'md' }] },
        {
          what: 'The gap between what it holds.',
          from: [{ table: 'SPACING', key: 'md' }],
        },
      ],
      fixes: ['Its shape: one framed block, what it holds stacked in one column.'],
      states: [{ name: 'No title', line: 'What the panel holds, with no heading.' }],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/organisms/Panel.test.tsx' },
      followed: { item: 651 },
    },
    {
      part: 'MenuRow',
      takes: [
        { prop: 'icon', is: 'content', line: 'The icon before its words; none draws none.' },
        { prop: 'to', is: 'content', line: 'The address it opens; none makes it an act.' },
        {
          prop: 'outside',
          is: 'content',
          line: 'The address of another site, a real link opened in a new tab; none is the page’s own row.',
        },
        {
          prop: 'onClick',
          is: 'content',
          line: 'What it does when pressed, where it has no address.',
        },
        {
          prop: 'end',
          is: 'content',
          line: 'What sits before its arrow (the language row’s flag and name); a row with it draws the arrow.',
        },
        { prop: 'opens', is: 'content', line: 'Marks a row that opens a dialog.' },
        { prop: 'hiddenFrom', is: 'content', line: 'The break from which the row is hidden.' },
        {
          prop: 'line',
          is: 'content',
          line: 'A second line under its words, in the secondary grey; none draws one line.',
        },
        {
          prop: 'inset',
          is: 'meaning',
          line: 'That the row stands under a section’s words (a record’s page): it takes the section’s inset, no side padding of its own.',
        },
        {
          prop: 'tag',
          is: 'content',
          line: 'A `Tag` beside its name (Root); it wraps under a long name before the name is cut.',
        },
        {
          prop: 'danger',
          is: 'meaning',
          line: 'That the row does what cannot be undone: its icon and its name in the danger tone.',
        },
        {
          prop: 'swatch',
          is: 'content',
          line: 'A colour before its grey line (the company’s colour on its settings row); none with no line.',
        },
        {
          prop: 'tick',
          is: 'content',
          line: 'A checkbox at the row’s end in the arrow’s place, the whole row its label, no grey line, never under 44 px.',
        },
        {
          prop: 'even',
          is: 'meaning',
          line: 'That the row has the height of a row with a grey line, as every row of a settings list does; a name with no line is centred in it.',
        },
        { prop: 'children', is: 'content', line: 'Its words.' },
      ],
      decides: [
        {
          what: 'Its padding and the gap between its icon, words and arrow.',
          from: [
            { table: 'SPACING', key: 'sm' },
            { table: 'SPACING', key: 'md' },
          ],
        },
        { what: 'Its arrow’s size.', from: [{ table: 'ICON_SIZES', key: 'field' }] },
      ],
      fixes: [
        'Its text size: the frame’s menu size, `--credo-menu-size`.',
        'The line between rows and the lit row under the pointer: the theme’s default border and hover colours.',
        'Its arrow, at the end, drawn only where it opens an address.',
        'Drawn by `MorePage`’s rows and by `LanguageRow`, which passes the flag and name before its arrow (`end`), and by a record’s section for its one way to the record it came from or went to (`inset`, with its `line`).',
      ],
      states: [
        {
          name: 'A long grey line',
          line: 'A grey line of more than two lines: the icon and the arrow keep their size, the line wraps at its size and stops at two lines with “…”.',
        },
        { name: 'A way on', line: 'An icon, its words and an arrow, opening an address.' },
        { name: 'An act', line: 'Its words alone, acting when pressed.' },
        {
          name: 'In a section',
          line: 'Its words and a grey line under them at the section’s inset, an arrow at the end, no line of its own.',
        },
        { name: 'With a tag', line: 'A word beside its name.' },
        { name: 'With a colour', line: 'A colour before its grey line.' },
        { name: 'A danger', line: 'Its icon and its name in the danger tone.' },
        { name: 'A tick', line: 'A checkbox at its end, the whole row its label.' },
        { name: 'Even', line: 'Two rows of one height, the one with no grey line centred.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/atoms/MenuRow.test.tsx' },
      followed: 'yes',
    },
    {
      part: 'MenuGroup',
      takes: [
        {
          prop: 'framed',
          is: 'meaning',
          line: 'That its rows belong together and read as one block; false where the rows draw their own frames.',
        },
        {
          prop: 'last',
          is: 'meaning',
          line: 'Whether it ends a section that a hairline divides from the next, so it draws no line under itself.',
        },
        { prop: 'children', is: 'content', line: 'The rows it holds.' },
      ],
      decides: [],
      fixes: [
        'Below 768 plain rows to the screen’s edges between two hairlines, the page’s side padding given back; unframed, the same hairlines from 768, with no side margin.',
        'From 768, framed, a panel with the theme’s border and medium radius.',
        'Drawn by `MorePage` and by the settings landing’s sections.',
      ],
      states: [
        { name: 'Framed', line: 'The rows in a bordered panel from 768.' },
        {
          name: 'Unframed',
          line: 'The rows with no panel of their own: a hairline above and below the group at every width, the rows one column.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/atoms/MenuGroup.test.tsx' },
      followed: 'yes',
    },
    {
      part: 'GroupColumns',
      takes: [
        {
          prop: 'children',
          is: 'content',
          line: 'The groups it holds, each a label over its rows.',
        },
      ],
      decides: [],
      fixes: [
        'One column at most `WIDTHS.column` wide, from the left; two columns of that width where the page’s own width holds two fields and a gap (the container, never the window).',
        'The groups in their given order, the gap between them `SPACING.xl`, top-aligned: a shorter group leaves space under it, never a row out of its group.',
      ],
      states: [
        {
          name: 'Groups two to a line',
          line: 'Three groups drawn wide: the first beside the second, the third under the first.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/atoms/GroupColumns.test.tsx' },
      followed: 'yes',
    },
    {
      part: 'CopyText',
      takes: [
        { prop: 'value', is: 'content', line: 'What lands on the clipboard.' },
        { prop: 'label', is: 'content', line: 'The button’s words before it is pressed.' },
        {
          prop: 'about',
          is: 'content',
          line: 'What is copied, so the button’s name tells one copy button from the next.',
        },
        {
          prop: 'field',
          is: 'content',
          line: 'The label over the value in a framed card, the button at the row’s end; none draws the button alone.',
        },
      ],
      decides: [
        {
          what: 'The value’s face in its card: the code face.',
          from: [{ table: 'TOKENS', key: 'codeFace' }],
        },
        {
          what: 'The value’s size and weight: 20 px, semibold.',
          from: [{ table: 'TYPE', key: 'credential' }],
        },
        {
          what: 'A web address’s smaller size.',
          from: [{ table: 'TYPE', key: 'caption' }],
        },
        { what: 'The card’s corners: the theme’s `lg`.', from: [{ table: 'RADII', key: 'lg' }] },
      ],
      fixes: [
        'Its button, an `ActionButton` of the other meaning, saying the copied word for a moment after a press.',
        'Its card: one frame with a row a value (its label, the value large, the button in words at the row’s end, a press of 44 px below 1200 and Mantine’s `sm` from 1200) and a hairline between rows, at every width; the button has its own whole width, so “Copy” and “Copied” are never cut, and a long value wraps whole under itself (a read-only text box that grows), never cut; a web address is drawn smaller and breaks only after a “/” or before a “?” (its field lies over it, its own words unseen). On a phone (below 768) a long value, past 20 characters, takes the row’s whole width and its button stands under it, as wide as the row; a short one (a name, a password) stays beside its button.',
      ],
      states: [
        { name: 'Alone in a row', line: 'The button alone, as a table row draws it.' },
        {
          name: 'In its field',
          line: 'A framed card, a row: the label, the value large in the code face, the button at the row’s end; the link is long, so on a phone the button stands under it.',
        },
        {
          name: 'Two rows in one card',
          line: 'The credentials after adding: the sign-in name and the first password, one frame, a hairline between.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/molecules/CopyText.test.tsx' },
      followed: { item: 651 },
      used: true,
    },
    {
      part: 'CountBox',
      takes: [
        {
          prop: 'value',
          is: 'content',
          line: 'The number now, or none: an empty box, which counts as nothing and shows a dash.',
        },
        {
          prop: 'onChange',
          is: 'content',
          line: 'What it does when the number changes, by a press or by a typed figure: it is given the number, or none.',
        },
        { prop: 'label', is: 'content', line: 'The box’s name, for a reader of the screen.' },
        { prop: 'lessLabel', is: 'content', line: 'The minus’s name, for a reader of the screen.' },
        { prop: 'moreLabel', is: 'content', line: 'The plus’s name, for a reader of the screen.' },
        {
          prop: 'invalid',
          is: 'meaning',
          line: 'That the number is wrong, which the screen says in words beside it: the box is marked.',
        },
        { prop: 'disabled', is: 'meaning', line: 'That it is locked while the page saves.' },
      ],
      decides: [],
      fixes: [
        'Its look: the two presses framed, the box between them small, its number in the middle.',
        'Its figures: only digits are taken, at most three, and the number keyboard opens on a phone.',
        'Its size: a press is 44 px below 1200 and the height of a small input from 1200, as every press.',
      ],
      states: [
        { name: 'Empty', line: 'No number yet: a dash, and the minus cannot be pressed.' },
        { name: 'With a number', line: 'A number, which the presses and the keys change.' },
        { name: 'Locked', line: 'The page is saving: the box and both presses are locked.' },
        { name: 'Wrong', line: 'The number is more than the page allows: the box is marked.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/atoms/CountBox.test.tsx' },
      followed: 'yes',
    },
    {
      part: 'Tag',
      takes: [
        {
          prop: 'meaning',
          is: 'meaning',
          line: 'What the word says: the brand’s own, or a danger, a success, a warning or plain information; none is the brand’s.',
        },
        { prop: 'children', is: 'content', line: 'Its words.' },
        {
          prop: 'value',
          is: 'content',
          line: 'A value that goes with the words (a colour’s code): data, kept in its own case; none draws none.',
        },
      ],
      decides: [
        { what: 'Its size: the chip’s.', from: [{ table: 'SIZES', key: 'chip' }] },
        {
          what: 'Its colour, from its meaning: red for a danger, green for a success, orange for a warning, gray for information.',
          from: [
            { table: 'TONES', key: 'danger' },
            { table: 'TONES', key: 'success' },
            { table: 'TONES', key: 'warning' },
            { table: 'TONES', key: 'info' },
          ],
        },
      ],
      fixes: [
        'Its look: Mantine’s light badge, in the client’s colour where it has no meaning, in plain case at every width.',
        'Its words: whole, never cut with an ellipsis and never squeezed by its row; a row too tight wraps it under what it follows.',
        'Not yet drawn by a screen: four screens draw a light badge of their own until open item 651 moves them to this one.',
      ],
      states: [
        { name: 'In the brand’s tone', line: 'A word that marks a person or a setting.' },
        {
          name: 'In a meaning’s tone',
          line: 'A state of a thing that is no record’s status, in the tone of its meaning.',
        },
        {
          name: 'With a value',
          line: 'Its words, then a value that keeps its own case: the company’s own colour and its code.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/atoms/Tag.test.tsx' },
      followed: { item: 651 },
    },
    {
      part: 'SideSwitch',
      takes: [
        { prop: 'label', is: 'content', line: 'The switch’s name, for a reader of the screen.' },
        {
          prop: 'sides',
          is: 'content',
          line: 'The sides: each its key and its words, and its count where it has one.',
        },
        { prop: 'value', is: 'content', line: 'The key of the side shown now.' },
        {
          prop: 'onChange',
          is: 'content',
          line: 'What it does when another side is pressed, by its key.',
        },
      ],
      decides: [],
      fixes: [
        'Its look: Mantine’s segmented control, small, across the whole width of its card, the chosen side marked.',
        'Its order: the sides as given, the first at the start.',
        'A side’s count: after its words, in muted text.',
        'Its height: 44 px on a phone.',
      ],
      states: [
        { name: 'First side', line: 'The first side is chosen and marked.' },
        { name: 'Second side', line: 'The second side is chosen and marked.' },
        { name: 'With counts', line: 'Each side’s count after its words.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/atoms/SideSwitch.test.tsx' },
      followed: 'yes',
    },
    {
      part: 'RightsBox',
      takes: [
        {
          prop: 'box',
          is: 'content',
          line: 'The feature: its title and its rights in two rows, each right with its whole name and its short word, read from the catalogue.',
        },
        {
          prop: 'shown',
          is: 'content',
          line: 'What each right comes to here: ticked, not, or undefined (a dash) where a position’s departments differ.',
        },
        {
          prop: 'dotted',
          is: 'content',
          line: 'Whether a right carries the orange dot: this level sets it differently from the level above.',
        },
        {
          prop: 'reading',
          is: 'content',
          line: 'Whether the ticks are drawn disabled, as a phone’s tab until the record edits.',
        },
        {
          prop: 'differs',
          is: 'content',
          line: 'The words of the orange dot, for a reader of the screen.',
        },
        {
          prop: 'needs',
          is: 'content',
          line: 'A line at the box’s foot for a right granted while the one it needs is refused.',
        },
        {
          prop: 'onPress',
          is: 'content',
          line: 'What it does when a right is pressed, with the right; the screen decides what is stored.',
        },
        {
          prop: 'all',
          is: 'content',
          line: 'The accessible name of the tick before the title: the area and “all permissions”.',
        },
        {
          prop: 'onPressAll',
          is: 'content',
          line: 'What it does when that tick is pressed, once; the screen decides what the whole box stores. Without it, or for a box of one right, no tick is drawn.',
        },
        {
          prop: 'fold',
          is: 'content',
          line: 'Whether, on a phone, the box is one closed ruled row: its title, a grey line of the rights given in their short words (“No permissions” where none) and the orange dot on its head where a right differs; off a phone, or without it, the box is drawn as before.',
        },
      ],
      decides: [],
      fixes: [
        'Its look: a thin frame at the corner of a box, the title in bold, a first row of rights and a second row of the feature’s own.',
        'Its rights: read from the catalogue, so a right added there is drawn in the second row by itself.',
        'Its ticks: the right’s short word beside the tick, 44 px high on a phone where they stand in two equal columns, 36 px from 1200.',
        'Its marks: a dash in a pale box (not a filled blue one) where a position’s departments differ, an orange dot at the tick’s upper right where this level differs from the level above, in the warning role `warning-dot`.',
      ],
      states: [
        {
          name: 'A department’s ticks',
          line: 'The staff’s box, each right a tick with its short word, no dot.',
        },
        {
          name: 'A right that needs another',
          line: 'The customers’ box, a line at its foot naming the right it needs.',
        },
        {
          name: 'A position’s dash and dots',
          line: 'A right the departments differ on is a dash; a right set against the departments carries a dot; a line above says which is which.',
        },
        {
          name: 'A person’s dots',
          line: 'A right set against the department and the position carries a dot.',
        },
        { name: 'The customers’ box', line: 'The four acts in one row, no second row.' },
        {
          name: 'A whole box ticked',
          line: 'Every right is allowed: the tick before the title is ticked.',
        },
        {
          name: 'A whole box empty',
          line: 'No right is allowed: the tick before the title is empty.',
        },
        {
          name: 'A position’s pale dash',
          line: 'Nothing is allowed for sure and one right depends on the department: the tick before the title is the pale dash.',
        },
        { name: 'A box read only', line: 'The ticks, the one before the title too, are disabled.' },
        {
          name: 'A box of one right',
          line: 'The settings’ box has no tick before its title: it would say the same thing twice.',
        },
        {
          name: 'Folded on a phone',
          line: 'A closed row: the title, the rights given as a grey line, the orange dot on its head where a right differs; a press opens the ticks, disabled.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/organisms/RightsBox.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'CheckList',
      takes: [
        {
          prop: 'lines',
          is: 'content',
          line: 'The rules: each its words and whether it is met now.',
        },
      ],
      decides: [
        {
          what: 'A met line’s colour: the success tone.',
          from: [{ table: 'TONES', key: 'success' }],
        },
        { what: 'The size of a line’s mark.', from: [{ table: 'ICON_SIZES', key: 'field' }] },
      ],
      fixes: [
        'Its frame: Mantine’s bordered paper, a line a row.',
        'A met line ticked, one not met marked and dimmed in a square dashed box, never a round one; each is said to a reader of the screen as met or not met, in their language.',
        'Its order: the lines as given.',
      ],
      states: [
        { name: 'None met', line: 'Every line marked and dimmed.' },
        { name: 'Some met', line: 'The lines met ticked in the success tone, the rest dimmed.' },
        { name: 'All met', line: 'Every line ticked.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/atoms/CheckList.test.tsx' },
      followed: { item: 651 },
      used: true,
    },
    {
      part: 'ActionMenu',
      takes: [
        { prop: 'label', is: 'content', line: 'The button’s name, for a reader of the screen.' },
        {
          prop: 'acts',
          is: 'content',
          line: 'The acts: each its words, its icon, what it does and whether it is a danger; on a phone’s sheet the second tap of a double tap takes nothing.',
        },
        {
          prop: 'describedBy',
          is: 'content',
          line: 'The id of the words that describe the button, which a reader of the screen hears after its name.',
        },
        {
          prop: 'opened',
          is: 'meaning',
          line: 'Whether the menu is open, where the parent holds it (so it stays open when the parent draws another form); none lets the menu hold itself.',
        },
        {
          prop: 'onChange',
          is: 'content',
          line: 'What the parent does when the menu opens or closes.',
        },
        {
          prop: 'bare',
          is: 'meaning',
          line: 'Whether it is the sheet alone, with no button, for a parent that opens it from a press elsewhere (a phone’s row); it is open as `opened` says, drawn closed before it opens so the focus goes back to the row.',
        },
      ],
      decides: [
        { what: 'A danger’s colour in the menu.', from: [{ table: 'TONES', key: 'danger' }] },
        { what: 'The size of the button’s dots.', from: [{ table: 'ICON_SIZES', key: 'button' }] },
      ],
      fixes: [
        'Its button: the three dots, in the default look at the height of a small button.',
        'Its order: the plain acts as given, then the dangers; a danger is never filled. On a phone’s sheet a hairline stands between every act, the words are at 500 and the icons grey (a danger’s keep its tone).',
        'Its place: drawn where it stands, never in a portal, so a screen’s markup holds it.',
      ],
      states: [
        { name: 'Plain acts', line: 'Each act with its icon and words.' },
        {
          name: 'With a danger',
          tone: 'danger',
          line: 'The danger last, after a line, in the danger tone.',
        },
      ],
      serves: 'The act that opens the confirm of a delete',
      heldBy: { check: 'ui/src/components/atoms/ActionMenu.test.tsx' },
      followed: { item: 651 },
      used: true,
    },
    {
      part: 'PageTabs',
      takes: [
        {
          prop: 'tabs',
          is: 'content',
          line: 'The tabs: each its name, its words, what it shows when open and, where it has one, its count.',
        },
        { prop: 'value', is: 'content', line: 'The tab that is open; the screen holds it.' },
        { prop: 'onChange', is: 'content', line: 'What the screen does when another is pressed.' },
        {
          prop: 'tally',
          is: 'meaning',
          line: 'On a phone, one row of equal columns, each its count over its name.',
        },
      ],
      decides: [
        {
          what: 'The gap between the line of names and the open panel.',
          from: [{ table: 'SPACING', key: 'lg' }],
        },
      ],
      fixes: [
        'Its line: the names at the start over a rule, in semibold, the open one marked by an underline and its name in the brand’s text colour (the theme’s, for every Tabs).',
        'Its panels: only the open one is drawn, so what a panel reads, it reads when its tab opens.',
        'Its row: the names stand in one row where they fit; where they do not, they wrap onto the next row, each whole, and never scroll sideways.',
        'A tab’s count: a small pill after its name (the open tab’s on the brand’s colour); a tab with none is its name alone, as before.',
      ],
      states: [
        { name: 'First open', line: 'The first tab marked, its panel under the line.' },
        { name: 'With counts', line: 'Each tab’s count as a pill after its name.' },
        { name: 'Another open', line: 'A later tab marked, its panel under the line.' },
        {
          name: 'On a phone',
          line: 'The tab names fill the phone’s width in one row; the chosen one is marked.',
        },
        {
          name: 'Four long tabs, on a phone',
          line: 'Names that do not fit one row wrap onto the next, each whole; one of forty characters wraps inside its own tab.',
        },
        {
          name: 'Tallies, on a phone',
          line: 'One row of equal columns, each its count large over its name.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/organisms/PageTabs.test.tsx' },
      followed: 'yes',
    },
    {
      part: 'SaveBar',
      takes: [
        {
          prop: 'fields',
          is: 'content',
          line: 'The fields that changed; only their number is drawn.',
        },
        {
          prop: 'problem',
          is: 'content',
          line: 'What is missing before it can be saved; none draws none.',
        },
        {
          prop: 'count',
          is: 'content',
          line: 'Whether the bar says how many changes there are (the default); false says only that there are some, for a page whose fields are cards that each hold many.',
        },
        { prop: 'busy', is: 'meaning', line: 'Whether the save is under way.' },
        { prop: 'onUndo', is: 'content', line: 'What Undo does.' },
      ],
      decides: [
        { what: 'The marker’s tone.', from: [{ table: 'TONES', key: 'warning' }] },
        { what: 'The problem’s tone.', from: [{ table: 'TONES', key: 'danger' }] },
      ],
      fixes: [
        'Its place: sticky at the foot of the screen while the form scrolls, above a phone’s menu bar.',
        'Its acts: Undo quiet, then the one main Save, which reads Save on a phone; a problem holds the Save back.',
        'Its count: the words say one change or many, the number alone; the boxes above show which.',
      ],
      states: [
        {
          name: 'Changes',
          tone: 'warning',
          line: 'The count, Undo and Save.',
        },
        {
          name: 'Changes, not counted',
          tone: 'warning',
          line: 'The words “Có thay đổi chưa lưu” in place of the number, Undo and Save.',
        },
        {
          name: 'A problem',
          tone: 'danger',
          line: 'The same, with what is missing under it and Save held back.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/organisms/SaveBar.test.tsx' },
      followed: 'yes',
    },
    {
      part: 'MadeDays',
      takes: [
        {
          prop: 'kind',
          is: 'content',
          line: 'The kind whose days are read: it names the noun in both languages, so a kind to come adds its noun and nothing else.',
        },
        {
          prop: 'readFrom',
          is: 'content',
          line: 'The oldest day read from the newest without a gap; none before the first.',
        },
        { prop: 'to', is: 'content', line: 'The newest day the list covers.' },
        { prop: 'whole', is: 'meaning', line: 'Every day of the list is held.' },
        { prop: 'stopped', is: 'meaning', line: 'The reading stopped at a day it could not read.' },
        { prop: 'onRetry', is: 'content', line: 'What the press does: read the days again.' },
      ],
      decides: [{ what: 'The words’ style.', from: [{ table: 'TYPE', key: 'caption' }] }],
      fixes: [
        'Its three lines: how far back the list is read and that it is not complete yet; the stop, with “Try again”; and the days the list covers once every one is held.',
        'Its use: over a list that is read in days, whose count, sum and “there is none” are not drawn until the line says the list is whole.',
      ],
      states: [
        {
          name: 'Growing',
          line: 'How far back the list is read so far, spoken as a status.',
        },
        {
          name: 'Stopped',
          tone: 'warning',
          line: 'The reading stopped at a day it could not read, with the press to try again.',
        },
        { name: 'Whole', line: 'The days the list covers.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/parts/MadeDays.test.tsx' },
      followed: 'yes',
    },
    {
      part: 'CameraView',
      takes: [
        {
          prop: 'camera',
          is: 'meaning',
          line: 'The page’s way to the device’s camera, asked once as the view opens; none is a camera that is missing.',
        },
        {
          prop: 'onShot',
          is: 'meaning',
          line: 'What the shutter does: the page is handed the video element and draws its frame before it returns.',
        },
        { prop: 'onClose', is: 'meaning', line: 'What “Đóng” does: the page closes the view.' },
        {
          prop: 'onFile',
          is: 'meaning',
          line: 'What the press does where the camera is refused or missing: the page leads on to the phone’s own camera app.',
        },
        {
          prop: 'taken',
          is: 'meaning',
          line: 'The picture the shutter took, null while it is being made, with what “Dùng ảnh này” and “Chụp lại” do; none shows the camera.',
        },
        {
          prop: 'contained',
          is: 'meaning',
          line: 'Keeps the view inside the box it stands in, as the gallery’s states do; none covers the whole screen.',
        },
        {
          prop: 'cancelled',
          is: 'meaning',
          line: 'The delivery was cancelled: the live picture asks for the goods, not for delivered goods.',
        },
      ],
      decides: [],
      fixes: [
        'Its look: the whole screen on a dark ground, the live picture whole (never cropped), “Đóng” at the top and the one line and the shutter at the foot; a taken picture whole between them, covered by nothing.',
        'Its presses: the shutter is round and 72 px, “Đóng” and the press to the phone’s camera app are 44 px or more; after the shot “Chụp lại” and “Dùng ảnh này”, side by side or one over the other, take the shutter’s place.',
        'Its words: the line says opening, live, refused or none; refused and none take the shutter away and offer the phone’s own camera app.',
        'Its stream: stopped on the shot, on Close and when the view is left; a retake opens a new one.',
      ],
      states: [
        {
          name: 'Opening',
          line: 'The camera is asked for and has not answered; the shutter waits.',
        },
        { name: 'Live', line: 'The picture is shown whole, with the shutter ready.' },
        {
          name: 'Refused',
          line: 'The driver or the browser said no: the line asks to allow the camera and one press leads to the phone’s own camera app.',
        },
        {
          name: 'No camera',
          line: 'The device has none to use: the line says so and the same press leads on.',
        },
        {
          name: 'Taken',
          line: 'The picture as it will be sent, to be used or taken again; “Dùng ảnh này” has the focus.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/organisms/CameraView.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'PageFoot',
      takes: [
        {
          prop: 'message',
          is: 'content',
          line: 'The line over the acts: a failure or an error; none draws none.',
        },
        { prop: 'main', is: 'content', line: 'The one main act, the save.' },
        {
          prop: 'quiet',
          is: 'content',
          line: 'The act beside it: the way out, or another way on; none draws none.',
        },
        { prop: 'pinned', is: 'meaning', line: 'That it is pinned at every width.' },
        {
          prop: 'overBar',
          is: 'meaning',
          line: 'That on a phone it is pinned over the company’s bar, which stays.',
        },
        {
          prop: 'unheld',
          is: 'meaning',
          line: 'That its presses are meant again and again at one place (“Hoàn tác”), so a second tap is not held off.',
        },
        {
          prop: 'label',
          is: 'content',
          line: 'The presses’ name as one group for a reader of the screen; none names no group.',
        },
      ],
      decides: [{ what: 'The gap between its lines.', from: [{ table: 'SPACING', key: 'xs' }] }],
      fixes: [
        'Its place: the page’s last block from a tablet’s width; on a phone pinned to the foot of the screen, over the keyboard while one is open, with the page padded by its height.',
        'Its acts: from a tablet’s width one row at the end, the message over it, the quiet act first and the main last, each as wide as its words; on a phone one row in equal halves, the quiet act at the left and the main at the right, one a line with the main on top where a name does not fit its half; one act alone takes the width.',
        'Its use: only on a page that has no bar of its own under it, since a bar and a pinned foot would stack.',
        'A double tap: where a press of a phone’s foot, bottom bar or camera was, a second tap within half a second takes nothing; a foot whose press is meant again and again is `unheld`.',
      ],
      states: [
        {
          name: 'In the page',
          line: 'The message, then one row at the end: the quiet act, then the main one; not pinned.',
        },
        {
          name: 'On a phone',
          line: 'The message, then the quiet act and the main one side by side, pinned to the foot of the phone, over a line.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/organisms/PageFoot.test.tsx' },
      followed: 'yes',
    },
    {
      part: 'NoteMark',
      takes: [
        {
          prop: 'kind',
          is: 'meaning',
          line: 'Which mark a delivery note wears: `late` (“Quá hạn”, amber with dark words, a clock), `urgent` (“Gấp”, the danger’s solid with white words, a bolt), `unsent` (“Chưa gửi ảnh”, amber with dark words, a crossed cloud: a photo still on the device) or `changed` (“Vừa đổi”, an information’s blue with white words, a pencil: changed since its driver last opened it). Its words are the dictionary’s.',
        },
        {
          prop: 'words',
          is: 'content',
          line: 'The words in place of the mark’s own (the home’s count, its row already naming the mark); none draws the mark’s word.',
        },
      ],
      decides: [
        {
          what: 'Its ground: the late mark’s amber, of the warning’s hue (dark words), the danger’s solid or an information’s blue (white words).',
          from: [
            { table: 'TONES', key: 'warning' },
            { table: 'TONES', key: 'danger' },
          ],
        },
      ],
      fixes: [
        'Its look: a solid pill with its words at weight 700 and an icon before them, never the pale badge of a status; it is not a status, so it never stands in `StatusBadge`’s place.',
        'Its place: before the number on a phone’s row, after the badge in a table, at the right of the number on a page; a late mark exists only on a waiting note.',
        'Its words are never cut: one line at every width.',
      ],
      states: [
        { name: 'Late', line: 'A waiting note past its day: “Quá hạn” on amber.' },
        { name: 'Urgent', line: 'A note marked urgent: “Gấp” on the danger’s solid.' },
        {
          name: 'A count in place of the word',
          line: 'A count given in place of the mark’s word.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: 'review',
      followed: 'yes',
    },
    {
      part: 'StopNumber',
      takes: [
        {
          prop: 'n',
          is: 'content',
          line: 'The note’s number on the road; left out, a quiet dot in the same room.',
        },
      ],
      decides: [],
      fixes: [
        'Its look: a circle of 24, dark ink on grey, its figure at weight 700; it grows with a phone’s text size.',
        'Its place: before the customer’s name or the note’s number, on the first line; it never shrinks.',
      ],
      states: [
        { name: 'A stop', line: 'The number, read “Điểm giao 2”.' },
        { name: 'No number', line: 'A dot, said to no reader: the address has no point.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: 'review',
      followed: 'yes',
    },
    {
      part: 'BottomBar',
      takes: [
        {
          prop: 'children',
          is: 'content',
          line: 'The presses, in one row: the first is the back press (square), the last is the main press and fills the rest. One child is the main press alone.',
        },
        {
          prop: 'column',
          is: 'meaning',
          line: 'The width of the page’s content column in px, for a page whose content is held to one: at a PC (1200 and up) the presses sit in a column of that width, centred under the content; with none, or on a phone and a tablet, the presses run the bar’s whole width.',
        },
        { prop: 'note', is: 'content', line: 'What must stay in view over the presses.' },
      ],
      decides: [],
      fixes: [
        'Its place: fixed at the foot of the screen, white, a line above it, over the page; a block as tall as the bar is drawn in the page’s flow so nothing hides behind it.',
        'While it is drawn the phone’s own bottom bar is left out.',
        'Its use: a page whose foot holds its way back beside its main action (a window that creates, the driver’s note).',
      ],
      states: [
        {
          name: 'On a phone',
          line: 'The back press square at the left and the main press filling the rest.',
        },
        {
          name: 'With a note, on a phone',
          line: 'A strip over the presses says what must stay in view.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: 'review',
      followed: 'yes',
    },
    {
      part: 'RecordTop',
      takes: [
        {
          prop: 'back',
          is: 'content',
          line: 'The way back: the list’s address, its name for a reader of the screen and the word beside the chevron; none while an edit that would be lost is open.',
        },
        { prop: 'acts', is: 'content', line: '“⋯”, or “Hủy” while the record is edited.' },
        {
          prop: 'editing',
          is: 'meaning',
          line: 'Whether the record is edited: a focus the press left goes to the row’s act.',
        },
        {
          prop: 'before',
          is: 'meaning',
          line: 'The path the browser’s back would show: where it is the list’s, the way back takes that back.',
        },
      ],
      decides: [],
      fixes: [
        'Its place: on top of a phone’s record page, staying there as the page scrolls, edge to edge with a line under it.',
        'The way back: the browser’s back where the list is the page before, else the list’s own address.',
        'Its layer: over the foot’s, so that the “⋯” sheet opens over the foot; no window is drawn inside it.',
      ],
      states: [
        {
          name: 'On a phone',
          line: 'The chevron and the list’s name at the left, “⋯” at the right.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/organisms/RecordTop.test.tsx' },
      followed: 'yes',
    },
    {
      part: 'Dialog',
      takes: [
        { prop: 'opened', is: 'meaning', line: 'Whether it is open over its page.' },
        { prop: 'onClose', is: 'content', line: 'What it does when it is closed.' },
        { prop: 'title', is: 'content', line: 'Its title.' },
        {
          prop: 'whole',
          is: 'content',
          line: 'A code inside its title, never broken across two lines.',
        },
        {
          prop: 'subject',
          is: 'content',
          line: 'The line under the title, who or what it is about.',
        },
        {
          prop: 'acts',
          is: 'content',
          line: 'The foot’s acts: the one main (given a colour a company picked, it is filled in it, never in a danger; given `outlined`, drawn outlined, as it finishes nothing), the others before it, and whether the main is a danger, which is set at the start; given none, it has no foot.',
        },
        {
          prop: 'problem',
          is: 'content',
          line: 'What went wrong, said inside it; none says none.',
        },
        {
          prop: 'confirm',
          is: 'content',
          line: 'For a confirm: the tone and icon of its tile, which starts the title row, and the lines of what will happen.',
        },
        {
          prop: 'sheet',
          is: 'meaning',
          line: 'Whether, on a phone, it is a bottom sheet as tall as what it holds rather than the whole screen.',
        },
        {
          prop: 'wide',
          is: 'meaning',
          line: 'Whether, from 768, it is wide enough to hold two columns, never over the screen; on a phone it is the whole screen as any dialog.',
        },
        {
          prop: 'hold',
          is: 'meaning',
          line: 'Whether it stays until an act is taken: no close, no click outside, no escape.',
        },
        {
          prop: 'mainFirst',
          is: 'meaning',
          line: 'Whether it opens with its main act focused in place of its first box, where the boxes come filled in and the act can be pressed.',
        },
        {
          prop: 'quiet',
          is: 'meaning',
          line: 'Whether it opens with no box focused, where a box’s list or the keyboard would open over what the window shows; a press on a box does as usual.',
        },
        {
          prop: 'children',
          is: 'content',
          line: 'What it holds: the fields and words of its act.',
        },
      ],
      decides: [
        {
          what: 'Its title and header: large at the emphasis weight, the legacy’s padding.',
          from: [
            { table: 'TOKENS', key: 'dialogTitle' },
            { table: 'TOKENS', key: 'dialogHeader' },
            { table: 'TOKENS', key: 'dialogSubjectGap' },
            { table: 'TOKENS', key: 'dialogSubjectLine' },
            { table: 'WEIGHTS', key: 'emphasis' },
          ],
        },
        {
          what: 'A full-screen form’s title on a phone: the page title’s size and weight, a hairline above the pinned foot.',
          from: [{ table: 'TOKENS', key: 'dialogTitleScreen' }],
        },
        {
          what: 'A confirm’s sentence: 14 px, grey.',
          from: [{ table: 'TYPE', key: 'confirmLine' }],
        },
        {
          what: 'A confirm tile’s colour, from its tone.',
          from: [{ table: 'TONES', key: 'danger' }],
        },
        {
          what: 'A confirm tile’s size.',
          from: [{ table: 'SIZES', key: 'dialogTile' }],
        },
        {
          what: 'A wide dialog’s width.',
          from: [{ table: 'SIZES', key: 'dialogWide' }],
        },
        { what: 'The subject’s style: a dimmed note.', from: [{ table: 'TYPE', key: 'caption' }] },
        { what: 'The gap between its foot’s buttons.', from: [{ table: 'SPACING', key: 'xs' }] },
      ],
      fixes: [
        'Its place: centred from 768, and the whole screen below it (`PHONE_QUERY`), with the foot at the bottom, or a bottom sheet where it is given `sheet`.',
        'Its foot: the others before the main on a computer, the main last; on a phone each button at full width with the main on top, under a hairline over the pinned foot.',
        'Its main is pressed by Enter in a field, and a danger main is the one red button.',
        'Its markup: drawn where it stands, never in a portal, so a screen’s markup holds it; it sits outside any form of its page, since it is a form itself.',
        'Its close button: named in the language shown.',
        'Given `sheet`, on a phone it is a bottom sheet as tall as what it holds (never over nine tenths of the screen) in place of the whole screen, with the grab handle, the title row and the close of every bottom sheet.',
      ],
      states: [
        { name: 'A form', line: 'A subject, fields and a foot of a cancel and a main.' },
        {
          name: 'A form with a fold',
          line: 'The fields always asked, and under them a folded block of the rest, closed until a press opens it.',
        },
        {
          name: 'A made value shown once',
          line: 'The value in its framed card with its copy button, and “Done” as the one act.',
        },
        {
          name: 'As a bottom sheet',
          line: 'On a phone, where the dialog is given `sheet`: rising from the bottom as tall as what it holds, the page dimmed behind it, the buttons at full width.',
        },
        {
          name: 'A confirm',
          tone: 'danger',
          line: 'The tile at the start of the title row, beside the title and its subject, then the lines of what will happen, the last press a danger.',
        },
        { name: 'A refusal', tone: 'danger', line: 'The problem said inside it, over the foot.' },
        {
          name: 'A main in a colour',
          line: 'The foot’s main filled in the colour a company picked for the act, not a danger.',
        },
        { name: 'On a phone', line: 'The whole screen, its buttons at full width.' },
        {
          name: 'A count of goods',
          line: 'A product each, its boxes at what is ordered; the foot outlined until each is counted, with one press that counts them all.',
        },
        {
          name: 'A shortage’s answers',
          line: 'A sheet of the answers, nothing chosen, the press waiting for a choice.',
        },
      ],
      serves: 'A page has one main action',
      heldBy: { check: 'ui/src/components/organisms/Dialog.test.tsx' },
      followed: { item: 651 },
      used: true,
    },
    {
      part: 'ActionRow',
      takes: [
        {
          prop: 'children',
          is: 'content',
          line: 'The block’s buttons, `ActionButton`s, in the order they are read.',
        },
      ],
      decides: [{ what: 'The gap between its buttons.', from: [{ table: 'SPACING', key: 'sm' }] }],
      fixes: [
        'Their side: the end of the block, the right on a page read from the left.',
        'Their order: as given, the first at the start of the row; on a phone the main one and a danger first, in the order given, then the others as given, one under another, each at the block’s full width.',
        'Its width: the whole block, whatever the stack around it keeps its children at, so the side holds in every block.',
        'Drawn by the screens’ 26 button rows; the two `Group`s left in a table’s line (the clients list and the colleagues list) keep their own tighter gap and no wrap, since a table cell needs both.',
      ],
      states: [
        { name: 'Two or more', line: 'The buttons in a row, in order, at the end of the block.' },
        { name: 'One', line: 'A single button, at the end of the block.' },
        {
          name: 'On a phone',
          line: 'The buttons one under another at full width, the main one first.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/design-system/guideline.test.ts' },
      followed: { item: 651 },
      used: true,
    },
    {
      part: 'TickGroup',
      takes: [
        { prop: 'label', is: 'content', line: 'The group’s name, beside its own tick.' },
        {
          prop: 'items',
          is: 'content',
          line: 'The items: each its key, its words and whether it is ticked.',
        },
        {
          prop: 'onChange',
          is: 'content',
          line: 'What it does when an item is ticked or cleared, by its key; the group’s own tick calls it once for each item.',
        },
      ],
      decides: [
        { what: 'The gap between its ticks.', from: [{ table: 'SPACING', key: 'xs' }] },
        {
          what: 'The items’ box: its padding, its indent and its tint.',
          from: [
            { table: 'SPACING', key: 'sm' },
            { table: 'SPACING', key: 'lg' },
            { table: 'ROLES', key: 'surface-sunken' },
          ],
        },
      ],
      fixes: [
        'The group’s tick: ticked when every item is, a dash when some are, empty when none; pressed, it ticks all, or clears all when all were ticked.',
        'Its items: in the order given, each its own tick, under the group’s.',
        'Its ticks are square boxes, never round: a round control means one of several, a square one means any number.',
      ],
      states: [
        { name: 'All ticked', line: 'The group’s tick is ticked, every item ticked.' },
        { name: 'Some ticked', line: 'The group’s tick shows a dash.' },
        { name: 'None ticked', line: 'The group’s tick is empty.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/molecules/TickGroup.test.tsx' },
      followed: { item: 651 },
    },
    {
      part: 'OpenableRow',
      takes: [
        { prop: 'name', is: 'content', line: 'The row’s name.' },
        {
          prop: 'slot',
          is: 'content',
          line: 'A department’s colour slot, 1 to 9: its name is drawn in `--credo-dept-<slot>`, as on every other screen; none draws the name in the page’s ink.',
        },
        {
          prop: 'note',
          is: 'content',
          line: 'A count or a short note at the end; none draws none.',
        },
        { prop: 'mark', is: 'content', line: 'A word in a tag beside the name; none draws none.' },
        {
          prop: 'tick',
          is: 'content',
          line: 'A tick at the end with its name, the words it shows beside it and what it does; none draws none.',
        },
        { prop: 'open', is: 'meaning', line: 'Whether the row is open: the screen holds it.' },
        { prop: 'onToggle', is: 'content', line: 'What the pencil does.' },
        {
          prop: 'openLabel',
          is: 'content',
          line: 'The pencil’s words, for whoever cannot see it.',
        },
        { prop: 'children', is: 'content', line: 'What opens under the row.' },
      ],
      decides: [
        {
          what: 'Its padding and the gap between its parts.',
          from: [
            { table: 'SPACING', key: 'xs' },
            { table: 'SPACING', key: 'sm' },
          ],
        },
        { what: 'The line above what opens.', from: [{ table: 'ROLES', key: 'border' }] },
        { what: 'The pencil’s size.', from: [{ table: 'ICON_SIZES', key: 'field' }] },
        {
          what: 'Its name’s weight and its note’s look.',
          from: [
            { table: 'TYPE', key: 'bodyStrong' },
            { table: 'TYPE', key: 'caption' },
          ],
        },
      ],
      fixes: [
        'The pencil: at the end, drawn for each row, saying whether it is open.',
        'What opens: under the row, only while it is open.',
        'A row with a tick, at every width: the name on a line of its own with the pencil at its end, the mark in a light tag, the note and the tick with its words on a line under it.',
        'What opens, on a phone: a full-screen step with the row’s name as its title and “Done” at its foot, in place of the box under the row; from 768 under the row.',
      ],
      states: [
        { name: 'Closed', line: 'The name, its note and the pencil.' },
        {
          name: 'A department',
          line: 'The name in its colour’s words, then its note and the pencil.',
        },
        {
          name: 'With a tick',
          line: 'The name and the pencil, under them the mark in a light tag and the tick with its words, at every width.',
        },
        { name: 'Open', line: 'What the screen puts under the row, under a line.' },
        {
          name: 'Open, refused',
          line: 'What opens holds a message saying why the act is refused.',
        },
        {
          name: 'Open, on a phone',
          line: 'A press on the row opens what it holds as a full-screen step: the row’s name its title, the boxes, and “Done” at the foot closing it; nothing is saved by it.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/molecules/OpenableRow.test.tsx' },
      followed: 'yes',
    },
    {
      part: 'RowList',
      takes: [
        { prop: 'rows', is: 'content', line: 'The rows, each an `OpenableRow`.' },
        {
          prop: 'addLabel',
          is: 'content',
          line: 'The words of the act that adds a row; left out with `onAdd` where the list is fixed.',
        },
        { prop: 'onAdd', is: 'content', line: 'What the add does; left out with `addLabel`.' },
        {
          prop: 'empty',
          is: 'content',
          line: 'The words shown in place of the rows when there are none.',
        },
      ],
      decides: [
        { what: 'Its lines.', from: [{ table: 'ROLES', key: 'border' }] },
        { what: 'The gap between the rows and the add.', from: [{ table: 'SPACING', key: 'sm' }] },
        { what: 'The add’s icon.', from: [{ table: 'ICON_SIZES', key: 'button' }] },
        { what: 'The empty words’ look.', from: [{ table: 'TYPE', key: 'caption' }] },
      ],
      fixes: [
        'Its rows: in the order given, a hairline above the first and between each, and under the last only where the add follows it, in no frame.',
        'Its add: a quiet act with a plus, under the rows, drawn also when there are no rows, and not at all where the list is given none.',
      ],
      states: [
        { name: 'Full', line: 'The rows between hairlines, the add under it.' },
        {
          name: 'Fixed',
          line: 'One row between hairlines, no add under it: a list the person cannot grow.',
        },
        { name: 'Empty', line: 'The words that say there are none, the add under them.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/organisms/RowList.test.tsx' },
      followed: 'yes',
    },
    {
      part: 'ValueBadge',
      takes: [
        {
          prop: 'value',
          is: 'content',
          line: 'The value’s words (a choice’s option): drawn as they are, in plain case.',
        },
      ],
      decides: [],
      fixes: [
        'Its tone: the brand’s light shade as the ground and its deep shade as the words (`variant="light"`), the same for every value; never a solid fill and no hue per value.',
        'Its size: the small chip at 12 px in plain case at every width, so it fits a row’s one muted line; its word is never cut (one wider than its line is the line’s width with an ellipsis).',
        'Its missing value: none; a screen draws the italic placeholder instead.',
        'It is never a person’s department or position: those are `UnitWords`.',
      ],
      states: [{ name: 'A value', line: 'Two choices of a list, one tone.' }],
      serves: 'A screen picks parts, never a style',
      heldBy: 'review',
      followed: 'yes',
      used: true,
    },
    {
      part: 'UnitWords',
      takes: [
        {
          prop: 'department',
          is: 'content',
          line: 'The department’s name; none (null) draws the dictionary’s “no department” words, plain, in the placeholder’s grey.',
        },
        {
          prop: 'slot',
          is: 'content',
          line: 'The department’s colour slot, 1 to 9: its name is drawn in `--credo-dept-<slot>`; not given, in the secondary text’s grey.',
        },
        {
          prop: 'position',
          is: 'content',
          line: 'The position’s name, after a “ · ” in the secondary text’s grey; none draws nothing, no placeholder.',
        },
        {
          prop: 'locked',
          is: 'meaning',
          line: 'Whether the person is locked: the department’s name is then drawn in the secondary text’s grey, not its colour.',
        },
        {
          prop: 'before',
          is: 'content',
          line: 'A head’s plain words (a short name, a code) ahead of the unit, then a “ · ”; none draws the unit alone.',
        },
        {
          prop: 'noneHidden',
          is: 'meaning',
          line: 'Whether the company holds no department: the missing department then draws no words and no separator, and a person with neither draws `before` alone or nothing.',
        },
      ],
      decides: [
        { what: 'The department’s weight.', from: [{ table: 'WEIGHTS', key: 'emphasis' }] },
        {
          what: 'The position’s, the separator’s and a locked department’s grey.',
          from: [{ table: 'ROLES', key: 'text-muted' }],
        },
      ],
      fixes: [
        'It takes the size and the line it stands in, in a row, a table’s cell, a head’s line or a card’s field; it draws words, never a badge.',
        'Each word is its own element, so a lookup by the department’s or the position’s words finds it.',
        'The words give way to nothing: they wrap and are never cut; a line breaks between the department and the position, never inside either, and the separator stays at the department’s end (the app’s words for no department too).',
        'Its missing department is one plain phrase, never italic, in the placeholder’s grey (4.5 to 1 on white); its missing position is nothing.',
      ],
      states: [
        { name: 'Both', line: 'The department in its colour, then the position in grey.' },
        { name: 'Locked', line: 'The department in the secondary grey, a locked person’s.' },
        {
          name: 'No department',
          line: 'The dictionary’s words, plain and grey, and the position after them.',
        },
        { name: 'No position', line: 'The department alone.' },
        {
          name: 'Narrow place',
          line: 'Where both do not fit, the position moves whole under the department, never broken across two lines.',
        },
        {
          name: 'No department, narrow place',
          line: 'The dictionary’s words balanced over two lines with the separator at their end, the position under them; a line never starts with the separator.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/atoms/UnitWords.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'PersonAvatar',
      takes: [
        {
          prop: 'name',
          is: 'content',
          line: 'The person’s name: the photo’s words (and the colour where no slot is given: the slot the name hashes to).',
        },
        {
          prop: 'slot',
          is: 'content',
          line: 'The colour slot (1 to 9) of the person’s department, its words’ own: the avatar is that colour; null, a person with none, draws a white avatar in a dashed ring; not given, the slot the name hashes to.',
        },
        {
          prop: 'locked',
          is: 'meaning',
          line: 'The person is locked: the avatar is pale grey with a small padlock at its corner, whatever their department.',
        },
        {
          prop: 'nameless',
          is: 'meaning',
          line: 'The person is not named yet (their name is their code): the person icon is drawn in place of the letter, about half the circle at each place.',
        },
        {
          prop: 'letters',
          is: 'content',
          line: 'The letter drawn when there is no photo: the first letter of the given name, the name’s last word.',
        },
        {
          prop: 'photo',
          is: 'content',
          line: 'The person’s photo; none, or null, draws the letters.',
        },
        {
          prop: 'place',
          is: 'meaning',
          line: 'Where it sits: a table’s row, a phone list’s row, or the person’s page.',
        },
        {
          prop: 'onChange',
          is: 'content',
          line: 'The act of changing the photo; with none given, no camera is drawn.',
        },
      ],
      decides: [
        {
          what: 'Its size, from where it sits.',
          from: [
            { table: 'SIZES', key: 'avatarRow' },
            { table: 'SIZES', key: 'avatarList' },
            { table: 'SIZES', key: 'avatarPage' },
            { table: 'SIZES', key: 'avatarPagePhone' },
          ],
        },
        {
          what: 'The size of the person icon of a person not named yet, from where it sits.',
          from: [
            { table: 'SIZES', key: 'avatarIconRow' },
            { table: 'SIZES', key: 'avatarIconList' },
            { table: 'SIZES', key: 'avatarIconPage' },
            { table: 'SIZES', key: 'avatarIconPagePhone' },
          ],
        },
        { what: 'The size of the camera’s icon.', from: [{ table: 'ICON_SIZES', key: 'inline' }] },
      ],
      fixes: [
        'Its colour: its department’s (`--credo-dept-<slot>`, its words’ own), its letter white, so the avatar and the department’s words beside it match. No department: a white avatar in a 1.5-px dashed ring (`--credo-border-strong`), its letter muted. Locked: pale grey (`--credo-avatar-off`), its letter muted, a small padlock. Where the slot is not given, the one the name hashes to, a colour of the same nine.',
        'Its corners: round at every place.',
        'Its place in the reading: its letters are a mark beside the name, which a reader of the screen skips; its photo is named by the person.',
        'Its camera: a round button at the bottom corner in the default look, named for what it does in the language shown, drawn only where an act is given.',
      ],
      states: [
        { name: 'A photo', line: 'The photo, at each place.' },
        {
          name: 'A department',
          line: 'The avatar beside its department’s words, the nine colours of the company: each the words’ own.',
        },
        {
          name: 'No department',
          line: 'A person with none: a white avatar in a dashed ring, at each place.',
        },
        {
          name: 'Locked',
          line: 'A locked person: pale grey with a muted letter and a small padlock at its corner, at each place.',
        },
        {
          name: 'One letter',
          line: 'The first letter of the given name, the last word of the name, on the department’s colour, at each place.',
        },
        {
          name: 'A name of one word',
          line: 'The first letter of that word on the department’s colour, at each place.',
        },
        {
          name: 'Not named yet',
          line: 'A person who has only a code: the person icon in place of the letter, at each place, about half the circle.',
        },
        { name: 'A camera', line: 'The photo with the camera at its corner, a press changing it.' },
        {
          name: 'On a phone',
          line: 'The picture of a person’s page at the phone’s width: a circle of 72 px, smaller than a PC’s.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/atoms/PersonAvatar.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'PhotoPreview',
      takes: [
        {
          prop: 'name',
          is: 'content',
          line: 'The person’s name: the picture’s words, and what the tone is made from.',
        },
        {
          prop: 'letters',
          is: 'content',
          line: 'The letters drawn where there is no picture, one or two.',
        },
        {
          prop: 'photo',
          is: 'content',
          line: 'The picture as it will be kept; none, or null, draws the letters.',
        },
        {
          prop: 'slot',
          is: 'content',
          line: 'The colour slot of the person’s department, as its words are drawn: the letters sit on its colour, the one the page and the list draw; null is none, and not given the colour the name hashes to.',
        },
        {
          prop: 'nameless',
          is: 'meaning',
          line: 'Whether the person is not named yet: the person icon stands for the letters, as in the list.',
        },
        {
          prop: 'chosen',
          is: 'meaning',
          line: 'Whether a new picture is chosen: the large picture’s words, that it will be saved, show only then.',
        },
      ],
      decides: [
        {
          what: 'The gap between the two pictures.',
          from: [{ table: 'SPACING', key: 'lg' }],
        },
      ],
      fixes: [
        'Its pair: the large picture, which is the avatar of the person’s page, and the small circle, which is the avatar of a list’s row.',
        'Its order: the large picture first and the circle after it, in one row at every width, each centred in its half and named for a reader of the screen, the circle level with the large picture’s middle.',
      ],
      states: [
        { name: 'A photo', line: 'The picture, as the large picture and as the circle.' },
        { name: 'Letters', line: 'The letters on a tone, as the large picture and as the circle.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/molecules/PhotoPreview.test.tsx' },
      followed: 'yes',
    },
    {
      part: 'Fold',
      takes: [
        { prop: 'title', is: 'content', line: 'The fold’s name, shown on its press.' },
        {
          prop: 'heading',
          is: 'content',
          line: 'Drawn on the closed head in place of the name’s words, which still name the press.',
        },
        {
          prop: 'line',
          is: 'content',
          line: 'A line under the name that says what the fold holds.',
        },
        {
          prop: 'lineEmpty',
          is: 'meaning',
          line: 'The fold holds nothing: its line is set in italic.',
        },
        {
          prop: 'lineTwo',
          is: 'meaning',
          line: 'The line names several things and may take two lines.',
        },
        {
          prop: 'titleProps',
          is: 'content',
          line: 'The name’s text style, a row title for a section of a list.',
        },
        {
          prop: 'danger',
          is: 'meaning',
          line: 'The fold holds a dangerous act: its name is in the danger tone.',
        },
        {
          prop: 'open',
          is: 'meaning',
          line: 'Holds the fold open, as a plain title with no press, while the screen is edited.',
        },
        { prop: 'startOpen', is: 'meaning', line: 'Draws the fold open when it first appears.' },
        {
          prop: 'reveal',
          is: 'meaning',
          line: 'Opens the fold the moment it turns true (a box inside is refused), and again each time a count of refused presses rises; the person may close it again.',
        },
        {
          prop: 'ruled',
          is: 'meaning',
          line: 'The fold is a row of a list: a thin line under it only, the next row’s line being its top.',
        },
        {
          prop: 'last',
          is: 'meaning',
          line: 'Whether it is the last thing inside what draws its own line under it, so it draws none.',
        },
        {
          prop: 'call',
          is: 'content',
          line: 'The call of the number the line says: drawn right after the number on the line’s row, outside the press, only while the row is closed with its line.',
        },
        { prop: 'children', is: 'content', line: 'What is inside: the fields it hides.' },
        { prop: 'first', is: 'meaning', line: 'The first of a window’s folds: no line over it.' },
      ],
      decides: [
        { what: 'The name’s weight.', from: [{ table: 'WEIGHTS', key: 'emphasis' }] },
        { what: 'The line’s style: a dimmed note.', from: [{ table: 'TYPE', key: 'caption' }] },
      ],
      fixes: [
        'Its frame: Mantine’s accordion with one item as a row across the full width with a thin line above and below and no box, or ruled as a row of a list (a line under it); the chevron at the end.',
        'Its press: the whole head, 44 px tall at least, which says whether it is open to a reader of the screen; it is named by the title alone. The line is drawn only while the fold is closed, and is then the press’s description.',
      ],
      states: [
        {
          name: 'Closed',
          line: 'The name and its line, the fields hidden until a press opens them.',
        },
        { name: 'Open', line: 'The fields shown under the name, the line left out.' },
        {
          name: 'One fact, open',
          line: 'A row whose content is the one fact its line says: open, the line is left out and the fact is said once.',
        },
        {
          name: 'A number and its call',
          line: 'A closed row whose line is a number: the call right after it, a press of its own.',
        },
        {
          name: 'A row of a list',
          line: 'A section of a record on a phone: ruled, its name a row title.',
        },
        { name: 'Nothing held', line: 'The line in italic: the section holds nothing yet.' },
        { name: 'Held open', line: 'A plain title with no arrow and no press, the fields shown.' },
        { name: 'In red', line: 'The danger zone’s row: its name in the danger tone.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/atoms/Fold.test.tsx' },
      followed: 'yes',
    },
    {
      part: 'RecordCode',
      takes: [
        { prop: 'code', is: 'content', line: 'The record’s code.' },
        {
          prop: 'to',
          is: 'content',
          line: 'The record’s page inside the app; none draws the code alone.',
        },
        {
          prop: 'onClick',
          is: 'content',
          line: 'What a press on the link does besides following it (a list opens the record’s quick view); none leaves the link as it was.',
        },
        {
          prop: 'onPhone',
          is: 'meaning',
          line: 'That no row around it is the press, so the code is a link on a phone too; left out, no link there.',
        },
      ],
      decides: [{ what: 'The code’s style.', from: [{ table: 'TYPE', key: 'bodyStrong' }] }],
      fixes: ['Its face: the code face, a link where it has an address.'],
      states: [
        { name: 'A link', line: 'The code as a link.' },
        { name: 'The code alone', line: 'The code as text.' },
        {
          name: 'On a phone',
          line: 'The code in the code face with no link: the row it sits in is the press.',
        },
        { name: 'A link on a phone', line: 'With `onPhone`, the code a link, a press of `PRESS`.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/atoms/RecordCode.test.tsx' },
      followed: 'yes',
    },
    {
      part: 'IconAction',
      takes: [
        {
          prop: 'label',
          is: 'content',
          line: 'The act’s words: the name a reader of the screen hears and the tip under the pointer.',
        },
        { prop: 'icon', is: 'content', line: 'The picture that stands for the act.' },
        { prop: 'onClick', is: 'content', line: 'The act it performs when pressed.' },
        {
          prop: 'href',
          is: 'content',
          line: 'An address outside the app, as a phone call’s `tel:`: it is then a link.',
        },
        {
          prop: 'describedBy',
          is: 'content',
          line: 'The id of the words that describe it, which a reader of the screen hears after its name.',
        },
        {
          prop: 'framed',
          is: 'meaning',
          line: 'That it stands among buttons and wears the default look, not the bare one of a table’s row.',
        },
        {
          prop: 'to',
          is: 'content',
          line: 'An address in the app: it is then a router link.',
        },
        {
          prop: 'main',
          is: 'meaning',
          line: 'That it is a record’s main act (approving a waiting company) and is drawn filled, the one filled act of its row.',
        },
        {
          prop: 'accent',
          is: 'meaning',
          line: 'That it is a phone title row’s main act: the bare icon in the brand’s colour, never filled.',
        },
        { prop: 'disabled', is: 'meaning', line: 'That the act is held: drawn, and no press.' },
        {
          prop: 'busy',
          is: 'meaning',
          line: 'That the act is at work: a spinner in place of the icon and no second press.',
        },
        { prop: 'danger', is: 'meaning', line: 'That the act takes away: drawn red.' },
      ],
      decides: [],
      fixes: [
        'Its size: the height of a small input from 1200, so it lines up with the menu button beside it, and 44 px square below 1200 (a phone and a tablet).',
        'Its tip: drawn where it stands, never in a portal, so a screen’s markup holds it.',
      ],
      states: [
        { name: 'An act', line: 'An icon pressed, named by its words.' },
        { name: 'A call', line: 'A framed icon that follows a `tel:` address.' },
        { name: 'A held act', line: 'A framed icon drawn dimmed, which no press acts on.' },
        { name: 'A busy act', line: 'A bare icon replaced by a spinner while the act is at work.' },
        { name: 'A main act', line: 'A filled icon: the record’s main act.' },
        {
          name: 'A title row’s add',
          line: 'A bare icon in the brand’s colour, following an address in the app.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/atoms/IconAction.test.tsx' },
      followed: { item: 651 },
      used: true,
    },
    {
      part: 'Tooltip',
      takes: [
        { prop: 'label', is: 'content', line: 'The name shown under the pointer.' },
        {
          prop: 'withArrow',
          is: 'meaning',
          line: 'That the bubble points at what it names with an arrow.',
        },
        {
          prop: 'withinPortal',
          is: 'meaning',
          line: 'Whether the bubble is drawn in a portal or where the part stands; false keeps a screen’s markup holding it.',
        },
        { prop: 'children', is: 'content', line: 'The one element it names, drawn as it is.' },
      ],
      decides: [],
      fixes: [
        'Where it shows: only at a width that is not a phone’s and on a device that hovers; otherwise it draws nothing but its child.',
        'Its look and its timing, in one place: Mantine’s `Tooltip` is imported nowhere else, and the lint refuses it.',
      ],
      states: [
        { name: 'At a PC', line: 'A hover shows the name.' },
        {
          name: 'On a phone',
          line: 'Nothing but the button, which keeps its name for a reader of the screen.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/atoms/Tooltip.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'ButtonPopover',
      takes: [
        {
          prop: 'button',
          is: 'content',
          line: 'Draws the one button that opens it, with its badge where it has one, given whether the popover is open, which the button says to a screen reader; the part takes its press.',
        },
        {
          prop: 'children',
          is: 'content',
          line: 'What the popover holds; a function of its close where a choice inside it ends it.',
        },
        {
          prop: 'wide',
          is: 'meaning',
          line: 'That it holds more than the usual width: two columns (given alone), or choices named by long names (`choices`); it then opens at the table’s width for that, never wider than the page less its margins.',
        },
      ],
      decides: [
        { what: 'Its width.', from: [{ table: 'WIDTHS', key: 'popover' }] },
        {
          what: 'Its width where it holds two columns.',
          from: [{ table: 'WIDTHS', key: 'popoverTwo' }],
        },
        {
          what: 'Its width where its choices have long names.',
          from: [{ table: 'WIDTHS', key: 'popoverChoices' }],
        },
      ],
      fixes: [
        'It opens under the button, ending at the button’s end, drawn where the part stands, so a press on what it holds is no press outside.',
        'A press on the button opens and closes it; a press outside or Escape closes it and the focus goes back to the button.',
        'A drop-down inside it draws its list inside the popover and answers its own Escape first: the popover closes on the next one.',
      ],
      states: [
        { name: 'The button', line: 'The button alone; a press opens the popover under it.' },
        {
          name: 'A drop-down inside',
          line: 'A drop-down inside the popover: its option’s press keeps the popover open, and its Escape closes the list before the popover.',
        },
        {
          name: 'A choice that closes it',
          line: 'A press on a choice inside it takes the choice and closes the popover.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/atoms/ButtonPopover.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'PhoneInput',
      takes: [
        { prop: 'label', is: 'content', line: 'The field’s name.' },
        { prop: 'value', is: 'content', line: 'The digits the screen holds.' },
        { prop: 'onChange', is: 'content', line: 'Gets the digits at every change.' },
        {
          prop: 'showError',
          is: 'meaning',
          line: 'That the form was sent: the error is said before the box is left.',
        },
        { prop: 'description', is: 'content', line: 'A hint under the label.' },
        { prop: 'required', is: 'meaning', line: 'That the form needs this phone.' },
        { prop: 'leftSection', is: 'content', line: 'An icon at the start of the box.' },
        {
          prop: 'error',
          is: 'content',
          line: 'What the screen says is wrong, in place of the box’s own: a needed box left empty.',
        },
      ],
      decides: [],
      fixes: [
        'The box’s kind: a telephone box, `tel`, that the browser may fill.',
        'The rule: the shared phone rule reads every change (a paste, an autofill, a typed key) so the box holds the digits only, at most 11; “+84” typed by hand stays until it is whole.',
        'The error: one sentence from the dictionary, said once the box is left or the form was sent.',
      ],
      states: [
        { name: 'Empty', line: 'A box with no digit.' },
        { name: 'Typed', line: 'Ten digits from 0.' },
        { name: 'Pasted with +84, read as 0', line: 'A pasted number as its digits.' },
        {
          name: 'Too short, said once the form was sent',
          tone: 'danger',
          line: 'The box with its one sentence under it.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/atoms/PhoneInput.test.tsx' },
      followed: 'yes',
    },
    {
      part: 'PasswordBox',
      takes: [
        { prop: 'label', is: 'content', line: 'The field’s name.' },
        { prop: 'description', is: 'content', line: 'A hint under the label.' },
        {
          prop: 'rules',
          is: 'content',
          line: 'A new password’s rules, said with the box to a reader of the screen and not drawn.',
        },
        { prop: 'error', is: 'content', line: 'What is wrong with what was typed.' },
        { prop: 'leftSection', is: 'content', line: 'An icon at the start of the box.' },
        {
          prop: 'door',
          is: 'meaning',
          line: 'That the box stands on a door’s card, a step taller.',
        },
        { prop: 'withAsterisk', is: 'meaning', line: 'Whether a required box shows its mark.' },
        { prop: 'value', is: 'content', line: 'What the screen holds.' },
        { prop: 'defaultValue', is: 'content', line: 'What a box that holds itself starts with.' },
        { prop: 'onChange', is: 'content', line: 'Gets every change.' },
        { prop: 'placeholder', is: 'content', line: 'What the empty box asks.' },
        { prop: 'autoComplete', is: 'meaning', line: 'Which password the browser may offer.' },
        { prop: 'required', is: 'meaning', line: 'That the form needs it.' },
        { prop: 'disabled', is: 'meaning', line: 'That it cannot be typed in now.' },
        { prop: 'readOnly', is: 'meaning', line: 'That it is read, not typed.' },
      ],
      decides: [],
      fixes: [
        'The eye’s name: one word of the dictionary, in the person’s language.',
        'Mantine’s `PasswordInput` is imported nowhere else, the theme aside, and the lint refuses it.',
      ],
      states: [
        { name: 'Empty', line: 'A box with nothing typed.' },
        {
          name: 'Typed, hidden until the eye is pressed',
          line: 'What is typed, drawn as dots.',
        },
        { name: 'Refused', tone: 'danger', line: 'The box with its one sentence under it.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/atoms/PasswordBox.test.tsx' },
      followed: 'yes',
    },
    {
      part: 'MapLink',
      takes: [{ prop: 'url', is: 'content', line: 'The place’s Google Maps link.' }],
      decides: [],
      fixes: [
        'The words “Xem bản đồ” from the dictionary, with a map pin before them, in the link’s colour.',
        'It opens a new tab (`target="_blank"`, `rel="noopener noreferrer"`) and is a press high.',
      ],
      states: [{ name: 'A link', line: 'The pin and the words, pressed to open the map.' }],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/design-system/Gallery.entries.test.tsx' },
      followed: 'yes',
    },
    {
      part: 'PersonName',
      takes: [
        {
          prop: 'name',
          is: 'content',
          line: 'The person’s or customer’s name, as the order or delivery names them.',
        },
        {
          prop: 'to',
          is: 'content',
          line: 'The page the name opens, where whoever reads may open it; none (a walk-in buyer, a person with no right to open the page, a name the log kept with no id) draws the name as bold text.',
        },
        {
          prop: 'onClick',
          is: 'content',
          line: 'What a window does as the link is followed, so it closes; none does nothing more.',
        },
        {
          prop: 'quiet',
          is: 'meaning',
          line: 'That the name stands in a table’s cell or a small line: not bold, and with no page the words alone; left out, the bold name.',
        },
        { prop: 'whole', is: 'meaning', line: 'That it is kept on one line.' },
      ],
      decides: [{ what: 'The name’s weight.', from: [{ table: 'TYPE', key: 'bodyStrong' }] }],
      fixes: [
        'The name is bold, in the surrounding text’s size, a link only where `to` says so.',
        'A quiet link takes the surrounding weight and, where a finger presses, a press of `PRESS` by padding that moves no line.',
        'A sentence written with the name’s mark (`NamedIn`) draws the name as this part, so the words around it stay the dictionary’s.',
      ],
      states: [
        { name: 'A link', line: 'The name bold and pressed to open its page.' },
        { name: 'The name alone', line: 'The name bold, as text.' },
        { name: 'A quiet link', line: 'In a line of small text, the name a link of its weight.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/design-system/Gallery.entries.test.tsx' },
      followed: 'yes',
    },
    {
      part: 'ChoicePills',
      takes: [
        {
          prop: 'mode',
          is: 'meaning',
          line: 'What a pill is to a reader of the screen: one radio of a group, one of several ticks, or a press that says whether it is pressed.',
        },
        { prop: 'labelledBy', is: 'content', line: 'The id of what names the group.' },
        {
          prop: 'describedBy',
          is: 'content',
          line: 'The id of what says more of the group, a refusal.',
        },
        {
          prop: 'pills',
          is: 'content',
          line: 'The pills: each its key, its words and, for a department, its colour slot, which draws a dot.',
        },
        { prop: 'isOn', is: 'meaning', line: 'Whether a pill is filled.' },
        {
          prop: 'onPress',
          is: 'content',
          line: 'What a press says to the screen: the key and the pill pressed.',
        },
      ],
      decides: [],
      fixes: [
        'A pill: a press high at least, round, a plain line; filled with the company’s colour, its words in the ink that colour takes, where it is on.',
        'The pills wrap; none is cut.',
        'Which is on: only what it is told.',
      ],
      states: [
        { name: 'One of a group', line: 'Radios, one filled.' },
        { name: 'Several at once', line: 'Ticks, two filled.' },
        { name: 'Presses', line: 'Presses, one saying it is pressed.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/organisms/FilterDrawer.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'DayPills',
      takes: [
        { prop: 'label', is: 'content', line: 'What the day is, as a box’s label.' },
        {
          prop: 'day',
          is: 'content',
          line: 'The chosen day in words, at the end of the label’s line; none for no day.',
        },
        { prop: 'pills', is: 'content', line: 'The days offered, each its key and its words.' },
        {
          prop: 'chosen',
          is: 'meaning',
          line: 'The filled pill’s key; none while there is no day.',
        },
        {
          prop: 'onPress',
          is: 'content',
          line: 'What a press says to the screen: the key and the pill pressed.',
        },
        { prop: 'error', is: 'content', line: 'The refusal under the pills.' },
      ],
      decides: [],
      fixes: [
        'Its line: the label, then the day in grey at the end; where the two do not fit the day goes whole to a line of its own.',
        'The pills are ChoicePills, each saying whether it is pressed; the group is named by the label.',
        'A refusal stands under the pills, as under a box.',
        'Four pills share the row equally, two rows of two where the text is large, never three and one.',
      ],
      states: [
        { name: 'A near day, on a phone', line: 'A named day filled, said at the line’s end.' },
        { name: 'Another day, on a phone', line: 'The last pill filled.' },
        { name: 'No day, on a phone', line: 'No pill filled, nothing at the line’s end.' },
        { name: 'Refused, on a phone', line: 'A refusal under the pills.' },
        {
          name: 'Four days, on a phone',
          line: 'Four pills equal in one row, “no day yet” the filled one.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/design-system/guideline.test.ts' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'SettingSwitch',
      takes: [
        { prop: 'label', is: 'content', line: 'The setting’s words, beside the switch.' },
        { prop: 'checked', is: 'meaning', line: 'Whether the setting is on: the switch shows it.' },
        {
          prop: 'onChange',
          is: 'content',
          line: 'What a press says to the screen: the new state, the switch itself never flips.',
        },
        {
          prop: 'start',
          is: 'meaning',
          line: 'That the word stands at the start of its row and the switch at the far end, the whole width.',
        },
      ],
      decides: [],
      fixes: [
        'Its row, given `start`: the whole width, the word and the switch at its two ends, a press high.',
        'Its state: only the one it is given.',
      ],
      states: [
        { name: 'After the switch', line: 'The word beside the switch.' },
        {
          name: 'At the row’s end',
          line: 'The word at the start, the switch at the far end of the row.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/atoms/SettingSwitch.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'TickList',
      takes: [
        {
          prop: 'items',
          is: 'content',
          line: 'The ticks: each its key, its words, whether it is ticked, and where it has them a line under its words and whether it is held.',
        },
        {
          prop: 'onChange',
          is: 'content',
          line: 'What a tick says to the screen: the item’s key and its new state.',
        },
        {
          prop: 'spacing',
          is: 'meaning',
          line: 'How close the ticks read: closer inside a card, wider in a form’s own column, the usual else.',
        },
      ],
      decides: [
        {
          what: 'The gap between its ticks.',
          from: [
            { table: 'SPACING', key: 'xs' },
            { table: 'SPACING', key: 'sm' },
            { table: 'SPACING', key: 'lg' },
          ],
        },
      ],
      fixes: [
        'Its ticks: in the order given, each a square box, never a round one.',
        'A held tick shows its state and does not change; its line stands under its words.',
      ],
      states: [
        { name: 'Plain', line: 'Ticks with their words, one under another.' },
        {
          name: 'A line and a held tick',
          line: 'The first tick held, with a line under its words.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/atoms/TickList.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'StatusSwitch',
      takes: [
        { prop: 'name', is: 'content', line: 'The person it acts on, for its accessible name.' },
        {
          prop: 'on',
          is: 'meaning',
          line: 'Whether the person is working: the switch is on, with its word.',
        },
        {
          prop: 'onPress',
          is: 'content',
          line: 'What a press asks of the screen: the switch itself never flips.',
        },
      ],
      decides: [],
      fixes: [
        'Its word: “left” when off, from the dictionary, in the language shown; none when on.',
        'Its word never wraps.',
        'Its state: only the one it is given; a press asks and the screen decides.',
      ],
      states: [
        { name: 'Working', tone: 'success', line: 'On, with no word.' },
        { name: 'Left', tone: 'info', line: 'Off, with “left” beside it.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/atoms/StatusSwitch.test.tsx' },
      followed: { item: 651 },
      used: true,
    },
    {
      part: 'RecordList',
      takes: [
        {
          prop: 'words',
          is: 'content',
          line: 'The table’s three own headings (the name, the status, the quick acts) and the names of the menu button and the call.',
        },
        {
          prop: 'columns',
          is: 'meaning',
          line: 'The table’s other columns: each its heading, whether its cells stay on one line and the control that follows its heading.',
        },
        {
          prop: 'nameControl',
          is: 'content',
          line: 'The control after the name heading (a column menu); none draws none.',
        },
        {
          prop: 'nameWidth',
          is: 'meaning',
          line: 'The width (px) the table’s name column starts at; none gives 200, room for a person’s name beside an avatar, and a company’s name asks for more.',
        },
        {
          prop: 'groups',
          is: 'content',
          line: 'On a phone, the groups of its rows: each a key, its header’s words (none draws no header) and its records’ keys in order; none gives one group with no header.',
        },
        {
          prop: 'widths',
          is: 'content',
          line: 'The columns’ widths this device kept, by each column’s key; a key no column has is ignored.',
        },
        {
          prop: 'onWidths',
          is: 'content',
          line: 'How the page keeps the widths once a drag ends; none leaves the columns unresizable.',
        },
        {
          prop: 'stickyName',
          is: 'meaning',
          line: 'Keeps the table’s name column in sight while the table scrolls sideways; a list of many columns asks for it.',
        },
        {
          prop: 'items',
          is: 'content',
          line: 'The records: each its lead, title (and what pressing it does, or the address of the app it links to, or both: a link whose plain press does it; none leaving the title plain words), tags, code, line, table cells, status (none in any record leaves the table no status column), quick acts (one may be the main act, drawn filled), call address and menu (none draws no “⋯”, and a list in which no record has an act has no acts column), and its own phone row where that says other than the rest.',
        },
      ],
      decides: [
        { what: 'The gap between a row’s parts.', from: [{ table: 'SPACING', key: 'md' }] },
        { what: 'Its frame’s edge.', from: [{ table: 'ROLES', key: 'border' }] },
      ],
      fixes: [
        'Its three forms, by `WIDE_QUERY` (75em) and `PHONE_QUERY` (below 48em): from 1200 a table (every quick act an icon), from 768 one row a record, below 768 plain rows (GroupedList), one a record.',
        'A tablet’s row keeps the first quick act; the other quick acts join the top of the menu.',
        'Its order in a tablet’s row: the lead, the name with its tags, the line, the status, the acts. A phone’s row: the lead, the name, the line, the tag (else the status).',
        'On a phone a record with a press opens on it, its quick acts and its call on a left swipe, never a danger; one with no press opens its acts on a press in a bottom sheet (the quick acts, then the menu, the dangers last in their tone). A row that has acts also draws an action icon at its end, opening them as the same kind of sheet.',
        'A name is a press, or a link where its record is given an address of the app (so a new tab and a copied address work), or both: a link whose plain press opens the quick view, a press with Ctrl, Cmd, Shift or Alt and a middle press being the browser’s own. It starts at the left on one line; its tags follow it and wrap under it where there is no room. A record with none of these has its title as plain words.',
        'Its table is framed as the rows are.',
        'A menu open stays open when the width changes and the list is drawn in another form; the menu’s dangers come last after a line (ActionMenu’s).',
      ],
      states: [
        {
          name: 'A table',
          line: 'From 1200: the person, the columns, the status and every quick act as an icon.',
        },
        { name: 'Rows', line: 'From 768: one row a record, the first quick act and the menu.' },
        {
          name: 'Phone rows',
          line: 'On a phone: one plain row a record, its acts on a left swipe, or in a sheet on a press where it has no page.',
        },
        {
          name: 'Plain titles',
          line: 'Records with no press and no status: the titles are plain words and the table has no status column.',
        },
        {
          name: 'Names as links',
          line: 'Records given an address and no act: each name is a link, there is no “⋯” and the table has no acts column.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/organisms/RecordList.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'Sheet',
      takes: [
        { prop: 'opened', is: 'meaning', line: 'Whether it is open over its list.' },
        { prop: 'onClose', is: 'content', line: 'What it does when it is closed.' },
        {
          prop: 'lead',
          is: 'content',
          line: 'The picture before the title, as the avatar; none draws none.',
        },
        { prop: 'title', is: 'content', line: 'The record’s name, which names the sheet.' },
        {
          prop: 'whole',
          is: 'content',
          line: 'A code inside the title, never broken across two lines.',
        },
        {
          prop: 'tags',
          is: 'content',
          line: 'The words after the title, as a short name and a status.',
        },
        {
          prop: 'line',
          is: 'content',
          line: 'The line under them, as the code and where the person works.',
        },
        {
          prop: 'acts',
          is: 'content',
          line: 'The row of acts at its top: each its words, icon and what it does or the address it follows.',
        },
        {
          prop: 'sections',
          is: 'content',
          line: 'The sections: each a title and its fields, a label over a value with a mark where it has one, or in place of fields a body (an address or a note as plain words in the text style; goods or any other blocks as they are given, or with `words` a sentence with a link in it, in the text style); a field with no value, and a section with nothing, are not drawn.',
        },
        {
          prop: 'foot',
          is: 'content',
          line: 'The foot: the main act, and an act at the start that opens a confirm, a danger or not.',
        },
      ],
      decides: [
        { what: 'Its width from 768.', from: [{ table: 'WIDTHS', key: 'sheet' }] },
        {
          what: 'Its share of the screen’s width from 768.',
          from: [{ table: 'TOKENS', key: 'sheetShare' }],
        },
        { what: 'A danger’s colour at its foot.', from: [{ table: 'TONES', key: 'danger' }] },
        { what: 'Its title’s weight.', from: [{ table: 'WEIGHTS', key: 'emphasis' }] },
        { what: 'The gap between its sections.', from: [{ table: 'SPACING', key: 'sm' }] },
      ],
      fixes: [
        'Its place: from the right edge of the screen from 768, `WIDTHS.sheet` wide or `TOKENS.sheetShare` of the screen’s width, the larger, whatever it holds, and never wider than the screen, from the bottom on a phone (`PHONE_QUERY`), drawn where it stands, never in a portal.',
        'Its sections: two fields a row from 768, one on a phone.',
        'Its acts: given none, it draws no row of acts.',
        'Its focus: it remembers what held the focus as it opens and gives it back when the cross, Escape or a press outside closes it, not when an act or the foot leads away.',
        'Its foot stays in view while the sections scroll; a danger’s opener is in the danger tone and never filled, the main at the end.',
        'Its close button: named in the language shown.',
      ],
      states: [
        {
          name: 'From the right',
          line: 'A drawer from 768: the head, the acts, the sections and the foot.',
        },
        {
          name: 'Bottom sheet',
          line: 'On a phone, rising from the bottom to nine tenths of the height.',
        },
        {
          name: 'A text section, no act',
          line: 'From 768: a section that is a body of text (an address, a note) beside one of fields, and no row of acts.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/organisms/Sheet.test.tsx' },
      followed: { item: 651 },
      used: true,
    },
    {
      part: 'TableScroll',
      takes: [
        {
          prop: 'children',
          is: 'content',
          line: 'The table, whose columns keep their room inside the part.',
        },
        {
          prop: 'least',
          is: 'meaning',
          line: 'The table’s least width where its card shares the row (a width of `WIDTHS`); none keeps the table’s own.',
        },
      ],
      decides: [
        {
          what: 'The table’s least width, below which it scrolls sideways.',
          from: [{ table: 'WIDTHS', key: 'table' }],
        },
      ],
      fixes: [
        'Where it scrolls: the table alone, sideways, and never the page.',
        'Drawn by the tables of the app; no screen writes a least width but the first setup’s departments, from `WIDTHS`.',
      ],
      states: [
        { name: 'Default', line: 'A table at its least width, scrolling sideways below it.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/design-system/guideline.test.ts' },
      followed: 'yes',
    },
    {
      part: 'FieldLabel',
      takes: [{ prop: 'children', is: 'content', line: 'The label’s words.' }],
      decides: [
        {
          what: 'Its style: small capitals, spaced, in grey.',
          from: [{ table: 'TYPE', key: 'fieldLabel' }],
        },
      ],
      fixes: ['Its element: a span, so it sits inside a line.'],
      states: [
        { name: 'A label', line: 'A label over a field or a value.' },
        {
          name: 'On a phone',
          line: 'The label grey at 14 px in sentence case, at the phone’s width.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/design-system/guideline.test.ts' },
      followed: 'yes',
    },
    {
      part: 'Caption',
      takes: [
        { prop: 'children', is: 'content', line: 'The note’s words.' },
        {
          prop: 'component',
          is: 'content',
          line: 'Its element: a paragraph unless given a span or a div.',
        },
        { prop: 'italic', is: 'content', line: 'Italic words; none draws upright.' },
      ],
      decides: [
        {
          what: 'Its style: small, in the secondary grey.',
          from: [{ table: 'TYPE', key: 'caption' }],
        },
      ],
      fixes: ['Nothing else: no size, weight or colour is passed in.'],
      states: [
        { name: 'A caption', line: 'A note under or beside content.' },
        { name: 'Italic', line: 'The same note in italic.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/design-system/guideline.test.ts' },
      followed: 'yes',
    },
    {
      part: 'PhotoGap',
      takes: [
        {
          prop: 'kind',
          is: 'content',
          line: 'Why there is no picture: past the time photos are kept, or none in the store. None given draws the mark alone, while the store is asked which.',
        },
      ],
      decides: [],
      fixes: [
        'The picture mark over one line in muted grey, inside a thin border with rounded corners, filling the place it is given; it is no press.',
      ],
      states: [
        { name: 'Past its time', line: 'The mark and “Ảnh quá hạn lưu”.' },
        { name: 'No photo', line: 'The mark and “Không có ảnh”.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/design-system/Gallery.entries.test.tsx' },
      followed: 'yes',
    },
    {
      part: 'DoorButton',
      takes: [
        { prop: 'children', is: 'content', line: 'The button’s words.' },
        { prop: 'onClick', is: 'content', line: 'What a press does; none, where it submits.' },
        { prop: 'submit', is: 'content', line: 'Whether it submits its form.' },
        { prop: 'busy', is: 'content', line: 'Whether it shows the loader and takes no press.' },
        {
          prop: 'icon',
          is: 'content',
          line: 'An icon before the words, at the phone’s size on a phone.',
        },
        {
          prop: 'wrap',
          is: 'content',
          line: 'Whether long words break onto more lines, the button growing taller.',
        },
      ],
      decides: [
        { what: 'Its icon’s size.', from: [{ table: 'ICON_SIZES', key: 'button' }] },
        { what: 'Its ground.', from: [{ table: 'TOKENS', key: 'doorButtonGround' }] },
      ],
      fixes: ['The full width of its card, its medium size and the header’s words on it.'],
      states: [
        { name: 'Words only', line: 'The words on the gradient.' },
        { name: 'With an icon', line: 'An icon before the words.' },
        { name: 'Words wrapping', line: 'Long words break and the button grows taller.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/design-system/guideline.test.ts' },
      followed: 'yes',
    },
    {
      part: 'ToneFrame',
      takes: [
        { prop: 'tone', is: 'content', line: 'The status colour whose three values it sets.' },
        {
          prop: 'className',
          is: 'content',
          line: 'The stylesheet that reads the three variables.',
        },
        { prop: 'role', is: 'content', line: 'Its role for a reader: status or note.' },
        { prop: 'data', is: 'content', line: 'Marks kept on it for a reader of the page.' },
        { prop: 'children', is: 'content', line: 'What it holds.' },
      ],
      decides: [],
      fixes: [
        'Its ground, edge and ink are the colour name’s, read through the one status table; nothing else of its look: the stylesheet given draws it.',
      ],
      states: [
        { name: 'Success', line: 'The three variables of success.' },
        { name: 'Danger', line: 'The three variables of danger.' },
        { name: 'No colour', line: 'No variable; the stylesheet’s fallback shows.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/design-system/guideline.test.ts' },
      followed: 'yes',
    },
    {
      part: 'CardFrame',
      takes: [
        { prop: 'label', is: 'content', line: 'Its name for a reader of the page.' },
        { prop: 'children', is: 'content', line: 'The rows inside.' },
      ],
      decides: [],
      fixes: ['Its look: white, a 1 px line, corners of 14, what passes the edge cut.'],
      states: [{ name: 'A card', line: 'The frame round its rows.' }],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/design-system/guideline.test.ts' },
      followed: 'yes',
    },
    {
      part: 'StepPress',
      takes: [
        { prop: 'label', is: 'content', line: 'Its name for a screen reader.' },
        { prop: 'onClick', is: 'content', line: 'What the press does.' },
        { prop: 'children', is: 'content', line: 'The icon.' },
      ],
      decides: [],
      fixes: [
        'Its look: a square as tall as its parent’s `--day-h`, a strong line, corners of the theme’s md.',
      ],
      states: [{ name: 'A press', line: 'The square with its icon.' }],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/design-system/guideline.test.ts' },
      followed: 'yes',
    },
    {
      part: 'DoorHeading',
      takes: [
        { prop: 'title', is: 'content', line: 'The door’s title.' },
        { prop: 'subtitle', is: 'content', line: 'A line under the title; none draws none.' },
      ],
      decides: [
        { what: 'The title’s weight.', from: [{ table: 'WEIGHTS', key: 'title' }] },
        { what: 'The subtitle’s style.', from: [{ table: 'TYPE', key: 'caption' }] },
      ],
      fixes: ['Both centred, and the gap under the subtitle, 32 px, before what follows.'],
      states: [
        { name: 'With subtitle', line: 'A title and a line under it.' },
        { name: 'Title only', line: 'The title alone.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/design-system/guideline.test.ts' },
      followed: 'yes',
    },
    {
      part: 'LanguageFlag',
      takes: [
        { prop: 'language', is: 'content', line: 'The language whose flag it draws.' },
        { prop: 'name', is: 'content', line: 'The language’s own name, said for the flag.' },
      ],
      decides: [
        {
          what: 'Its size, its corners, its edge and each flag’s colours.',
          from: [{ table: 'TOKENS', key: 'flag' }],
        },
      ],
      fixes: [
        'Its flags: Vietnam’s for Vietnamese, the United Kingdom’s for English, drawn as small pictures, never as emoji.',
        'Its edge: a hairline round it so a white flag reads on a white page.',
        'Drawn by the header’s language button and menu, by `LanguageRow`, and by `DoorPage`’s switch.',
      ],
      states: [{ name: 'Both flags', line: 'Vietnam’s and the United Kingdom’s side by side.' }],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/design-system/guideline.test.ts' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'LanguageRow',
      takes: [
        { prop: 'label', is: 'content', line: 'The row’s words: the name of the choice.' },
        {
          prop: 'current',
          is: 'meaning',
          line: 'The language now spoken, whose flag the row shows at its end.',
        },
        { prop: 'name', is: 'content', line: 'The current language’s own name.' },
        {
          prop: 'onOpen',
          is: 'content',
          line: 'What the screen does when the row is tapped: open the sheet of the languages.',
        },
      ],
      decides: [],
      fixes: [
        'Its row: the same as a menu page’s other rows, the flag and name of the current language at the end.',
        'Its sheet: the picker’s bottom sheet titled by the label, one radio row a language as its flag beside its name, the current one checked, no counts; a press applies at once and closes the sheet, and the scrim closes it unchanged. The screen draws it.',
        'Its place: hidden from the `sm` break up, where the header’s button serves.',
        'Drawn by `MorePage`, first in the account group.',
      ],
      states: [{ name: 'Two languages', line: 'The row; the sheet opens on a tap.' }],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/design-system/guideline.test.ts' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'LogoTile',
      takes: [
        {
          prop: 'logo',
          is: 'content',
          line: 'The company’s logo; none, or one that fails to load, draws the drawn one.',
        },
        {
          prop: 'drawn',
          is: 'content',
          line: 'The drawn logo, for a company with none uploaded or whose logo fails to load; none draws nothing.',
        },
        { prop: 'alt', is: 'content', line: 'The company’s name, said for the logo.' },
      ],
      decides: [
        {
          what: 'Its line: a pale hairline in the client’s colour.',
          from: [{ table: 'ROLES', key: 'brand-line' }],
        },
      ],
      fixes: ['Its tile: 44 px square with a corner of 10 px, the logo fitted inside.'],
      states: [
        { name: 'With a logo', line: 'The logo in its tile.' },
        { name: 'No logo', line: 'Nothing is drawn.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/design-system/guideline.test.ts' },
      followed: 'yes',
    },
    {
      part: 'HeaderLogo',
      takes: [
        {
          prop: 'logo',
          is: 'content',
          line: 'The company’s logo; none, or one that fails to load, draws the next choice.',
        },
        {
          prop: 'logoOnColour',
          is: 'content',
          line: 'The logo for the coloured header; none draws the logo on a tile there.',
        },
        {
          prop: 'drawn',
          is: 'content',
          line: 'The maker’s drawn logos of the name’s first letter, for the logo and for the coloured header; drawn where no logo applies or the picture fails to load; none draws nothing.',
        },
        { prop: 'white', is: 'meaning', line: 'Whether the header is white.' },
      ],
      decides: [
        {
          what: 'Its tile: the white of the one logo alone.',
          from: [{ table: 'TOKENS', key: 'headerLogo' }],
        },
      ],
      fixes: [
        'Its square: 36 px, the picture contained and with no alt, the name beside it saying whose it is.',
        'Its choice: on the coloured header the logo for it, else the logo on a white tile; on the white header the logo; else the drawn logo.',
        'A picture that fails to load draws the drawn logo.',
      ],
      states: [
        {
          name: 'Both set',
          line: 'The coloured header wearing the light logo bare, the white one the logo.',
        },
        {
          name: 'Only the logo',
          line: 'The logo on a white tile on the coloured header, bare on the white one.',
        },
        {
          name: 'Only the coloured header’s',
          line: 'The light logo on the coloured header, the drawn logo on the white one.',
        },
        { name: 'None', line: 'The drawn logo on both.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/atoms/HeaderLogo.test.tsx' },
      followed: 'yes',
    },
    {
      part: 'BuildVersion',
      takes: [
        { prop: 'value', is: 'content', line: 'What a press copies: the whole commit.' },
        {
          prop: 'label',
          is: 'content',
          line: 'The words shown, in the language shown: the version, the commit’s first seven characters and, where the page says one, when it was built.',
        },
        { prop: 'copied', is: 'content', line: 'The word said for a moment after the copy.' },
      ],
      decides: [],
      fixes: [
        'Its look: quiet small text, one line.',
        'Its press: copies the whole commit and says the copied word for a moment; 44 px tall below 1200.',
      ],
      states: [
        { name: 'A commit', line: 'The version with the commit’s first seven characters.' },
        {
          name: 'A commit and its time',
          line: 'The same, then the time and the day it was built; the year only where it is not this one.',
        },
        { name: 'No stamp', line: 'The version with the word dev.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/atoms/BuildVersion.test.tsx' },
      followed: 'yes',
    },
    {
      part: 'BrandBand',
      takes: [
        { prop: 'name', is: 'content', line: 'The company’s name.' },
        { prop: 'logo', is: 'content', line: 'The company’s logo, if it has one.' },
        { prop: 'drawn', is: 'content', line: 'The drawn logo, for a company with none.' },
        {
          prop: 'formatted',
          is: 'content',
          line: 'The name typed as HTML, drawn as the heading; none draws the name.',
        },
        {
          prop: 'description',
          is: 'content',
          line: 'The short line under the name; none draws none.',
        },
        {
          prop: 'changed',
          is: 'meaning',
          line: 'The name or the description that changed and is not saved yet: outlined.',
        },
      ],
      decides: [
        {
          what: 'Its wash: the client’s palest shade.',
          from: [{ table: 'ROLES', key: 'brand-tint' }],
        },
        { what: 'The line beneath it.', from: [{ table: 'ROLES', key: 'brand-tint-strong' }] },
        { what: 'The name’s weight.', from: [{ table: 'WEIGHTS', key: 'title' }] },
        { what: 'The gap between the logo and the name.', from: [{ table: 'SPACING', key: 'md' }] },
      ],
      fixes: ['Its padding, 28 px above and below and 40 at the sides, and its centring.'],
      states: [
        { name: 'Default', line: 'The logo tile beside the name.' },
        {
          name: 'Formatted, with a description',
          line: 'The formatted name, the description in a caption under it.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/design-system/guideline.test.ts' },
      followed: 'yes',
    },
    {
      part: 'BrandName',
      takes: [
        {
          prop: 'name',
          is: 'content',
          line: 'The company’s name, plain: what a reader hears and what shows where nothing is formatted.',
        },
        {
          prop: 'formatted',
          is: 'content',
          line: 'The name typed as HTML; cleaned at each draw, and where nothing but space is left the name is drawn.',
        },
        {
          prop: 'colours',
          is: 'meaning',
          line: 'Whether the typed colours show, or the text colour wins.',
        },
      ],
      decides: [],
      fixes: [
        'What it keeps: bold, strong, a line break and a span with one #rrggbb colour; every other element is unwrapped to its text, and a script, a style, a template and a comment are dropped with their text.',
        'No attribute but that colour survives, and nothing is set as markup: what it keeps is built as elements.',
        'Its drawing is hidden from a reader, the plain name read beside it.',
      ],
      states: [
        { name: 'Plain', line: 'The name as bare text.' },
        { name: 'Formatted', line: 'The bold part, the colour and the break.' },
        { name: 'On the coloured header', line: 'The colours given way to the text colour.' },
        { name: 'Nothing left', line: 'A formatted name that cleans to nothing draws the name.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/atoms/BrandName.test.tsx' },
      followed: 'yes',
    },
    {
      part: 'QrCode',
      takes: [
        { prop: 'value', is: 'content', line: 'What a phone reads: the sign-in link.' },
        {
          prop: 'label',
          is: 'content',
          line: 'What a reader of the screen hears for the picture.',
        },
        {
          prop: 'mark',
          is: 'content',
          line: 'Whether a scan mark sits in the middle, which raises the error correction to the highest level.',
        },
      ],
      decides: [],
      fixes: [
        'Its drawing: modules of one dark colour on a light ground, 176 px wide, a margin of two modules and the medium error correction (the highest with a scan mark).',
        'Its role: an image named by its label, which is also its tip.',
        'It is drawn only by the page that shows a sign-in link, so no other page loads the code’s library.',
      ],
      states: [
        {
          name: 'A sign-in link',
          line: 'A link drawn as a code, named for a reader of the screen.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/atoms/QrCode.test.tsx' },
      followed: 'yes',
    },
    {
      part: 'SettingsSection',
      takes: [
        { prop: 'title', is: 'content', line: 'The section’s name.' },
        {
          prop: 'line',
          is: 'content',
          line: 'A line under the name that says what the section holds.',
        },
        {
          prop: 'split',
          is: 'meaning',
          line: 'That, from 1280, the section is two columns: its title and line at the left in a column of 9 rem, what it holds at the right, at most the width of a column. Set on every page of a settings group.',
        },
        {
          prop: 'wide',
          is: 'meaning',
          line: 'With `split`, that the head’s column is 18 rem and what it holds is not held to a width: a head that is a sentence.',
        },
        {
          prop: 'id',
          is: 'content',
          line: 'The address `#` that brings the section into view, below the fixed header.',
        },
        {
          prop: 'fold',
          is: 'meaning',
          line: 'That, on a phone, the section is a closed fold with this grey line of what it holds, and `opens` opens it once, for a box that was refused. From 768 it changes nothing.',
        },
        { prop: 'children', is: 'content', line: 'What is inside: the section’s fields.' },
      ],
      decides: [{ what: 'The title’s weight.', from: [{ table: 'WEIGHTS', key: 'title' }] }],
      fixes: [
        'Its title: a level-3 heading at 16 px; its line dimmed and small.',
        'No border or card around it: the page puts a hairline between sections.',
        'Its line under the title, close to it.',
      ],
      states: [
        { name: 'Title only', line: 'The name over what the section holds.' },
        { name: 'With a line', line: 'The name with its line under it.' },
        {
          name: 'Two columns',
          line: 'The name and its line at the left in a column of 9 rem, what the section holds at the right in a column at most as wide as a settings column, from 1280.',
        },
        {
          name: 'Wide head',
          line: 'The same with the head in a column of 18 rem and the body as wide as the page, for a head that is a sentence.',
        },
        {
          name: 'Folded, on a phone',
          line: 'The name as a row title with the grey line of what it holds under it, closed until it is pressed.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/molecules/SettingsSection.test.tsx' },
      followed: 'yes',
    },
    {
      part: 'ActList',
      takes: [
        {
          prop: 'acts',
          is: 'content',
          line: 'Each act’s kind, its words, what it was done to, its day and its time, the page it opens on a phone, and the sentence of what it changed.',
        },
      ],
      decides: [
        { what: 'The act’s title style.', from: [{ table: 'TYPE', key: 'bodyStrong' }] },
        { what: 'The time’s style.', from: [{ table: 'TYPE', key: 'caption' }] },
        { what: 'The line between acts.', from: [{ table: 'ROLES', key: 'border' }] },
        {
          what: 'The icon’s tile and its ink.',
          from: [
            { table: 'ROLES', key: 'brand-tint' },
            { table: 'ROLES', key: 'on-brand-tint' },
          ],
        },
      ],
      fixes: [
        'A plain row across the full width, never a bordered card; the rows of one day under a grey sentence-case heading, at every width, each row showing only its time, at its end (under the words on a phone); a hairline between one act and the next in a day, none above the first; on a phone a row that names a record or a person is one press of 44 px with a chevron at its end, the name inside it no link, and a row that names nothing is no press.',
      ],
      states: [
        {
          name: 'In a record’s card, on a phone',
          line: 'Three acts, the time under the words, parted by a line.',
        },
        { name: 'In a record’s card, on a PC', line: 'Three acts, the time at the row’s end.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/atoms/ActList.test.tsx' },
      followed: 'yes',
    },
    {
      part: 'DetailField',
      takes: [
        { prop: 'label', is: 'content', line: 'The name of the fact.' },
        {
          prop: 'value',
          is: 'content',
          line: 'The fact, words or a part such as a department’s `UnitWords`; none draws a dash.',
        },
        {
          prop: 'mark',
          is: 'meaning',
          line: 'A word beside the value in a meaning, warning or danger: a licence’s days left.',
        },
        {
          prop: 'badge',
          is: 'meaning',
          line: 'That the value is a choice from a list (a contract type): drawn as its tone.',
        },
        {
          prop: 'children',
          is: 'content',
          line: 'A value that is a part of its own, in place of the text: a phone with its call button.',
        },
        {
          prop: 'act',
          is: 'content',
          line: 'The value’s own act: its words and what a press does; none draws none. As a pencil (`pencil`), the change of the value beside it, the words its accessible name.',
        },
      ],
      decides: [
        { what: 'The label’s style.', from: [{ table: 'TYPE', key: 'fieldLabel' }] },
        { what: 'The pencil’s icon size.', from: [{ table: 'ICON_SIZES', key: 'field' }] },
      ],
      fixes: [
        'A dash for no value, and the small gap between the label and the value.',
        'The mark’s look: a `Tag` in the meaning it is given, beside the value.',
      ],
      states: [
        { name: 'With a value, and with none', line: 'A label over its value, or over a dash.' },
        { name: 'With a mark', tone: 'warning', line: 'The value with its mark beside it.' },
        { name: 'With its own act', line: 'The field, then a button under it.' },
        {
          name: 'With its own act, on a phone',
          line: 'The field and a quiet button in one row, the act at its end.',
        },
        { name: 'With a pencil', line: 'The value and its pencil right beside it, on one line.' },
        {
          name: 'With a pencil, on a phone',
          line: 'The same, the pencil a 44 px press; a long value wraps inside the room left of it.',
        },
        { name: 'On a phone', line: 'The label grey at 14 px over the value dark at 16 px.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/design-system/guideline.test.ts' },
      followed: 'yes',
    },
    {
      part: 'PhoneText',
      takes: [
        {
          prop: 'phone',
          is: 'content',
          line: 'The number as stored, in any older form; none draws a dash.',
        },
      ],
      decides: [
        { what: 'The call button’s icon size.', from: [{ table: 'ICON_SIZES', key: 'button' }] },
      ],
      fixes: [
        'The number’s form, 0912-345-678, read by the shared rule.',
        'The call button: an IconAction, a `tel:` link named “Call” and the number, drawn only below `sm`, by the stylesheet.',
      ],
      states: [
        { name: 'On a PC: the number alone', line: 'The number, with no call button above `sm`.' },
        {
          name: 'On a phone: with the call button',
          line: 'The number with a 44 px call button beside it.',
        },
        { name: 'No number', line: 'A dash.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/molecules/PhoneText.test.tsx' },
      followed: 'yes',
    },
    {
      part: 'SectionTitle',
      takes: [
        {
          prop: 'icon',
          is: 'content',
          line: 'The icon of the section, never its size; a section may have none.',
        },
        { prop: 'label', is: 'content', line: 'The section’s short title.' },
      ],
      decides: [
        { what: 'The label’s style.', from: [{ table: 'TYPE', key: 'sectionLabel' }] },
        { what: 'The icon’s size.', from: [{ table: 'ICON_SIZES', key: 'inline' }] },
        { what: 'The tile’s corner.', from: [{ table: 'RADII', key: 'sm' }] },
      ],
      fixes: [
        'Its tile: a grey square of 24 px behind the icon.',
        'Not yet: the screens pass the icon’s size themselves; open item 651 moves them into the part.',
      ],
      states: [
        { name: 'Default', line: 'A tile with its icon, then the label.' },
        { name: 'With no icon', line: 'The label alone, no tile.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/design-system/guideline.test.ts' },
      followed: { item: 651 },
      used: true,
    },
    {
      part: 'NoteBlock',
      takes: [
        { prop: 'icon', is: 'content', line: 'The icon beside the words, never its size.' },
        { prop: 'children', is: 'content', line: 'The note’s words.' },
        {
          prop: 'act',
          is: 'content',
          line: 'The label and address of the one way on, drawn as a button under the words; none draws none.',
        },
        {
          prop: 'quiet',
          is: 'content',
          line: 'The label and the press of a quiet act, a close cross named by the label beside the way on, never an address; none draws none.',
        },
      ],
      decides: [
        { what: 'Its ground.', from: [{ table: 'ROLES', key: 'surface-sunken' }] },
        { what: 'Its icon’s colour.', from: [{ table: 'ROLES', key: 'text-muted' }] },
        { what: 'Its corner.', from: [{ table: 'RADII', key: 'md' }] },
        {
          what: 'Its padding and the gap between the words and the button.',
          from: [
            { table: 'SPACING', key: 'md' },
            { table: 'SPACING', key: 'sm' },
            { table: 'SPACING', key: 'xs' },
          ],
        },
      ],
      fixes: ['The icon is hidden from a screen reader; the words carry the meaning.'],
      states: [
        {
          name: 'With a way on',
          line: 'The icon and the words in a muted panel, a button under them.',
        },
        { name: 'On a phone', line: 'The same panel across the phone’s width.' },
        {
          name: 'With a quiet act',
          line: 'One line at every width: the words, the way on’s button and a close cross.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/design-system/guideline.test.ts' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'ChoiceCard',
      takes: [
        {
          prop: 'value',
          is: 'content',
          line: 'The choice’s value in its `Radio.Group`, which holds the chosen one and the change.',
        },
        {
          prop: 'on',
          is: 'meaning',
          line: 'Whether this is the chosen card: framed in the brand’s colour, its words weightier, on the brand’s tint.',
        },
        { prop: 'children', is: 'content', line: 'The choice’s words, which wrap at any letter.' },
        {
          prop: 'disabled',
          is: 'meaning',
          line: 'A choice that is not on offer: its words dimmed, its circle greyed, and a press does nothing. Left out, the card is as it was.',
        },
        {
          prop: 'small',
          is: 'meaning',
          line: 'A short line that holds figures and stays on one line on a phone: its words at 14 px. Left out, the card is as it was.',
        },
      ],
      decides: [
        { what: 'Its corner.', from: [{ table: 'RADII', key: 'lg' }] },
        { what: 'Its frame while not chosen.', from: [{ table: 'ROLES', key: 'border' }] },
        { what: 'Its ground while chosen.', from: [{ table: 'ROLES', key: 'brand-tint' }] },
        { what: 'The chosen words’ weight.', from: [{ table: 'WEIGHTS', key: 'emphasis' }] },
      ],
      fixes: ['Its least height is 56 px; the radio’s circle is 22 px.'],
      states: [
        {
          name: 'One chosen',
          line: 'Two cards, the first framed in the brand’s colour on its tint.',
        },
        { name: 'Long words', line: 'A long answer wraps inside its card and the card grows.' },
        { name: 'Small words', line: 'Two cards with a short line at 14 px, each on one line.' },
        {
          name: 'One not offered',
          line: 'The second card dimmed, and a press on it does nothing.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/molecules/ChoiceCard.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'BarPress',
      takes: [
        {
          prop: 'tone',
          is: 'meaning',
          line: 'Whether the press is the page’s main act, the office’s plain one, a success, a danger, or the outlined red one beside the filled press.',
        },
        {
          prop: 'stepColour',
          is: 'meaning',
          line: 'The colour name of the status a success or a danger moves to; none keeps the tone’s own.',
        },
        {
          prop: 'icon',
          is: 'content',
          line: 'The icon before the words, never its size; none draws the words alone.',
        },
        { prop: 'children', is: 'content', line: 'The press’s words.' },
        {
          prop: 'to',
          is: 'content',
          line: 'The address a link press goes to; none makes it a button.',
        },
        { prop: 'onClick', is: 'content', line: 'What a press does.' },
        {
          prop: 'disabled',
          is: 'meaning',
          line: 'Whether the press is dimmed and takes no press.',
        },
        {
          prop: 'auto',
          is: 'meaning',
          line: 'Whether it is as wide as its words, not the rest of the bar.',
        },
      ],
      decides: [{ what: 'Its corner.', from: [{ table: 'RADII', key: 'lg' }] }],
      fixes: [
        'It is 52 px high at the least, growing with the text size; its words are 16 px at weight 700 and break onto a further line where they do not fit.',
      ],
      states: [
        {
          name: 'Each tone',
          line: 'Five presses: the company’s colour, the office’s grey, a status’s success and danger, the outlined red one.',
        },
        {
          name: 'A link, a disabled press and one as wide as its words',
          line: 'A link to the list, a dimmed press and a press cut to its words.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/atoms/BarPress.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'OpenPress',
      takes: [
        { prop: 'stepColour', is: 'meaning', line: 'The status colour its words and edge wear.' },
        { prop: 'icon', is: 'content', line: 'The icon before the words, never its size.' },
        {
          prop: 'open',
          is: 'meaning',
          line: 'Whether what it opens is open: the chevron points up.',
        },
        { prop: 'onToggle', is: 'content', line: 'What a press does: opens or closes.' },
        { prop: 'children', is: 'content', line: 'The press’s words.' },
      ],
      decides: [
        { what: 'Its corner.', from: [{ table: 'RADII', key: 'md' }] },
        { what: 'Its words’ weight.', from: [{ table: 'WEIGHTS', key: 'emphasis' }] },
      ],
      fixes: [
        'It is 44 px high at the least, growing with the text size; its words are 15 px and break where they do not fit; the chevron is the button icon’s size.',
      ],
      states: [
        { name: 'Closed', line: 'A white row with the icon, the words and a downward chevron.' },
        { name: 'Open', line: 'The same row with an upward chevron.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/atoms/OpenPress.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'AmountBox',
      takes: [
        { prop: 'label', is: 'content', line: 'What the sum is.' },
        { prop: 'amount', is: 'content', line: 'The sum, or the words for none.' },
      ],
      decides: [
        { what: 'Its ground.', from: [{ table: 'ROLES', key: 'surface' }] },
        { what: 'Its frame.', from: [{ table: 'ROLES', key: 'border' }] },
        { what: 'Its corner.', from: [{ table: 'RADII', key: 'lg' }] },
      ],
      fixes: ['The sum is 22 px at weight 700, its figures lined up; the label is 15 px.'],
      states: [
        { name: 'A sum', line: 'The label at the start, the sum large at the end.' },
        { name: 'Nothing to collect', line: 'The words for none in place of the sum.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/atoms/AmountBox.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'LineRows',
      takes: [
        {
          prop: 'rows',
          is: 'content',
          line: 'Each row’s key, name (words, or the record’s quiet link), its grey line and its figure; its picked sizes and colours, a line in the warning tone and its acts; a total is a last row with no line.',
        },
        { prop: 'underLine', is: 'meaning', line: 'That the list stands under a tab’s line.' },
        { prop: 'more', is: 'content', line: 'The press that draws the next rows.' },
        {
          prop: 'total',
          is: 'content',
          line: 'The sum’s words and figure, under the rows and the press for more.',
        },
      ],
      decides: [
        { what: 'Its rules.', from: [{ table: 'ROLES', key: 'border' }] },
        { what: 'A row’s padding.', from: [{ table: 'SPACING', key: 'sm' }] },
        { what: 'A name’s weight.', from: [{ table: 'WEIGHTS', key: 'emphasis' }] },
      ],
      fixes: ['A long name wraps and never cuts; the figure never wraps and its digits line up.'],
      states: [
        {
          name: 'Goods with their codes and quantities',
          line: 'A row a product, its code in grey and its quantity at the end.',
        },
        {
          name: 'Lines with amounts and a total',
          line: 'A row a line, its amount at the end, the total last.',
        },
        {
          name: 'A picked line with its table',
          line: 'The table under the name and the figure, across the row.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/atoms/LineRows.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'PickLines',
      takes: [
        { prop: 'texts', is: 'content', line: 'A text a colour, as `picksShown` says them.' },
        { prop: 'totals', is: 'content', line: 'Each text’s total, said at its end.' },
        { prop: 'act', is: 'content', line: 'The press beside the last text.' },
        { prop: 'inherit', is: 'meaning', line: 'That it stands in a text of its own size.' },
      ],
      decides: [{ what: 'A total’s weight.', from: [{ table: 'WEIGHTS', key: 'emphasis' }] }],
      fixes: ['A line that wraps is set in, so that each colour reads as one.'],
      states: [
        { name: 'A text a colour', line: 'The colour, then each size and its figure.' },
        { name: 'Each with its total at its end', line: 'The same, the total in bold at the end.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/molecules/PicksTable.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'PicksTable',
      takes: [
        {
          prop: 'table',
          is: 'content',
          line: 'The columns, the rows with their figures and totals.',
        },
        { prop: 'language', is: 'content', line: 'The paper’s language.' },
        { prop: 'paper', is: 'meaning', line: 'That it is drawn for the paper slip.' },
      ],
      decides: [{ what: 'The total’s weight.', from: [{ table: 'WEIGHTS', key: 'title' }] }],
      fixes: [
        'A table of five columns fits a phone’s page; wider than its place, it reads as text.',
      ],
      states: [
        {
          name: 'Sizes across, colours down, with totals',
          line: 'A figure under its size, nothing where there is none.',
        },
        { name: 'One size, so no total', line: 'One column and no total: it would be said twice.' },
        {
          name: 'Short of what was ordered',
          line: 'What is there bold on amber, what is missing in a line under its row.',
        },
        {
          name: 'Too narrow for its columns: a text a colour',
          line: 'Each colour a line, its total at the end.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/molecules/PicksTable.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'Swatch',
      takes: [
        {
          prop: 'hue',
          is: 'content',
          line: 'The colour drawn: a status’s, a palette’s shade or the company’s own.',
        },
        {
          prop: 'place',
          is: 'meaning',
          line: 'The place the sample stands in: a palette’s button, the picker’s trigger or choice, a step’s number, a picture’s mark.',
        },
        {
          prop: 'ink',
          is: 'content',
          line: 'The colour of what stands in it, where the white of a tick is not the one.',
        },
        {
          prop: 'label',
          is: 'content',
          line: 'What a reader of the screen calls the sample (a picture’s mark); none hides it from them.',
        },
        {
          prop: 'className',
          is: 'content',
          line: 'The place the sample takes in its caller’s layout.',
        },
        { prop: 'children', is: 'content', line: 'A tick, a number or a letter, centred in it.' },
      ],
      decides: [
        {
          what: 'Its size, by place.',
          from: [
            { table: 'SIZES', key: 'swatchPalette' },
            { table: 'SIZES', key: 'swatchTrigger' },
            { table: 'SIZES', key: 'swatchChoice' },
            { table: 'SIZES', key: 'swatchStep' },
            { table: 'SIZES', key: 'swatchTile' },
          ],
        },
      ],
      fixes: ['A palette’s button and a step’s number are circles; the others have soft corners.'],
      states: [
        { name: 'Each size', line: 'The four plain samples in a row.' },
        { name: 'A tick, a number and a named letter', line: 'What stands in a sample, centred.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/atoms/Swatch.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'ToneBox',
      takes: [
        {
          prop: 'stepColour',
          is: 'meaning',
          line: 'The status colour that tints the box, its text and its edge.',
        },
        { prop: 'icon', is: 'content', line: 'The icon before the title, never its size.' },
        { prop: 'title', is: 'content', line: 'The box’s title, in bold.' },
        { prop: 'line', is: 'content', line: 'The line under the title; none draws none.' },
        {
          prop: 'alert',
          is: 'meaning',
          line: 'Whether the box is news the reader must act on, announced as an alert.',
        },
        {
          prop: 'state',
          is: 'content',
          line: 'The record’s state, kept on the box for a reader of the page.',
        },
      ],
      decides: [
        { what: 'Its corner.', from: [{ table: 'RADII', key: 'lg' }] },
        { what: 'Its gap.', from: [{ table: 'SPACING', key: 'sm' }] },
        { what: 'Its title’s weight.', from: [{ table: 'WEIGHTS', key: 'emphasis' }] },
      ],
      fixes: ['The icon sits 2 px low so it lines with the title’s first line.'],
      states: [
        { name: 'Delivered', line: 'A tinted box with an icon, a title and a line under it.' },
        { name: 'A news that must be read', line: 'A box announced as an alert.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/atoms/ToneBox.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'CustomerBox',
      takes: [
        { prop: 'letters', is: 'content', line: 'The two letters of the round mark.' },
        {
          prop: 'name',
          is: 'content',
          line: 'The person’s name, a link where the reader may open them.',
        },
        {
          prop: 'lines',
          is: 'content',
          line: 'The lines under the name, in plain text: where and how to reach them.',
        },
        {
          prop: 'whole',
          is: 'content',
          line: 'The run of a line that is never broken across two lines: a phone number.',
        },
        { prop: 'acts', is: 'content', line: 'The acts under the words.' },
      ],
      decides: [
        { what: 'Its ground.', from: [{ table: 'ROLES', key: 'surface-sunken' }] },
        { what: 'Its corner.', from: [{ table: 'RADII', key: 'lg' }] },
        { what: 'Its padding.', from: [{ table: 'SPACING', key: 'sm' }] },
        { what: 'Its name’s weight.', from: [{ table: 'WEIGHTS', key: 'emphasis' }] },
      ],
      fixes: [
        'The round mark is 40 px and hidden from a screen reader; the words carry the meaning.',
      ],
      states: [
        { name: 'With its acts', line: 'The name and each line wrap, the acts under them.' },
        {
          name: 'The address and the phone in one run',
          line: 'One run that wraps, the number whole.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/atoms/CustomerBox.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'HeldPhotos',
      takes: [
        {
          prop: 'photos',
          is: 'content',
          line: 'The photos held, each with its id and its picture.',
        },
        {
          prop: 'shown',
          is: 'content',
          line: 'The photo drawn whole; the others are the small squares.',
        },
        { prop: 'onShow', is: 'content', line: 'What pressing a small square does.' },
        { prop: 'onRemove', is: 'content', line: 'What a remove press does, by the photo’s id.' },
        { prop: 'alt', is: 'content', line: 'The drawn photo’s name for a screen reader.' },
        { prop: 'thumb', is: 'content', line: 'A small square’s name by its place.' },
        { prop: 'remove', is: 'content', line: 'The remove presses’ name.' },
        { prop: 'caption', is: 'content', line: 'The grey line under all.' },
      ],
      decides: [
        { what: 'Its corner.', from: [{ table: 'RADII', key: 'lg' }] },
        { what: 'Its gap.', from: [{ table: 'SPACING', key: 'xs' }] },
      ],
      fixes: [
        'The photo is 16 to 9 and shown whole, never cut; each remove press is 44 px or has a 44 px area.',
      ],
      states: [
        { name: 'One photo', line: 'The photo whole with its remove press and the caption.' },
        { name: 'Three photos', line: 'The photo, two small squares, the caption.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/atoms/HeldPhotos.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'DoorCard',
      takes: [
        { prop: 'name', is: 'content', line: 'The company’s name.' },
        { prop: 'logo', is: 'content', line: 'The company’s logo, if it has one.' },
        { prop: 'drawn', is: 'content', line: 'The drawn logo, for a company with none.' },
        {
          prop: 'formatted',
          is: 'content',
          line: 'The name typed as HTML, drawn in the band; none draws the name.',
        },
        {
          prop: 'description',
          is: 'content',
          line: 'The short line under the name in the band; none draws none.',
        },
        {
          prop: 'changed',
          is: 'meaning',
          line: 'The name or the description that changed and is not saved yet: outlined.',
        },
        { prop: 'children', is: 'content', line: 'What the card holds.' },
      ],
      decides: [
        { what: 'Its corner.', from: [{ table: 'RADII', key: 'md' }] },
        { what: 'Its edge.', from: [{ table: 'ROLES', key: 'border-strong' }] },
        {
          what: 'Its width at most, given by the page around it.',
          from: [{ table: 'WIDTHS', key: 'card' }],
        },
      ],
      fixes: [
        'Its bar: 4 px in the brand’s gradient across the top; then the band, then the body with its own padding.',
        'Its shadow: the one that lifts a door off its page.',
        'Drawn by `SignInFrame` in `ui/src/pages/SignIn.tsx`, round the four doors; the buttons and words inside stay each screen’s own (open item 651).',
      ],
      states: [
        { name: 'Sign-in', line: 'The card holding the sign-in fields.' },
        { name: 'Login link', line: 'The card holding the login-link choices.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/design-system/guideline.test.ts' },
      followed: { item: 651 },
      used: true,
    },
    {
      part: 'DoorPage',
      takes: [
        {
          prop: 'languages',
          is: 'content',
          line: 'The languages the company offers, each with its name; one or none draws no switch.',
        },
        { prop: 'onLanguage', is: 'content', line: 'The act of a chosen language.' },
        { prop: 'children', is: 'content', line: 'The card the screen centres.' },
      ],
      decides: [
        { what: 'The sweep over the whole screen.', from: [{ table: 'TOKENS', key: 'doorSweep' }] },
      ],
      fixes: [
        'Its sweep: at least the screen’s height.',
        'Its switch: in the top right corner, two or more languages only, the picked one on a pale wash.',
        'Its card: centred, at most the width of a door’s card.',
        'Drawn by `SignInFrame` in `ui/src/pages/SignIn.tsx`, for the four doors.',
      ],
      states: [
        { name: 'Company, two languages', line: 'The company’s sweep, the switch and the card.' },
        { name: 'Credo, no logo', line: 'Credo’s own door, its card with no logo.' },
        { name: 'One language, no switch', line: 'A door of one language draws no switch.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/design-system/guideline.test.ts' },
      followed: { item: 651 },
      used: true,
    },
    {
      part: 'TitleRow',
      takes: [
        {
          prop: 'title',
          is: 'content',
          line: 'The page’s title; none draws no heading (a record’s row starts with its way back).',
        },
        {
          prop: 'heading',
          is: 'content',
          line: 'What the heading draws in place of the title’s words; the row still needs its title.',
        },
        {
          prop: 'whole',
          is: 'content',
          line: 'A piece of the title never broken across two lines (a record’s number); none leaves the title as it is.',
        },
        {
          prop: 'level',
          is: 'meaning',
          line: 'The page’s kind: a list’s or a tab page’s title (`list`, the default, the list title’s size) or a form’s or a record’s (`page`, the page title’s size), a way back before it or not.',
        },
        {
          prop: 'back',
          is: 'content',
          line: 'The way back at the row’s start: its address, its name for a reader and the parent’s name drawn beside a chevron, always whole (beside a title it takes at most the whole row, with none the room the acts leave, and a long name breaks inside its place); none draws none.',
        },
        {
          prop: 'acts',
          is: 'content',
          line: 'The icon acts at the row’s end, the last the page’s main act.',
        },
        {
          prop: 'flush',
          is: 'meaning',
          line: 'The act is a filled press with its word: it ends at the page’s own edge; else the icons reach 8 px into the page’s side.',
        },
      ],
      decides: [
        { what: 'The title’s style.', from: [{ table: 'TYPE', key: 'listTitle' }] },
        { what: 'The back arrow’s size.', from: [{ table: 'ICON_SIZES', key: 'bar' }] },
      ],
      fixes: [
        'Its height: 44 px at least, the title beside the way back only where it fits there whole and else on its own line under it, by the stylesheet alone (never cut, never dropping the parent’s name, which itself takes at most the whole row, or the room the acts leave where there is no title, and breaks inside its place), the acts at the end of the way back’s line.',
        'The title is a level-2 heading, so a page keeps one title the walk finds.',
        'A list’s title is `TYPE.listTitle`, and the icon acts reach 8 px into the page’s side, so the last stands 8 px from the screen’s edge.',
      ],
      states: [
        { name: 'A list’s title', line: 'The title at the start and its acts at the end.' },
        {
          name: 'With a way back',
          line: 'The way back, a chevron and the parent’s name, at the start, and no title.',
        },
        {
          name: 'A long parent’s name',
          line: 'A long name with no title: it takes the room the acts leave and breaks inside it, never cut.',
        },
        {
          name: 'A long title under the way back',
          line: 'A title that does not fit whole beside the way back takes its own line under it, the acts staying at the way back’s line; one that fits stays beside it.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/molecules/TitleRow.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'QuickActs',
      takes: [
        { prop: 'label', is: 'content', line: 'The row’s name for a reader of the screen.' },
        {
          prop: 'acts',
          is: 'content',
          line: 'The acts, one a column: each its key, its words (and, where they are too long to stand even, a `short` form drawn in their place, the whole still its name), its icon and what a press does, or the address it leads to outside the app; an act `only` the PC’s head’s is left out. An act given the colour a company picked draws its icon in it.',
        },
      ],
      decides: [],
      fixes: [
        'One row of equal columns, up to four, each an icon over its words, 64 px tall at the least.',
        'The words are whole: they wrap to a second line and are never cut.',
        'The icon is in the brand’s text colour, the words in the text colour, on no card.',
      ],
      states: [
        {
          name: 'Three acts',
          line: 'The sign-in acts and the call, in three columns; the password’s short word under its icon.',
        },
        { name: 'Two acts', line: 'A locked person’s unlock and the call, in two columns.' },
        {
          name: 'In colours',
          line: 'Two acts, one icon in a company’s colour and one in the brand’s text colour, the words alike.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/atoms/QuickActs.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'FlowView',
      takes: [
        {
          prop: 'line',
          is: 'content',
          line: 'The company’s line of steps: credo’s default for a company that set none.',
        },
        {
          prop: 'keys',
          is: 'meaning',
          line: 'Each step’s key is drawn quietly beside its word, where the reader writes the file.',
        },
        {
          prop: 'stockKept',
          is: 'meaning',
          line: 'False where the company keeps no stock: no step says where the goods are; the line is not changed. None says it as the line does.',
        },
        {
          prop: 'under',
          is: 'content',
          line: 'The page’s own line under a step (who may press it); none draws the steps as without it.',
        },
        {
          prop: 'onEdit',
          is: 'content',
          line: 'Opens the sheet of a step, by the press at the end of its row; none draws no press.',
        },
        {
          prop: 'onAdd',
          is: 'content',
          line: '“Thêm bước” under the order’s last step; none draws no press.',
        },
        {
          prop: 'onReset',
          is: 'content',
          line: 'The quiet press at the foot that takes credo’s default back; none draws no press.',
        },
      ],
      decides: [
        { what: 'The notes’ style.', from: [{ table: 'TYPE', key: 'caption' }] },
        {
          what: 'A step’s number and the two heads.',
          from: [{ table: 'TYPE', key: 'bodyStrong' }],
        },
      ],
      fixes: [
        'One path: the order’s steps, then the delivery’s, numbered through from 1; the cancel last, under a dashed line, a × and no number.',
        'A step’s name is its badge, in the colour the company gave it, else its stage’s; its button is drawn as the order’s page draws it and is never pressed here.',
        'Where the order reads another name than the delivery’s step, a line says it; where the goods are held or leave, a small framed word, at those two steps alone.',
        'Where the goods are counted, the count’s words in a frame beside that step, and under each of the two steps the count brings an order to, a line saying so; a line that counts nothing draws neither.',
        'The only presses it draws itself open a sheet: a step’s, a new step’s, credo’s default again.',
      ],
      states: [
        {
          name: 'A company that set nothing',
          line: 'One quiet line saying credo’s default is in use, then today’s steps.',
        },
        {
          name: 'A line of its own',
          line: 'The company’s words as numbered steps, the order’s name where it reads another, the goods held and gone at their two steps.',
        },
        {
          name: 'A company that keeps no stock',
          line: 'The same steps with no goods at any of them.',
        },
        { name: 'With the keys', line: 'The same with each step’s key beside its word.' },
        { name: 'Each step opens its sheet', line: 'A pencil at the end of each step.' },
        {
          name: 'A line that counts its goods',
          line: 'The company’s own long words for the count beside the counting step, and a line under the two steps after it.',
        },
        {
          name: 'A line of its own, on a phone',
          line: 'The same path in one column, each button and pencil wrapping under the name.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/parts/FlowView.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'ProductStock',
      takes: [
        {
          prop: 'reply',
          is: 'content',
          line: 'The product’s figures and changes as the back end gave them; none while it is read, “failed” where it did not answer.',
        },
        { prop: 'unit', is: 'content', line: 'The product’s unit, said after each figure.' },
        {
          prop: 'canCount',
          is: 'meaning',
          line: 'Whether the person may count: the button and its box are drawn only for who may.',
        },
        {
          prop: 'onCount',
          is: 'meaning',
          line: 'What the page does with a count, in thousandths over the version read: it says kept, met a figure that moved, or failed.',
        },
        {
          prop: 'onReceive',
          is: 'meaning',
          line: 'What the page does with goods received, in thousandths over the version read: it says kept, met a figure that moved, or failed.',
        },
        { prop: 'opened', is: 'meaning', line: 'The box begins open, for a state that shows it.' },
        {
          prop: 'receiving',
          is: 'meaning',
          line: 'The box that begins open is the goods received’s, not the count’s.',
        },
        { prop: 'typed', is: 'content', line: 'What the open box begins with.' },
        {
          prop: 'said',
          is: 'meaning',
          line: 'The message the box begins with: the figure moved meanwhile, or the count failed.',
        },
        {
          prop: 'user',
          is: 'content',
          line: 'Who reads: who made a change is a link to their page for whoever may open staff; none draws words.',
        },
      ],
      decides: [
        {
          what: 'The figures’ labels and the lines of changes.',
          from: [
            { table: 'TYPE', key: 'fieldLabel' },
            { table: 'TYPE', key: 'caption' },
          ],
        },
        { what: 'A figure’s value.', from: [{ table: 'TYPE', key: 'bodyStrong' }] },
        { what: 'A figure below zero.', from: [{ table: 'TONES', key: 'danger' }] },
      ],
      fixes: [
        'The warehouse’s figure first and the held one beside it, each in the product’s unit.',
        'A figure below zero is drawn as it is, in the danger tone with its minus kept: a shortage refuses nothing.',
        'A count that met a figure that moved says the new one and keeps what was typed.',
        'A line of change names what moved it (an order by its number only for one who may open orders), who and when, and what it did in words: goods out, back, held or let go, or what was counted, with the figure left.',
      ],
      states: [
        { name: 'None yet', line: 'Two figures of 0 and the words that nothing has changed.' },
        {
          name: 'Two figures and what moved them',
          line: 'The figures, and a line for the count and one for the order that holds goods.',
        },
        {
          name: 'Held for orders',
          line: 'Under the figures, one line an order that holds goods, newest first (the number a link where orders may be opened, else “An order”), and a last line for what was held before the orders were kept.',
        },
        {
          name: 'Below zero',
          line: 'The warehouse’s figure below 0, as it is, in the danger tone.',
        },
        { name: 'One who may not count', line: 'The figures and lines, with no button.' },
        { name: 'The count open', line: 'The box with what was typed, and save and cancel.' },
        {
          name: 'Goods received open',
          line: 'The box of the quantity received, with what was typed, and save and cancel; no line about what is held.',
        },
        {
          name: 'Goods received, in the history',
          line: 'A line that says how many were received and the figure in the warehouse now.',
        },
        {
          name: 'The count open over goods held for orders',
          line: 'The box’s own description, under it and at the card’s width (the box alone is 180 wide), says how many are held and that they belong in the number, loaded ones too.',
        },
        {
          name: 'A line whose order is not named',
          line: 'A line that says an order moved the figures, with no number, for one who may not open orders.',
        },
        {
          name: 'The figure moved meanwhile',
          line: 'A warning with the figure it is now; the box keeps what was typed.',
        },
        { name: 'The count not saved', line: 'An error under the box; what was typed is kept.' },
        { name: 'Being read', line: 'One quiet line.' },
        { name: 'The read failed', line: 'An error that the stock could not be read.' },
        { name: 'Two figures, on a phone', line: 'The same, in the width of a phone.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/parts/ProductStock.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'MoveRow',
      takes: [
        {
          prop: 'label',
          is: 'content',
          line: 'The group’s name for a screen reader, “Chuyển trạng thái”; it is not drawn.',
        },
        {
          prop: 'moves',
          is: 'content',
          line: 'The statuses the company’s map allows from where the record stands, each its key, the act its button says (the company’s own, else “Chuyển sang” and the status’s name, never the status’s name alone) and, where the company picked one, the colour of that button (outlined in it); none draws no row.',
        },
        {
          prop: 'busy',
          is: 'meaning',
          line: 'Whether a move is being made: every button is busy and takes no second press.',
        },
        {
          prop: 'disabled',
          is: 'meaning',
          line: 'Whether the record cannot be moved yet (typed changes not saved): every button waits and takes no press, but one that saves nothing of the record.',
        },
        {
          prop: 'hint',
          is: 'content',
          line: 'A line under the buttons that says why they wait.',
        },
        {
          prop: 'main',
          is: 'content',
          line: 'The arranged row’s alone: the one move the page makes its filled button, before the others, the word it says and, where the company picked one, its colour (filled in it).',
        },
        {
          prop: 'acts',
          is: 'content',
          line: 'The arranged row’s alone: the page’s own presses beside the moves (the confirm, the give), each its key, its words, the company’s colour for it and what it does; the one marked main is the filled button.',
        },
        {
          prop: 'arranged',
          is: 'meaning',
          line: 'The order page’s row from a tablet’s width: the main step, the plain press, then the outlined ones, joined to the acts row it stands in; none keeps the row as it was.',
        },
        { prop: 'onMove', is: 'content', line: 'What a press does, given the status’s key.' },
        {
          prop: 'says',
          is: 'content',
          line: 'What the last move left, drawn under the buttons: a refusal, or a newer record.',
        },
        {
          prop: 'inline',
          is: 'meaning',
          line: 'That the row has no box of its own: its presses join the acts row it stands in.',
        },
      ],
      decides: [
        {
          what: 'The gap between the label, the buttons and the line.',
          from: [{ table: 'SPACING', key: 'xs' }],
        },
      ],
      fixes: [
        'One button for each move, in the order the company’s map lists them, each an ActionButton of another meaning than the main.',
        'A press moves at once: no question is asked.',
        'With no move there is no row, not an empty one.',
      ],
      states: [
        { name: 'No move', line: 'Nothing is drawn.' },
        { name: 'One move', line: 'One button, named for the company’s act.' },
        {
          name: 'Three moves',
          line: 'Three buttons side by side, wrapping where the width ends, two of them named “Chuyển sang” and the status.',
        },
        { name: 'No act named', line: 'Every button named “Chuyển sang” and its status.' },
        { name: 'Busy', line: 'Every button busy.' },
        {
          name: 'Held',
          line: 'Every button disabled and, under them, a line that says to save first.',
        },
        { name: 'Refused', line: 'The buttons and, under them, an error line that says why.' },
        {
          name: 'In colours',
          line: 'In the order page’s row: a filled main and two others, outlined in the colours a company picked for them, and one with none picked in the default look.',
        },
        {
          name: 'A draft order, held while unsaved',
          line: 'The give filled and waiting, and under it the line that says to save first.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/molecules/MoveRow.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'RecordActs',
      takes: [
        {
          prop: 'acts',
          is: 'content',
          line: 'The record’s one list of acts, the same QuickActs draws on a phone: each its key, words, icon and press or address, `only` a phone’s or the PC’s, `tight` where the head is narrow.',
        },
        {
          prop: 'edit',
          is: 'content',
          line: 'The record’s edit: whether it is on, the words that start and stop it and what each press does; none draws none.',
        },
      ],
      decides: [
        { what: 'The gap between the acts.', from: [{ table: 'SPACING', key: 'xs' }] },
        { what: 'The icons’ size.', from: [{ table: 'ICON_SIZES', key: 'button' }] },
      ],
      fixes: [
        'The order: the acts as listed, then the edit, on one line that does not wrap.',
        'The edit is the main act with its pencil, or a quiet “stop” while editing.',
        'A `tight` act is a framed button with words from 1200, and below it the same act as a framed icon named by them.',
      ],
      states: [
        {
          name: 'A person’s acts',
          line: 'Two tight acts, then the edit.',
        },
        {
          name: 'Editing',
          line: 'The quiet “stop” alone, where the read head’s edit stood.',
        },
        { name: 'A locked person', line: 'The unlock, a framed button, and no edit.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/molecules/RecordActs.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'SearchRow',
      takes: [
        {
          prop: 'children',
          is: 'content',
          line: 'The list’s search box: it takes the row’s width.',
        },
        {
          prop: 'end',
          is: 'content',
          line: 'What stands at the row’s end, as wide as it is (the filter button); none leaves the box the whole row.',
        },
      ],
      decides: [],
      fixes: [
        'Its place: under the title row, 8 px from it and 10 px above the first row, the same on every phone list.',
        'It sticks at the screen’s top, under a `ListTitleRow`, while the list scrolls, on the page’s own ground.',
        'Its box is always shown, never behind an icon; the box’s own x empties it.',
      ],
      states: [
        { name: 'Box alone', line: 'The search box over the whole row.' },
        { name: 'With its end', line: 'The box, and a button at the row’s end.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/atoms/SearchRow.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'ListTitleRow',
      takes: [
        { prop: 'title', is: 'content', line: 'The list’s title.' },
        {
          prop: 'add',
          is: 'content',
          line: 'The page’s add: its whole words, its short word where the press is filled, and the address it opens or the press it does; none draws the title alone.',
        },
        {
          prop: 'back',
          is: 'content',
          line: 'The way back before the title: More’s, for a page a row of the More page opened; none draws none.',
        },
      ],
      decides: [{ what: 'The icon’s size.', from: [{ table: 'ICON_SIZES', key: 'bar' }] }],
      fixes: [
        'Its add: the last of the title row, a filled press with its short word where one is given, else the “+” in the brand’s colour.',
        'It stays at the screen’s top while the list scrolls, 8 px of its ground over it, on the page’s own ground.',
        'Its look is the title row’s: 44 px at least, the title a level-2 heading at the list title’s size.',
        'The title is at 26 px; a filled add ends at the page’s own edge, a lone “+” 8 px from the screen’s.',
      ],
      states: [
        { name: 'Title and add', line: 'The title and its filled press at the end.' },
        { name: 'Title alone', line: 'The title, and nothing to add.' },
        {
          name: 'With a way back',
          line: 'The way back before the title, and the press at the end.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/organisms/ListTitleRow.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'AddAct',
      takes: [
        {
          prop: 'label',
          is: 'content',
          line: 'The act’s words: the name a reader of the screen hears.',
        },
        {
          prop: 'short',
          is: 'content',
          line: 'The word drawn in a filled press; none draws the “+” alone.',
        },
        { prop: 'to', is: 'content', line: 'An address in the app it opens.' },
        { prop: 'onClick', is: 'content', line: 'The press it does, where it opens no address.' },
      ],
      decides: [
        {
          what: 'The icon’s size.',
          from: [
            { table: 'ICON_SIZES', key: 'bar' },
            { table: 'ICON_SIZES', key: 'button' },
          ],
        },
      ],
      fixes: [
        'With no short word, an `IconAction` in the brand’s colour: the “+” of a page that draws its own head.',
        'With a short word, a filled button 44 px tall with the “+” and the word: the add of `ListTitleRow`.',
      ],
      states: [
        { name: 'An address', line: 'The “+” that opens an address in the app.' },
        { name: 'A press', line: 'The “+” that acts when pressed.' },
        { name: 'With a word', line: 'The filled press with its word.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/molecules/AddAct.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'FilterBar',
      takes: [
        {
          prop: 'search',
          is: 'content',
          line: 'The list’s search box, drawn first and taking the free width.',
        },
        {
          prop: 'filters',
          is: 'content',
          line: 'The filters, each its key, its name, the control that draws it, whether it is set, and where it sits: always in the row, in the row from a PC and in “More” below it, in the row unless the clear button is drawn (then as the one from a PC), or in “More” only; one that gives way (`gives`) waits in “More” from a PC too where the row has no room for every control on one line.',
        },
        {
          prop: 'columns',
          is: 'content',
          line: 'The button that chooses the table’s columns (`ColumnChoice`), drawn after “More” from a PC’s width alone, where the list is a table; none draws none.',
        },
        {
          prop: 'clear',
          is: 'content',
          line: 'What the clear button does; given only while something narrows, and without it the button is not drawn.',
        },
        {
          prop: 'link',
          is: 'content',
          line: 'What gives the page’s address; given, the link icon is drawn from 768, after “More” and the columns’ button, and a press copies the address; without it no link is drawn.',
        },
      ],
      decides: [
        {
          what: 'The least width of the search box.',
          from: [{ table: 'SIZES', key: 'searchLeast' }],
        },
        { what: 'The gap between the controls.', from: [{ table: 'SPACING', key: 'sm' }] },
        { what: 'The badge’s colour.', from: [{ table: 'TONES', key: 'danger' }] },
        {
          what: 'A filter’s name above it in the popover.',
          from: [{ table: 'TYPE', key: 'fieldLabel' }],
        },
        { what: 'The button’s icon.', from: [{ table: 'ICON_SIZES', key: 'button' }] },
      ],
      fixes: [
        'One line that never runs past the page’s margin: the search takes the free width and is never drawn narrower than its least, so a row of many filters moves its filters into “More” rather than squeeze it; on a tablet a select yields its width with the search, so that the line stays one with the clear button drawn; where even that leaves no room (a search or a filter set at 1280, with “Clear filters” after the columns), the last control wraps under the row.',
        'Which filters sit in the row is the stylesheet’s, by width (the break at 1200 px): a filter is drawn once at each width, the row’s copy and the popover’s copy each shown at theirs.',
        '“More” (a sliders icon and the word) is drawn only where filters are left over; a badge on it counts the left-over filters that are set and is hidden at none; its name for a reader of the screen says the count.',
        'The popover (a `ButtonPopover`) stacks the left-over filters, each under its name, full width; a change applies at once; it closes as `ButtonPopover` does, the focus going back to “More”.',
        'Below 1200 every press in the row and the popover is at least 44 px.',
        'The clear button (a filter-off icon, named and tipped “Clear filters”) ends the row, outside “More”, and is drawn only while the list passes `clear`.',
        'The columns’ button, where the list gives it, stands after “More” and before the clear button, from 1200 alone: a tablet’s and a phone’s list is not a table.',
        'A filter of `look` `switch` stands in “More” as its own switch with its sentence beside it and no name above it, its row 44 px below 1200 (rules 26 and 42); one of `look` `range` stands in a right column and names itself. Where “More” holds a range its popover is two columns (`ButtonPopover` `wide`), scrolling inside where it is taller than the window; with none it is one column as before.',
        'The link icon (framed as the clear button, named and tipped “Copy link”, “Copied” for two seconds after a press) is drawn from 768, after “More” and the columns’ button and before the clear button; without `link` nothing of it is drawn.',
      ],
      states: [
        {
          name: 'Popover',
          line: 'The row with “More” and the popover it opens, the position and the contract type stacked under their names.',
        },
        {
          name: 'Many filters',
          line: 'A narrow row: the search at its least width, one filter set, the badge counting it.',
        },
        {
          name: 'With columns',
          line: 'The row of a PC’s table: the search, the filters and the columns’ button at its end.',
        },
        {
          name: 'Statuses counted',
          line: 'The status select said by its count: “2 statuses”, one box wide whatever is chosen, its ✕ clearing them.',
        },
        {
          name: 'More with ranges',
          line: '“More” holding a switch and two ranges of days: two columns, the switch left with its sentence, the ranges right each with its presets under its box.',
        },
        {
          name: 'The link',
          line: 'The row with the link icon after “More”: a press copies the page’s address and says “Copied”.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/molecules/FilterBar.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'CountSelect',
      takes: [
        { prop: 'label', is: 'content', line: 'The select’s name, for a reader of the screen.' },
        {
          prop: 'all',
          is: 'content',
          line: 'What the box says while none is chosen (“Tất cả trạng thái”).',
        },
        {
          prop: 'many',
          is: 'content',
          line: 'What the box says for more than one choice, given their count (“3 trạng thái”).',
        },
        { prop: 'data', is: 'content', line: 'The choices, each its key and its words.' },
        { prop: 'value', is: 'content', line: 'The keys chosen now.' },
        {
          prop: 'onChange',
          is: 'content',
          line: 'What it does with the keys chosen after a change.',
        },
        {
          prop: 'inPopover',
          is: 'meaning',
          line: 'That it stands in a popover: its list is then drawn inside it.',
        },
      ],
      decides: [],
      fixes: [
        'Mantine’s `MultiSelect` with no pills: its box says `all`, the one choice’s words or `many(count)`, always in the text’s colour and never as a grey placeholder (rule 36).',
        'A ✕ clears the choice while any is chosen.',
        'It is as wide as its longest words, so none is cut (rule 33), but in a tablet’s filter bar, where it fills its place and its value ends in “…”; its list is Mantine’s, a press below 1200 a press tall.',
      ],
      states: [
        { name: 'None chosen', line: 'The “all” words, no ✕.' },
        { name: 'One chosen', line: 'The one choice’s words and a ✕.' },
        { name: 'Several chosen', line: 'The count’s words and a ✕, not a pill for each.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/atoms/CountSelect.test.tsx' },
      followed: 'yes',
    },
    {
      part: 'DaysFilter',
      takes: [
        { prop: 'label', is: 'content', line: 'The filter’s name, above its box.' },
        {
          prop: 'box',
          is: 'content',
          line: 'The range box the screen draws (`RangeFilter` makes it with its days, its placeholder and its limit): pressed, never typed, its calendar inside the popover.',
        },
        {
          prop: 'presets',
          is: 'content',
          line: 'The presets under the box, each its key, its words, whether the range is it and what a press does.',
        },
      ],
      decides: [],
      fixes: [
        'The name, the range box and under it the presets as choice pills, three a row, 44 px below 1200.',
        'The pill of the preset the range is, lit, is the screen’s say; a press on a pill calls its own act, so a screen makes a lit one clear the range and another set its days (`RangeFilter` does).',
      ],
      states: [
        { name: 'No range', line: 'The empty box and the presets, none lit.' },
        { name: 'A preset', line: 'A week: its preset lit, its days in the box.' },
        { name: 'Its own days', line: 'Days picked in the box: no preset lit.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/molecules/DaysFilter.test.tsx' },
      followed: 'yes',
    },
    {
      part: 'ColumnChoice',
      takes: [
        {
          prop: 'words',
          is: 'content',
          line: 'The button’s word, its name for a reader of the screen and the foot’s “back to default”.',
        },
        {
          prop: 'groups',
          is: 'content',
          line: 'The ticks under their groups’ small headings: each group its key and its words, each tick its key, its words and whether its column is drawn.',
        },
        {
          prop: 'onTick',
          is: 'content',
          line: 'What a press on a tick does, by its key and whether it is ticked now.',
        },
        {
          prop: 'onReset',
          is: 'content',
          line: 'What “back to default” does; given only while the choice differs from the default, and without it the button is not drawn.',
        },
      ],
      decides: [
        { what: 'A group’s heading.', from: [{ table: 'TYPE', key: 'fieldLabel' }] },
        {
          what: 'The gap between the ticks and between the groups.',
          from: [
            { table: 'SPACING', key: 'xs' },
            { table: 'SPACING', key: 'md' },
          ],
        },
        { what: 'The button’s icon.', from: [{ table: 'ICON_SIZES', key: 'button' }] },
      ],
      fixes: [
        'One button, an icon and the word, named for a reader of the screen; it opens a `ButtonPopover` that scrolls inside where the ticks are many.',
        'The ticks stand under their groups’ small headings in the order given; a tick is a square box, since any number of columns may stand.',
        'A press on a tick applies at once and the popover stays open; “Back to default” stands at the foot only while the screen gives it a press.',
        'It closes as `ButtonPopover` does: a press outside or Escape, the focus going back to the button.',
        'It knows no record: the screen gives its words, its groups and what a tick does.',
      ],
      states: [
        {
          name: 'The button',
          line: 'The button alone; a press opens the ticks under their groups.',
        },
        {
          name: 'Back to default',
          line: 'The choice differs from the default: “Back to default” stands at the foot of the ticks.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/molecules/ColumnChoice.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'Pager',
      takes: [
        {
          prop: 'total',
          is: 'content',
          line: 'How many rows the list holds in all; with the smallest page or fewer nothing is drawn.',
        },
        { prop: 'page', is: 'content', line: 'The page shown, from 1, from a tablet’s width.' },
        { prop: 'pageSize', is: 'content', line: 'The rows a page holds: 20, 50 or 100.' },
        { prop: 'shown', is: 'content', line: 'How many rows a phone shows now.' },
        { prop: 'onPage', is: 'content', line: 'What a press of a page number or an arrow does.' },
        { prop: 'onSize', is: 'content', line: 'What it does when another page size is chosen.' },
        {
          prop: 'onMore',
          is: 'content',
          line: 'What a phone’s “more” does: the screen shows 20 more rows.',
        },
        {
          prop: 'narrowed',
          is: 'meaning',
          line: 'Whether a search or a filter narrows the list: from a tablet’s width the range is drawn even for one page.',
        },
      ],
      decides: [{ what: 'The range’s style.', from: [{ table: 'TYPE', key: 'caption' }] }],
      fixes: [
        'Drawn under a list, and only while the list holds more rows than the smallest page (20); while a search or a filter narrows it, from a tablet’s width, the range is drawn even for one page.',
        'From a tablet’s width: the range over the total at its start, the page numbers and the page size at its end; every press is at least 44 px below 1200.',
        'On a phone: no numbers, one full-width quiet button with the count left, each press showing 20 more rows; it goes once every row is shown.',
      ],
      states: [
        { name: 'Pages', line: 'The range, the page numbers and the page size.' },
        { name: 'On a phone', line: 'One “more” button with the count left.' },
        {
          name: 'Narrowed to one page',
          line: 'The range alone, over the few rows a search or a filter left.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/molecules/Pager.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'FilterDrawer',
      takes: [
        {
          prop: 'words',
          is: 'content',
          line: 'The button’s words, the drawer’s title, the clear’s words, the main act’s words given its count, and the close’s name.',
        },
        {
          prop: 'groups',
          is: 'content',
          line: 'The filters, one section each: its key, its name, its choices (key, words and, for a department, its colour slot: the chip then begins with a dot of that colour), the key chosen now and the key a clear sets it back to (none for a view such as a status); a filter marked multi lets several choices be on at once, its chosen and its draft their keys joined by a comma, “All” clearing them; a filter of kind select is drawn as a searchable select, and one of kind range as its chips (each a range of days) with the range box under them, its draft the two days joined by two dots.',
        },
        {
          prop: 'set',
          is: 'content',
          line: 'How many filters are set now; the button shows it while it is above none.',
        },
        {
          prop: 'lead',
          is: 'content',
          line: 'What stands before the button in its row and takes the room left: the list’s search box.',
        },
        {
          prop: 'countOf',
          is: 'content',
          line: 'How many records the filters of a draft keep: the main act’s number.',
        },
        {
          prop: 'onApply',
          is: 'content',
          line: 'What the main act does with the draft: the screen writes it.',
        },
        {
          prop: 'selectBox',
          is: 'content',
          line: 'The box a choice section draws, the screen’s own.',
        },
      ],
      decides: [
        { what: 'The drawer’s title style.', from: [{ table: 'TOKENS', key: 'dialogTitle' }] },
        { what: 'The button’s icon.', from: [{ table: 'ICON_SIZES', key: 'inline' }] },
        { what: 'The button’s words.', from: [{ table: 'TYPE', key: 'filterButton' }] },
      ],
      fixes: [
        'The button: a filter icon (16) and its words (15), 44 px, a plain line, on a phone the search box’s grey with no edge, drawn 40 high; with filters set, the brand’s tint (from 768 its line too) with their number (12) beside its words, never red: the list has no chip row or count line, so the tint is the narrowing’s sign.',
        'The drawer: from the bottom, as tall as its sections and never over nine tenths of the screen, drawn where it stands, never in a portal; a grab handle on top, a pull down on it closes it.',
        'A section: the filter’s name over its choices as chips that wrap, 44 px at least, “All” first where the filter has one, one chosen at a time, the chosen one filled with the company’s colour and its words in the ink that colour takes; a department’s chip begins with a dot of its colour, the department words’ and the avatars’; no counts on them. The section’s name is small and grey: 14, at semibold.',
        'A section of kind select is a searchable select with “All” first, for a list too long for chips (the customers); one of kind range is its chips, “All” first, and under them the range box, which a chip sets and the box lights the chip of; a section of no kind is drawn as it was.',
        'The choices are a draft: nothing applies until the main act; the close, a press outside, Escape and a pull down drop the draft, and the next opening starts from what is applied.',
        'The foot stays while the sections scroll: “Clear filters” and the main act side by side, the main act at the right, filled in the brand’s colour, its number live with the draft. The clear puts the draft’s filters back, never a status or a sort.',
      ],
      states: [
        { name: 'Bare', line: 'The button with nothing set.' },
        {
          name: 'Set',
          line: 'A filter set: its number in the button, and its chip filled with the company’s colour in the drawer.',
        },
        {
          name: 'A select section',
          line: 'A long list as a searchable select, “All” first.',
        },
        {
          name: 'A range section',
          line: 'A range of days as its chips and, under them, the range box.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/organisms/FilterDrawer.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'PickerSheet',
      takes: [
        { prop: 'opened', is: 'meaning', line: 'Whether it is open over its list.' },
        {
          prop: 'onClose',
          is: 'content',
          line: 'What it does when it is closed unchanged (the scrim, the close, Escape, a pull down on the handle).',
        },
        { prop: 'title', is: 'content', line: 'The filter’s name: the dialog’s title.' },
        {
          prop: 'choices',
          is: 'content',
          line: 'The choices: each its key, its words and how many records it keeps.',
        },
        { prop: 'chosen', is: 'content', line: 'The key of the choice set now.' },
        {
          prop: 'onPick',
          is: 'content',
          line: 'What it does when a choice is pressed: the screen applies it and closes the sheet.',
        },
      ],
      decides: [{ what: 'Its title’s style.', from: [{ table: 'TOKENS', key: 'dialogTitle' }] }],
      fixes: [
        'Its place: from the bottom of the screen, as tall as its choices and never over nine tenths of it, drawn where it stands, never in a portal; a grab handle on top, a pull down on it closes the sheet.',
        'Its rows: 52 px, a radio, the words and, at the end in muted text, the count; the chosen row on the brand’s tint.',
        'A press applies at once: there is no “Done” and no “Apply”.',
        'The row is named by its words alone, its count its description.',
      ],
      states: [
        {
          name: 'A choice made',
          line: 'Closed until its button is pressed; a row pressed is chosen and closes the sheet.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/organisms/PickerSheet.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'StepSheet',
      takes: [
        {
          prop: 'draft',
          is: 'content',
          line: 'The step as it stands: its name, the company’s words for its button, what the button says without them, its colour.',
        },
        {
          prop: 'languages',
          is: 'content',
          line: 'The languages the company uses: a box a language, or one box where it uses one; none draws both.',
        },
        {
          prop: 'keys',
          is: 'meaning',
          line: 'Each colour’s code name beside its own, for the one who writes the file.',
        },
        { prop: 'busy', is: 'meaning', line: 'Whether the save is under way.' },
        { prop: 'problem', is: 'content', line: 'Why the last save did not take.' },
        {
          prop: 'adding',
          is: 'meaning',
          line: 'A new step, not one that is there: its title says so.',
        },
        {
          prop: 'onUp',
          is: 'content',
          line: 'One place up among the shop’s own steps; none draws no press.',
        },
        {
          prop: 'onDown',
          is: 'content',
          line: 'One place down among the shop’s own steps; none draws no press.',
        },
        {
          prop: 'removal',
          is: 'content',
          line: 'What a removal brings, said before the second press, or why the step stays; none draws neither.',
        },
        {
          prop: 'countGoes',
          is: 'content',
          line: 'What is said under “Lên”, “Xuống” and “Bước phụ” where the press would take the count; none says nothing.',
        },
        {
          prop: 'offLines',
          is: 'content',
          line: 'What is said as the recording of the goods’ leaving is switched off.',
        },
        {
          prop: 'unnamedLines',
          is: 'content',
          line: 'What is said as the order’s own name, there as the sheet opened, is emptied.',
        },
        {
          prop: 'onSave',
          is: 'content',
          line: 'What it does at “Lưu”, handed only what was changed.',
        },
        {
          prop: 'onClose',
          is: 'content',
          line: 'What it does when it is closed with nothing saved.',
        },
      ],
      decides: [{ what: 'Its title’s style.', from: [{ table: 'TOKENS', key: 'dialogTitle' }] }],
      fixes: [
        'A sheet from the bottom on a phone, a window from 768.',
        'The name’s boxes, then the button’s, then the colour and the icon, side by side from 768; then what only this step has.',
        'The count’s tick stands on every step of the shop’s own path, closed with what it needs where the steps make no count; ticked, the count button’s own words set in under it.',
        'A button’s box left empty says credo’s words, shown faint in it.',
        'Nothing is stored before “Lưu”; a step with no name cannot be saved.',
      ],
      states: [
        { name: 'One language', line: 'One box for the name and one for the button.' },
        { name: 'Two languages', line: 'A box a language for each.' },
        { name: 'With the colours’ code names', line: 'The colour says its code name too.' },
        { name: 'Saved by someone else first', line: 'It says so and keeps what was typed.' },
        { name: 'A new step', line: 'Empty boxes; “Lưu” waits for a name.' },
        {
          name: 'A step of the shop’s own',
          line: '“Lên”, “Xuống” and “Xóa bước”, which says what goes before it is pressed again.',
        },
        {
          name: 'A delivery step',
          line: 'The order’s own name too, and whether the goods’ leaving is recorded.',
        },
        {
          name: 'A step that counts goods',
          line: 'Under the fold, the tick on with its box for the button’s words; “Xuống” and the removal say the count would go.',
        },
        {
          name: 'A step that cannot count',
          line: 'Under the fold, the tick closed with one sentence of what it needs.',
        },
        {
          name: 'A name for an order delivered in part',
          line: 'Under its box, that name’s own colour and icon.',
        },
        {
          name: 'Back to credo’s default',
          line: 'What is lost, a line each, and one press that takes it.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/parts/FlowSettings.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'RecordOwn',
      takes: [
        {
          prop: 'own',
          is: 'content',
          line: 'What the form’s boxes hold, their refusals among it (`useOwnBoxes`).',
        },
        { prop: 'bare', is: 'meaning', line: 'Inside a window, whose title names the boxes.' },
        {
          prop: 'sources',
          is: 'content',
          line: 'Each list of fields with the `extra` that holds its values.',
        },
        { prop: 'titled', is: 'meaning', line: 'The section’s name over values standing open.' },
        {
          prop: 'folded',
          is: 'meaning',
          line: 'On a page that is folds already, one field folds too.',
        },
        { prop: 'act', is: 'content', line: 'The press that changes the values, for who may.' },
      ],
      decides: [
        { what: 'The fold’s title on a phone.', from: [{ table: 'TYPE', key: 'rowTitle' }] },
      ],
      fixes: [
        'Up to three fields stand open; more stand in one fold.',
        'A field with no value is left out of what is read.',
      ],
      states: [
        { name: 'No field', line: 'Nothing is drawn.' },
        { name: 'Three boxes', line: 'Open, under the section’s name, long names wrapping.' },
        { name: 'Thirty boxes in a fold', line: 'One fold as long as a row, closed.' },
        { name: 'Three values read', line: 'Name over value, two a row from 768.' },
        { name: 'Thirty values in a fold', line: 'One fold, its grey line the number held.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/parts/RecordOwn.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'OrderMessage',
      takes: [
        { prop: 'count', is: 'content', line: 'How many lines the record holds.' },
        { prop: 'message', is: 'content', line: 'What the customer sent, where anything.' },
        { prop: 'whole', is: 'meaning', line: 'Read by who carries the goods: all of it at once.' },
        { prop: 'onType', is: 'content', line: 'Types the products, for who may.' },
        { prop: 'photos', is: 'content', line: 'The message’s photos, under its words.' },
        {
          prop: 'ruledAbove',
          is: 'meaning',
          line: 'Whether the goods above end with a line, so the closed fold under them draws none of its own.',
        },
        {
          prop: 'firstWords',
          is: 'meaning',
          line: 'Whether the closed fold says the message’s first words in grey under its title.',
        },
        { prop: 'children', is: 'content', line: 'The goods, where there are lines.' },
      ],
      decides: [
        { what: 'The fold’s title.', from: [{ table: 'TYPE', key: 'rowTitle' }] },
        {
          what: 'The grey line that says there are none.',
          from: [{ table: 'TYPE', key: 'caption' }],
        },
      ],
      fixes: [
        'The words are drawn at the reading size with their line breaks, never grey.',
        'With lines and nothing sent, the goods are drawn as if this were not there.',
      ],
      states: [
        { name: 'Nothing sent', line: 'The grey line alone.' },
        {
          name: 'A text, with the press that types the products',
          line: 'The words whole, then the press.',
        },
        { name: 'A long text', line: 'Twelve lines, then “Xem hết”.' },
        { name: 'Lines, the text in a fold', line: 'The goods, then a closed fold.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/pages/client/OrderByMessage.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'StockChoices',
      takes: [
        {
          prop: 'line',
          is: 'content',
          line: 'The company’s line: its own steps, whether it records the leaving, and the two moments chosen.',
        },
        { prop: 'busy', is: 'meaning', line: 'Whether the save is under way.' },
        { prop: 'problem', is: 'content', line: 'Why the last save did not take.' },
        { prop: 'onChange', is: 'content', line: 'What it does with a change, handed at once.' },
      ],
      decides: [{ what: 'The sentence’s style.', from: [{ table: 'TYPE', key: 'caption' }] }],
      fixes: [
        'A switch first; off draws no choice.',
        '“Hàng rời cửa hàng” is offered only where the line records it.',
        'No “Lưu”: each change is saved as it is made.',
      ],
      states: [
        { name: 'Orders touch no goods', line: 'The switch alone, off.' },
        {
          name: 'Held from the confirm, out as they leave',
          line: 'The two sets of cards and the sentence about counting again.',
        },
        {
          name: 'A line that records no leaving',
          line: 'Only “Khách đã nhận hàng” to take the goods out.',
        },
        { name: 'Saved by someone else first', line: 'It says so over the newer choices.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/pages/client/StockSteps.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'StepPeople',
      takes: [
        { prop: 'title', is: 'content', line: 'The press the list is for: the dialog’s title.' },
        {
          prop: 'owner',
          is: 'content',
          line: 'The owner’s name, who stands first, ticked for good; none where the page knows no name.',
        },
        {
          prop: 'departments',
          is: 'content',
          line: 'The company’s departments; none draws no choice by department.',
        },
        {
          prop: 'people',
          is: 'content',
          line: 'The working people but the owner, each with their department and whether they see the records.',
        },
        {
          prop: 'list',
          is: 'content',
          line: 'The stored list; none for a step with today’s right.',
        },
        {
          prop: 'unlisted',
          is: 'content',
          line: 'The words of the choice that keeps no list, where the step is not for everybody with the right; none says so.',
        },
        {
          prop: 'record',
          is: 'meaning',
          line: 'What the press is made on, an order or a delivery note: the words for who cannot see it.',
        },
        {
          prop: 'kept',
          is: 'meaning',
          line: 'The page has no staff to name: how many people the stored list names and leaves out, shown as counts; no choice of people, and the list given holds none.',
        },
        { prop: 'busy', is: 'meaning', line: 'Whether the save is under way.' },
        { prop: 'problem', is: 'content', line: 'Why the last save did not take.' },
        {
          prop: 'onSave',
          is: 'content',
          line: 'What it does at “Lưu”, handed the list to store, none for today’s right.',
        },
        {
          prop: 'onClose',
          is: 'content',
          line: 'What it does when it is closed with nothing saved.',
        },
      ],
      decides: [{ what: 'Its title’s style.', from: [{ table: 'TOKENS', key: 'dialogTitle' }] }],
      fixes: [
        'A sheet from the bottom on a phone, a window from 768.',
        'Three choices as cards: no list (everybody with the right, or who the screen says), by department (only where the company has one), one by one.',
        'The owner stands first, ticked and not to be unticked.',
        'People are listed whole by name; a search box only above twenty of them.',
        'Nothing is stored before “Lưu”; an id the staff no longer holds stays in the list.',
      ],
      states: [
        { name: 'Four people, no department', line: 'One of them ticked.' },
        {
          name: 'Five departments',
          line: 'One department ticked, with the two folds that add and leave out people.',
        },
        { name: 'One added and one left out', line: 'Each fold’s line says who.' },
        { name: 'Nobody left', line: 'Nothing ticked: it says that only the owner may press.' },
        {
          name: 'Somebody who cannot open orders',
          line: 'Their row says they cannot see orders yet.',
        },
        {
          name: 'People shown as counts',
          line: 'No person to name: departments alone to tick, the people already chosen counted.',
        },
        {
          name: 'The line under a step',
          line: 'Who may press, as a press that opens the sheet, naming the press where the step draws no button, with what else is said of the step (StepLine).',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/parts/StepPeople.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'MenuSheet',
      takes: [
        { prop: 'opened', is: 'meaning', line: 'Whether it is open over its page.' },
        {
          prop: 'onClose',
          is: 'content',
          line: 'What it does when it is closed (the scrim, the close, Escape, a pull down on the handle, or a row pressed).',
        },
        { prop: 'title', is: 'content', line: 'The menu’s name: the dialog’s title.' },
        {
          prop: 'acts',
          is: 'content',
          line: 'The rows: each its words and either an address in the app or what it does.',
        },
        {
          prop: 'above',
          is: 'content',
          line: 'A row of the screen’s own drawn above the acts: the user menu’s text size.',
        },
      ],
      decides: [{ what: 'Its title’s style.', from: [{ table: 'TOKENS', key: 'dialogTitle' }] }],
      fixes: [
        'Its place: from the bottom of the screen, as tall as its rows and never over nine tenths of it, drawn where it stands, never in a portal; a grab handle on top, a pull down on it closes the sheet.',
        'Its rows: 52 px, the words alone at 500 with a hairline between every row, each pressed to do its act and close the sheet.',
        'Its text-size row, where the screen gives one as `above`: three segments of 44 px (Thường, Lớn, Rất lớn), a press applies at once.',
      ],
      states: [
        {
          name: 'Opened by the user mark',
          line: 'Closed until the mark is pressed; a row pressed does its act and closes the sheet.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/organisms/MenuSheet.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'TextSizeChoice',
      takes: [
        {
          prop: 'label',
          is: 'content',
          line: 'The row’s name, above the segments and as their group’s name.',
        },
        { prop: 'value', is: 'meaning', line: 'The size now chosen.' },
        {
          prop: 'data',
          is: 'content',
          line: 'The sizes as value and words, in the language shown.',
        },
        {
          prop: 'onChange',
          is: 'content',
          line: 'What a press on a size does: the screen applies it at once.',
        },
      ],
      decides: [],
      fixes: [
        'Its shape: the name over three segments across the width, each 44 px tall.',
        'Its place: the user menu’s sheet on a phone, above the acts.',
        'Its state: none; the screen says which size is chosen.',
      ],
      states: [{ name: 'Three sizes', line: 'The name over the segments, the chosen one filled.' }],
      serves: 'A screen picks parts, never a style',
      heldBy: 'review',
      followed: 'yes',
      used: true,
    },
    {
      part: 'ListRow',
      takes: [
        { prop: 'lead', is: 'content', line: 'The row’s picture (the avatar); none draws none.' },
        {
          prop: 'leadFirst',
          is: 'meaning',
          line: 'That `lead` is part of what the row says (a stop’s number), not its picture: it stands on the name’s first line and is heard before the name.',
        },
        {
          prop: 'name',
          is: 'content',
          line: 'The record’s name: what a reader of the screen calls the row.',
        },
        {
          prop: 'line',
          is: 'content',
          line: 'The one muted line under the name (words, or parts with a Placeholder where one is missing); empty draws the placeholder.',
        },
        {
          prop: 'placeholder',
          is: 'content',
          line: 'What stands where the line is empty: a Placeholder, drawn inline.',
        },
        { prop: 'tag', is: 'content', line: 'A tag after the line; none draws none.' },
        {
          prop: 'dim',
          is: 'meaning',
          line: 'Whether the record is locked: its name is drawn in the secondary grey (its tag still says so).',
        },
        {
          prop: 'first',
          is: 'meaning',
          line: 'That it is a group’s first row, which has no divider above it.',
        },
        {
          prop: 'acts',
          is: 'content',
          line: 'The acts a left swipe shows: each its words, its icon and what it does or the address it follows.',
        },
        {
          prop: 'onMenu',
          is: 'content',
          line: 'What the action icon at the end does when pressed: open the row’s sheet of acts, which the list draws; none given, no icon.',
        },
        { prop: 'swiped', is: 'meaning', line: 'Whether the row is slid open over its acts.' },
        {
          prop: 'onSwiped',
          is: 'content',
          line: 'What it does when a swipe, a press or a focus on an act opens or closes it.',
        },
        { prop: 'onOpen', is: 'content', line: 'What it does when pressed: open the record.' },
      ],
      decides: [
        { what: 'The name’s weight.', from: [{ table: 'WEIGHTS', key: 'emphasis' }] },
        {
          what: 'The picture’s size, in a person’s row.',
          from: [{ table: 'SIZES', key: 'avatarList' }],
        },
      ],
      fixes: [
        'Its size: 66 px at the least on the white ground, 16 at the start and none at the end (the words run to the action icon), 12 between the parts, the name at 16 and the line at 14 (a line wraps and is never cut); its divider is a hairline across the full width, between rows only.',
        'It is one press, named by the name alone, the line its description; the name is never drawn as a link.',
        'Its swipe: a drag to the left, more across than down, slides the row over its acts (80 px each, icon over words, the first on the brand’s colour, the others on the sunken grey); a vertical drag still scrolls the page.',
        'Its acts follow the row in the tab order, and the row slides open while one holds the focus.',
        'Its action icon (three dots, a 48 px press 4 px from the edge, corners of 12) sits beside the row’s press at its end, never inside it, and calls `onMenu`, which opens the sheet of the row’s quick acts, titled by the name; the row’s press is unchanged and the swipe stays.',
        'Its tag keeps its whole word: the line’s words give way to it, never the other way.',
      ],
      states: [
        { name: 'Plain', line: 'A picture, the name and its line, the action icon at its end.' },
        { name: 'Placeholder', line: 'No line: the placeholder in italic.' },
        {
          name: 'With a tag',
          line: 'A tag after the line; the name in grey, as a locked record’s.',
        },
        { name: 'Swiped open', line: 'Slid to the left over its two acts.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/atoms/ListRow.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'RemovableChips',
      takes: [
        {
          prop: 'chips',
          is: 'content',
          line: 'Each chip’s key, its words, and the words that name its remove button.',
        },
        {
          prop: 'onRemove',
          is: 'content',
          line: 'What a press on a chip’s remove asks of the screen, with the chip’s key: the chips never remove themselves.',
        },
      ],
      decides: [],
      fixes: [
        'Its look: Mantine’s pills in a group, each with a remove button the keyboard reaches.',
        'Its state: only the chips it is given; a press asks and the screen decides.',
      ],
      states: [
        { name: 'Two chips', line: 'Two narrowings, each with its remove.' },
        { name: 'One chip', line: 'A single narrowing with its remove.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/atoms/RemovableChips.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'PullMark',
      takes: [
        {
          prop: 'offset',
          is: 'content',
          line: 'How far a finger has pulled the page, in px; the mark is as tall as the pull.',
        },
        {
          prop: 'checking',
          is: 'meaning',
          line: 'Whether the copy is being checked after a pull.',
        },
        { prop: 'label', is: 'content', line: 'The mark’s name for a reader of the screen.' },
      ],
      decides: [],
      fixes: [
        'It draws nothing at rest.',
        'While a finger pulls it fades in with the pull; while the copy checks it keeps a steady 40 px, so the list moves down for it and back after.',
      ],
      states: [
        { name: 'Pulling', line: 'As tall as the pull, fading in.' },
        { name: 'Checking', line: 'A steady spinner while the copy is checked.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/atoms/PullMark.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'BottomSheet',
      takes: [
        { prop: 'opened', is: 'meaning', line: 'Whether the sheet is open.' },
        {
          prop: 'onClose',
          is: 'content',
          line: 'What it does when the sheet is closed unchanged (the scrim, the close, Escape, a pull down on the handle past 48 px).',
        },
        { prop: 'title', is: 'content', line: 'The sheet’s name, in its title row.' },
        {
          prop: 'closeLabel',
          is: 'content',
          line: 'The close’s name for a reader of the screen, where it is not the app’s own word.',
        },
        {
          prop: 'hold',
          is: 'meaning',
          line: 'Whether the sheet is shut only by its own act: no close, no scrim, no Escape and a handle that pulls nothing.',
        },
        {
          prop: 'children',
          is: 'content',
          line: 'What the sheet holds, a drawer body of its own.',
        },
        {
          prop: 'contentStyle',
          is: 'meaning',
          line: 'Where the sheet stands and how tall, past its own.',
        },
      ],
      decides: [],
      fixes: [
        'Its look: a panel as tall as what it holds and never over nine tenths of the screen, its top corners round, pinned to the screen’s foot and drawn where it stands, never in a portal; a grab, a pill of 40 × 5 centred above the title row, the same in every bottom sheet.',
        'A pull down of the strip past 48 px closes the sheet once; a short pull, a pull up and a pull let go do nothing.',
      ],
      states: [
        { name: 'Open', line: 'The handle, the title with its close, and what the sheet holds.' },
        {
          name: 'Held',
          line: 'No close, and a handle that pulls nothing: only the sheet’s own act shuts it.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/atoms/BottomSheet.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'Placeholder',
      takes: [
        { prop: 'children', is: 'content', line: 'The words that say nothing is there yet.' },
        {
          prop: 'inline',
          is: 'meaning',
          line: 'Whether it stands inside a line of a row, in the row’s own size, rather than as a line of its own.',
        },
      ],
      decides: [],
      fixes: [
        'Italic and muted, always: it never looks like a value.',
        'As a line of its own it is small text; inline it takes the size of the line it stands in.',
      ],
      states: [
        { name: 'A line', line: 'A section’s own line where none of its fields has a value.' },
        { name: 'In a row', line: 'Inside a list row, where the line has nothing to say.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/atoms/Placeholder.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'SearchBox',
      takes: [
        { prop: 'label', is: 'content', line: 'The box’s name for a reader of the screen.' },
        { prop: 'hint', is: 'content', line: 'What it searches by, shown while it is empty.' },
        { prop: 'typed', is: 'content', line: 'The words in the box, as the screen holds them.' },
        { prop: 'onType', is: 'content', line: 'What it does at every change of the box’s words.' },
        {
          prop: 'onSearch',
          is: 'content',
          line: 'What it does when the words to search for change: once a syllable is whole.',
        },
        {
          prop: 'clear',
          is: 'content',
          line: 'The words of a small x at the end that empties the box while it holds words; none draws none.',
        },
      ],
      decides: [{ what: 'The magnifier’s size.', from: [{ table: 'ICON_SIZES', key: 'field' }] }],
      fixes: [
        'A magnifier at its start, and the hint while it is empty.',
        'It keeps a Vietnamese syllable whole: a search is said only once the letter is composed.',
        'On a phone its words and hint are at 16 on the sunken grey with no edge at rest, drawn 40 high in a press of 44, its hint, magnifier and x (light, small) the muted grey; focused, the brand’s ring runs round the grey.',
      ],
      states: [
        { name: 'Empty', line: 'The hint and the magnifier.' },
        { name: 'Typed', line: 'The words typed.' },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/atoms/SearchBox.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'GroupedList',
      takes: [
        {
          prop: 'groups',
          is: 'content',
          line: 'The groups: each its header’s words ("Kho · 2"; none draws no header) and its rows, each a ListRow’s own takes, and its `menu` (the acts of the action icon’s sheet; none given, the swipe’s acts; an empty list, no icon).',
        },
      ],
      decides: [
        { what: 'Each group’s header style.', from: [{ table: 'TYPE', key: 'groupLabel' }] },
      ],
      fixes: [
        'Its rows run to the screen’s edges: the page’s 16 px is given back, so a row’s press and swipe span the width.',
        'Each group is a section named by its header; a header has 20 px above and 6 below.',
        'One row is swiped open at a time; a press anywhere else closes it.',
        'A row with acts has the action icon at its end; the one sheet of the list opens with that row’s acts, titled by its name.',
        'One hairline stands under each group’s last row.',
      ],
      states: [
        {
          name: 'Groups',
          line: 'One list with no group heads, each row’s line its department, then its position.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/molecules/GroupedList.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'RecordFacts',
      takes: [
        {
          prop: 'groups',
          is: 'content',
          line: 'The cells of each subject, each a label and value or what is drawn as it is, and under them a foot.',
        },
      ],
      decides: [{ what: 'The card’s padding.', from: [{ table: 'TOKENS', key: 'cardPadding' }] }],
      fixes: ['Two columns, four from 1200; a cell left out leaves no hole.'],
      states: [
        { name: 'A customer’s facts', line: 'One subject: a pencil, a badge and a full row.' },
        {
          name: 'Two subjects',
          line: 'A dashed line between them, a press at the foot of the second.',
        },
      ],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/components/organisms/RecordFacts.test.tsx' },
      followed: 'yes',
      used: true,
    },
    {
      part: 'TurnUpright',
      takes: [],
      decides: [{ what: 'The phone’s size.', from: [{ table: 'ICON_SIZES', key: 'mark' }] }],
      fixes: ['It covers the whole screen, above every window and under the camera.'],
      states: [{ name: 'Held sideways', line: 'The turning phone and its one line.' }],
      serves: 'A screen picks parts, never a style',
      heldBy: { check: 'ui/src/design-system/Gallery.samples.test.tsx' },
      followed: 'yes',
      used: true,
    },
  ],
  buttons: {
    filled: 'main',
    'filled red': 'danger',
    default: 'other',
    'default red': 'other',
    subtle: 'quiet',
    'subtle red': 'quiet',
    'outline red': 'other',
  },
};
