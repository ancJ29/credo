import {
  BREAK_QUERIES,
  BREAKS,
  colourValues,
  type FlowColour,
  type FlowIcon,
  type StatusColour,
} from '@credo/shared';
import {
  IconCheck,
  IconCircleCheck,
  IconCircleX,
  IconClock,
  IconFilePlus,
  IconPencil,
  IconTruck,
  IconClipboardList,
  IconFileOff,
  IconPackage,
  IconPackageExport,
  IconTruckDelivery,
} from '@tabler/icons-react';
import { createElement, type ReactNode } from 'react';
import { SCALE_VAR } from '../textScale';

/** The brand's gradient button and the sign-in doors' sweep (`--credo-header-gradient`): shade 7 to shade 9, at 135 degrees. The signed-in header is flat (`--credo-header-ground`). */
const BRAND_SHADES = { from: 7, to: 9, deg: 135 } as const;

/** The theme's corner steps and gaps, written once here: `appTheme.ts`'s `themeOf` hands them to
 * Mantine, and the badge's corners and the card's padding below name a step of them. (They live in
 * this file and not the theme's because the theme reads the tokens, so the other way round would loop.) */
export const RADII = { xs: '2px', sm: '4px', md: '10px', lg: '12px', xl: '16px' } as const;
export const SPACING = { xs: '8px', sm: '12px', md: '16px', lg: '24px', xl: '32px' } as const;

/**
 * The widths a screen gives a block or a field, by what it holds: a screen names the use, never
 * the number. The screens write the numbers today (the guideline's values page).
 */
export const WIDTHS = {
  card: 440,
  column: 560,
  field: 420,
  amount: 320,
  date: 240,
  /** The box of a quantity (the order's lines). */
  quantity: 140,
  /** The same between its two presses on a phone; it narrows where the line would not fit. */
  quantityPhone: 96,
  /** A box for a few digits (the staff code's number of digits). */
  digits: 120,
  /** The colour box of the logo maker: a hex code and its swatch. */
  colour: 180,
  table: 640,
  /** The least width of a table in a card beside another (the first setup's departments): the card's inside is 546 px at 1200 with the side menu open. */
  cardTable: 480,
  sheet: 480,
  /** The least width of a reason beside its act: below it the reason takes a line of its own. */
  reason: 200,
  /** A button's popover: the filter bar's "More" and the columns' choice. The column menu's dropdown is as wide. */
  popover: 280,
  /** A popover of choices named by records, whose names are long. */
  popoverChoices: 360,
  /** The filter bar's popover where it holds ranges: two columns, as wide as the page allows less its margins. */
  popoverTwo: 720,
  /** The browser-tab sample of the icon preview: the tab's chip. */
  iconTab: 220,
  /** The home-screen sample of the icon preview: the tile under which the name is cut at one line. */
  iconHome: 80,
} as const;

/** The variables of a bottom sheet's drawer: Mantine reads `size="auto"` as no size and falls back to the screen's full height, so the height it reads is given as `auto`, as tall as what the sheet holds. */
export const SHEET_VARS = () => ({ root: { '--drawer-height': 'auto' } });

/** A phone's full-screen window that may ask a sheet. Mantine's own transition of a window (`fade-down`) leaves a
 * `transform` on it once open, and a sheet drawn inside is then measured against the window, scrolling with it: `fade`
 * moves nothing and leaves none. */
export const UNMOVED_WINDOW = { transition: 'fade', duration: 200 } as const;

/** That window's sticky title stands over what scrolls under it, and under the sheet's dimming (Mantine draws both in
 * one layer: the title at 1000, the sheet at 200). */
export const WINDOW_TITLE_LAYER = 100;

/** A window too low for the day wheels' five rows: they show three. */
export const SHORT_QUERY = '(max-height: 699.98px)';

/** A person who asked their device for less movement: the day wheels jump, never glide. */
export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

/** The phone's width as a media query: below the `sm` break the frame and the stylesheets use. Its one home, read by `usePhone` and by the dialog. */
export const PHONE_QUERY = BREAK_QUERIES.phone;

/** The band written under a delivery's photo (the stamp): near-black ground, white text, drawn into the picture's pixels, so no stylesheet reads it. */
export const STAMP_BAND = { ground: '#111111', ink: '#ffffff' } as const;

/** A phone by its device, not its width turned: a touch screen whose shorter side is below `sm` (a phone held sideways, or shown as a desktop site, is still one; a tablet is not). The delivery photo is taken with the app's own camera where it matches. */
export const CAMERA_QUERY = `(pointer: coarse) and (max-width: ${BREAKS.tablet - 1}px), (pointer: coarse) and (max-height: ${BREAKS.tablet - 1}px)`;

/** A phone held sideways: a touch screen wider than any phone held upright, and lower and narrower than a tablet lying flat. The widths keep out an upright phone whose keyboard has left a low window. */
export const SIDEWAYS_QUERY =
  '(pointer: coarse) and (orientation: landscape) and (min-width: 560px) and (max-width: 960px) and (max-height: 500px)';

/** A phone's width, or a phone held sideways: for what must not draw another tree as the phone is turned, since words being said would be lost under the screen that asks to turn it back (`TurnUpright`). */
export const PHONE_EITHER_WAY_QUERY = `${PHONE_QUERY}, ${SIDEWAYS_QUERY}`;

/** Where the pointer can hover: a PC, not a phone or a tablet held by touch. A tooltip shows only where it does. */
export const HOVER_QUERY = '(hover: hover)';

/** The page sizes a list offers; the first is the default and the smallest, under which a list draws no pager and by which a phone's "more" adds rows. */
export const PAGE_SIZES = [20, 50, 100] as const;
export type PageSize = (typeof PAGE_SIZES)[number];
export const PAGE_SIZE: PageSize = PAGE_SIZES[0];

/** The width from which a list is a table: the `lg` break (75em), as `PHONE_QUERY` is below `sm`. Between the two a list is one row a record. */
export const WIDE_QUERY = BREAK_QUERIES.wide;

/** Where a press is 44 px: a phone and a tablet, everything below the `lg` break (rule 26). */
export const PRESS_QUERY = BREAK_QUERIES['not-wide'];

/** The size of a press below the `lg` break (rule 26), as the length a style or a prop reads: the theme writes `--credo-press` as 44 px, grown by the text size as the other scaled lengths are (`--credo-scale`). A stylesheet reads `var(--credo-press)`; its one number is `PRESS_PX`. */
export const PRESS = 'var(--credo-press)';
export const PRESS_PX = 44;

/** How long a fold takes to open round what a refusal points at, before it is where it will stay. */
export const OPENED_MS = 250;

/** The style of words that stay on one line (a code, an amount, a state, a name in a squeezed column): the cell holds the whole word and the free column beside it takes what is left. */
export const ONE_LINE = { whiteSpace: 'nowrap' } as const;

/** A tablet's width: from `sm` (48em) to below the `lg` break. There the side menu starts closed and every press is 44 px, as on a phone. */
export const TABLET_QUERY = BREAK_QUERIES.tablet;

/** The icon sizes in px, by where the icon sits: a screen names the place, never the number. The
 * screens write the numbers today (the guideline's values page). */
export const ICON_SIZES = { inline: 14, field: 16, button: 18, bar: 22, mark: 36 } as const;

/** The same places on a phone (below `sm`), one step larger so an icon reads at arm's length; `tab` is the bottom bar's icon. A text size above the default (`--credo-scale`) grows each of them by its share, `useIconSizes()` rounding the product; the `mark` stays: it is a logo, not an act. */
export const PHONE_ICON_SIZES = {
  inline: 16,
  field: 20,
  button: 24,
  bar: 24,
  mark: 36,
  tab: 26,
} as const;

/** Where the frame's brand text starts looking for a shade that reads on white: shade 7 (`onWhite`). */
export const BRAND_TEXT_FROM = 7;

/** The gradients' angles: the header's and the buttons' (the brand's), the side menu's. */
export const ANGLES = { header: BRAND_SHADES.deg, menu: 180 } as const;

/**
 * The weights by role: a part picks a role, never a number; a screen picks no weight. `label` is a field's name, `emphasis`
 * a name or an amount to stand out, `title` a heading. The frame's stylesheets read them as
 * `--credo-weight-<role>`.
 */
export const WEIGHTS = { label: 500, emphasis: 600, title: 600 } as const;

/** The sizes in px that a screen's own prop and a frame stylesheet both draw: the language chip's, and a person's avatar in a table's row, a phone's list row and on their page. */
export const SIZES = {
  chip: 12,
  avatarRow: 28,
  avatarList: 38,
  avatarPage: 96,
  /** A person's round picture on their own page on a phone. */
  avatarPagePhone: 72,
  /** The letter in that circle, in px. */
  avatarLetterPhone: 28,
  /** The person icon of a person not named yet, about half the circle it stands in, by place. */
  avatarIconRow: 16,
  avatarIconList: 20,
  avatarIconPage: 48,
  avatarIconPagePhone: 36,
  /** A confirm dialog's tile at the start of its title row. */
  dialogTile: 40,
  /** A wide dialog's width from 768, never over the screen. */
  dialogWide: 840,
  /** The least a list's search box is drawn wide (15rem), so its hint reads and a row of many filters never squeezes it. */
  searchLeast: 240,
  /** A field's and a full-width button's height on a phone (below 768), grown by the text size. */
  field: 48,
  /** A colour sample by what it is: the palette's button, the colour picker's trigger, its choices, the step's number (grown by the text size), a picture's mark. */
  swatchPalette: 22,
  swatchTrigger: 26,
  swatchChoice: 30,
  swatchStep: 28,
  swatchTile: 48,
  /** The thumbnail of a picture a settings file holds. */
  fileMark: 40,
  /** A day's box in the notes card's head, from 1280. */
  notesDay: 260,
  /** The notes card's tablet row: its total and its state columns. */
  notesTotal: 130,
  notesState: 150,
  /** The settings' preview column beside a group's form, from 45 rem, and the wider one from 60 rem. */
  previewColumn: 280,
  previewColumnWide: 300,
  /** The least an order line's product name is drawn wide before it wraps. */
  orderNameLeast: 160,
  /** The least width the status badge keeps beside a name on a phone's order row. */
  orderBadge: 126,
  /** The flow editor's first card's basis and the other cards' basis, grown by the text size. */
  flowMain: 620,
  flowSide: 360,
  /** The money card of a day's close, held in view from 768. */
  moneyCard: 400,
  /** The driver's one delivery: its column and its head, at most. */
  driverPage: 640,
} as const;

/**
 * The text styles the screens draw, read by name as props: `<Text {...TYPE.caption}>`. A use that
 * fits none takes a weight from `WEIGHTS` (`fw={WEIGHTS.label}`).
 */
export const TYPE = {
  /** A page's title: a level-2 heading, which the theme draws at 22 px, at `WEIGHTS.title`. */
  pageTitle: { order: 2 },
  /** A phone list's title: a level-2 heading at 26 px (1.625rem, so the text size scales it), at `WEIGHTS.title`. */
  listTitle: { order: 2, size: '1.625rem' },
  /** The title of a phone's empty or no-match state: a level-2 heading at Mantine's `lg` (18 px). */
  stateTitle: { order: 2, size: 'lg' },
  /** The filter button's words on a phone: 15 px (0.9375rem, so the text size scales it), at `WEIGHTS.emphasis`. */
  filterButton: { size: '0.9375rem', fw: WEIGHTS.emphasis },
  /** A group's header in a phone's list: 12 px, bold, capitals, 0.06em (0.72 px) apart, muted. */
  groupLabel: {
    size: 'xs',
    fw: WEIGHTS.emphasis,
    lts: 0.72,
    tt: 'uppercase',
    c: 'var(--credo-text-muted)',
  },
  /** A phone row's title (a folded section of a record page): 16 px, semibold, dark, in sentence case. */
  rowTitle: { size: 'md', fw: WEIGHTS.emphasis },
  /** A section's title: small capitals, bold and wide. */
  sectionLabel: { size: 'xs', fw: WEIGHTS.title, lts: 0.5, tt: 'uppercase' },
  /** A field's label: small capitals, bolder than body, spaced, in grey. */
  fieldLabel: { size: 'xs', fw: WEIGHTS.emphasis, lts: 0.3, tt: 'uppercase', c: 'dimmed' },
  /** A field's label on a phone: 14 px, sentence case, grey (the value under it is `fieldValuePhone`). */
  fieldLabelPhone: { size: 'sm', c: 'dimmed' },
  /** A field's value on a phone: 16 px, dark, the loudest word of an opened section. */
  fieldValuePhone: { size: 'md', c: 'var(--credo-text)' },
  /** Body text: Mantine's `md` at 400, which a `Text` with no prop already draws. */
  body: {},
  /** Body text, bolder: a name or an amount. */
  bodyStrong: { fw: WEIGHTS.emphasis },
  /** A note under or beside content: small, dimmed. */
  caption: { size: 'sm', c: 'dimmed' },
  /** A credential's value (a sign-in name, a made password, a link) in its card: 20 px, semibold; drawn in `TOKENS.codeFace`. */
  credential: { size: 'xl', fw: WEIGHTS.emphasis },
  /** A confirm's sentence: 14 px, in the secondary text's grey (the note's: `caption`'s `dimmed` is that grey, `--mantine-color-dimmed` being set to `--credo-text-muted`). */
  confirmLine: { size: 'sm', c: 'dimmed' },
} as const;

/**
 * The four meanings a screen's colour carries, each written once as the theme colour that draws it: danger, success and
 * warning are the ramps of the palette's three (`brandPalette.ts`, made from the company's colour), info is the greys.
 * This is the one place a theme colour name is written for a meaning: a screen names the meaning
 * (`danger`), never `red`. A check holds it: `literals.test.ts` refuses a palette's name in a screen.
 */
export const TONES = {
  danger: 'danger',
  success: 'success',
  warning: 'warning',
  info: 'gray',
} as const;

/** The one red of words on a white page, made from the company's colour (`credoVariables`); on a pink ground the words keep the danger's dark one. */
export const DANGER_INK = 'var(--mantine-color-danger-text)';

/** The text on the client's colour, one value for each surface that wears it, by role. */
export const ON_BRAND = ['on-filled', 'on-header', 'on-menu'] as const;

/** A title's letter spacing, once: `TOKENS.titleSpacing` and the phone's full-screen dialog title read it. */
const TITLE_SPACING = '-0.01em';

/**
 * The legacy app's values that the new app's theme lacks, and the gallery reads. The greys, green,
 * red, font and shadows are `appTheme.ts`'s `themeOf` already and are not copied here; the corner
 * steps and gaps are the two tables at the top of this file.
 */
export const TOKENS = {
  /** The main colour's depth: shade 7, the company's own colour (the human, 2026-12-10: "1 yes"); a filled part presses to 8. */
  primaryShade: 7,
  /** A title's letter spacing: a touch tighter. */
  titleSpacing: TITLE_SPACING,
  /** The room, in px, after an inline italic (a placeholder in a line): its slanted last letter does not touch what follows. */
  italicLean: 3,
  /** A bottom sheet's top corners: 20 px (the frame's stylesheet reads it as `--credo-sheet-corner`). */
  sheetCorner: '20px',
  /** A record's quick view's share of the screen's width: it is as wide as `WIDTHS.sheet` or this, the larger (30 % of the screen, so 576 px at 1920). */
  sheetShare: '30vw',
  /** A badge's corners: the theme's `sm` (4 px), not Mantine's pill. */
  badgeRadius: RADII.sm,
  /** A table row under the pointer: the brand's palest shade. */
  rowHover: 'var(--credo-brand-tint)',
  /** A dialog's title: large, at `WEIGHTS.emphasis`, its line a whole 28 px (the theme's 1.55 of 18 px is a fraction, which put a two-line header's lines and lower edge on a different pixel row from one draw to the next). */
  dialogTitle: {
    fontSize: 'var(--mantine-font-size-lg)',
    fontWeight: WEIGHTS.emphasis,
    lineHeight: '1.75rem',
  },
  /** A full-screen form's title on a phone: the page title's size and weight (the theme's level-2 heading), so a form's title reads as a page's. */
  dialogTitleScreen: {
    fontSize: 'var(--mantine-h2-font-size)',
    fontWeight: 'var(--mantine-h2-font-weight)',
    lineHeight: 'var(--mantine-h2-line-height)',
    letterSpacing: TITLE_SPACING,
  },
  /** The line of the subject under a dialog's title: a whole 20 px, for the same reason as the title's. */
  dialogSubjectLine: '1.25rem',
  /** The gap between a dialog's title and the subject under it: the theme's `xs` step (8 px). */
  dialogSubjectGap: 'xs',
  /** A dialog's header: the legacy's padding, 12 above and below, 16 at the sides. */
  dialogHeader: { padding: 'var(--mantine-spacing-sm) var(--mantine-spacing-md)' },
  /** A section card's padding: the theme's `lg` (24 px). */
  cardPadding: SPACING.lg,
  /** The company logo's tile, in px: 44 square, corners of 10 (the legacy's card head). Like the
   * door's padding and body below, a component's own setting, not a theme step. */
  logoTile: { size: 44, radius: 10 },
  /** A language's flag, in px, and the colours its two pictures are drawn in: Vietnam's red and yellow, the United Kingdom's blue, white and red, and the hairline that edges them. A flag's colours are its country's, not the brand's. */
  flag: {
    width: 22,
    height: 15,
    corner: 2,
    edge: 'rgba(0, 0, 0, 0.18)',
    vietnam: { field: '#da251d', star: '#ffff00' },
    britain: { field: '#012169', white: '#ffffff', red: '#c8102e' },
  },
  /** The header's logo, in px: the 36-px square the logo fills; the one logo alone sits on a
   * white tile of the same square, its picture inset 3 px, corners of 6. */
  headerLogo: { size: 36, inset: 3, radius: 6, tile: 'var(--mantine-color-white)' },
  /** The brand's gradient button: from shade 7 to shade 9, at 135 degrees, as Mantine's gradient variant reads it. */
  buttonGradient: {
    from: `brand.${BRAND_SHADES.from}`,
    to: `brand.${BRAND_SHADES.to}`,
    deg: BRAND_SHADES.deg,
  },
  /** A labelled divider's word: small and dimmed. */
  dividerLabel: { fontSize: 'var(--mantine-font-size-sm)', color: 'var(--mantine-color-dimmed)' },
  /** A band's padding above and below, then at the sides, in px: the legacy's 28 over 40. */
  doorPadding: '28px 40px',
  /** A door's whole screen: the brand's header gradient (`--credo-header-gradient`) sweeping it. */
  doorSweep: 'var(--credo-header-gradient)',
  /** A door's main button: the same gradient on its ground, the header's words on it (`--credo-on-header`). */
  doorButtonGround: 'var(--credo-header-gradient)',
  /** A door card's bar: 4 px high, in the brand's gradient at 90°. */
  doorBar: 4,
  doorBarGradient:
    'linear-gradient(90deg, var(--mantine-color-brand-7) 0%, var(--mantine-color-brand-9) 100%)',
  /** A door card's body padding: 28 under the band, 40 at the sides and below. */
  doorBody: '28px 40px 40px',
  /** The gap under a door's subtitle, in px. */
  doorSubtitleGap: 32,
  /** A section title's grey icon tile, in px. */
  iconTile: 24,
  /** A read-only field's value, where it is something to copy: the code face. */
  codeFace: { fontFamily: 'ui-monospace, monospace' },
} as const;

/**
 * The colours the screens and the frame's stylesheets draw, each named by what it is for and written
 * once as a `--credo-<role>` variable by the theme's resolver (`cssVariables.ts`). A stylesheet or a
 * component reads the role, never a shade. The text on the client's colour, its washes and the
 * header's flat ground, the sign-in doors' sweep and the menu's gradient follow the colour, so `credoVariables` writes them (`onBrand.ts`).
 */
export const ROLES = {
  surface: 'var(--credo-surface)',
  'surface-sunken': 'var(--credo-surface-sunken)',
  text: 'var(--credo-text)',
  'text-muted': 'var(--credo-text-muted)',
  border: 'var(--credo-border)',
  'border-strong': 'var(--credo-border-strong)',
  'hover-ink': 'var(--credo-hover-ink)',
  'brand-text': 'var(--credo-brand-text)',
  'brand-tint': 'var(--credo-brand-tint)',
  'brand-tint-strong': 'var(--credo-brand-tint-strong)',
  'brand-line': 'var(--credo-brand-line)',
  'on-brand-tint': 'var(--credo-on-brand-tint)',
  tip: 'var(--credo-tip)',
  'on-tip': 'var(--credo-on-tip)',
  'warning-text': 'var(--credo-warning-text)',
  'warning-dot': 'var(--credo-warning-dot)',
} as const;

/** The washes on the header's ground, as percent of the text on it, by role. */
export const HEADER_WASHES = {
  'header-hover': 12,
  'header-chip': 12,
  'header-badge': 18,
  'language-edge': 55,
  'language-picked': 22,
} as const;

/** The name of a department's colour variable (without its `--credo-`), by its slot, 1 to 9: the one place the name is built, read by the writer in `cssVariables.ts` and by `deptColour`. */
export const deptName = (slot: number) => `dept-${slot}`;

/** A department's colour as a CSS value (`var(--credo-dept-<slot>)`), by its slot, 1 to 9: what every part that draws a department in its colour reads. */
export const deptColour = (slot: number) => `var(--credo-${deptName(slot)})`;

/** A step's colour's five fixed values (`tint`, `border`, `text`, `solid`, `hover`) by its name in the company's flow (`FLOW_COLOURS`), the design's table in `@credo/shared` (`STATUS_COLOURS`): never made from the company's colour or the theme's; none where the name is not one of the thirteen (a stored name an older or newer release made, or an inherited one such as `constructor`), and the part keeps its own look. The one place a name becomes a colour. */
export const flowTone = (colour: FlowColour): StatusColour | undefined => colourValues(colour);

const FLOW_ICON_PARTS = {
  'clipboard-list': IconClipboardList,
  check: IconCheck,
  package: IconPackage,
  'truck-delivery': IconTruckDelivery,
  'package-export': IconPackageExport,
  'file-off': IconFileOff,
  pencil: IconPencil,
  'file-plus': IconFilePlus,
  'circle-check': IconCircleCheck,
  truck: IconTruck,
  clock: IconClock,
  'circle-x': IconCircleX,
} as const satisfies Record<FlowIcon, unknown>;

/** A step's icon, by its name in the company's flow (`FLOW_ICONS`), as the app draws it before a word (Tabler's, stroke 2, hidden from a screen reader) at `size` px (12 by default; a badge 15, 14 or 13, a status button 18); none where the name is not one of the list (a stored name an older or newer release made, or an inherited one such as `constructor`). The one place a name becomes an icon. */
export const flowIconNode = (icon: FlowIcon, size = 12): ReactNode =>
  Object.hasOwn(FLOW_ICON_PARTS, icon)
    ? createElement(FLOW_ICON_PARTS[icon], { size, stroke: 2, 'aria-hidden': true })
    : undefined;

/** The design's fixed greys, each written once and named for what it draws: the dark words, the hairline and pressed ground, the quiet words, the pale ground and the chip's ground. */
const GREYS = {
  ink: '#1b2330',
  line: '#e3e7ec',
  quiet: '#5b6472',
  ground: '#f4f6f9',
  chip: '#eef1f5',
} as const;

/** A status button's grounds that carry no status colour: white (the filled one's words, the outline one's ground) and the plain look's ground, pressed ground and words ("Giao đơn này"). */
export const STATUS_BUTTON = {
  white: '#ffffff',
  plain: { bg: GREYS.chip, hover: GREYS.line, text: GREYS.ink },
} as const;

/**
 * The two marks of a delivery note (the design agent's memo, section 0): a solid pill, not a status.
 * `late` ("Quá hạn", the clock) is a true amber `ground` with dark words (8:1; the warning's own solid read as brown, D6) `urgent` ("Gấp", the bolt) the danger's red solid with white words (5.12:1) and `changed` ("Vừa đổi", the pencil) an information's calm blue solid with white words, both read from `STATUS_COLOURS`. `size` is the one size on every screen, the driver's too: 20 high
 * (words 11, icon 12), each grown by the text size; padding is before the icon and after the word.
 */
export const NOTE_MARKS = {
  late: { ground: '#f5a623', ink: GREYS.ink },
  urgent: { colour: 'danger', ink: '#ffffff' },
  unsent: { ground: '#f5a623', ink: GREYS.ink },
  changed: { colour: 'info', ink: '#ffffff' },
  size: { height: 20, radius: 10, before: 5, after: 7, text: 11, icon: 12, gap: 3 },
} as const;

/** A stop's number on a driver's round (`StopNumber`): a circle of `size`, dark ink on grey, grown by the text size. */
export const STOP_NUMBER = { size: 24, ground: GREYS.line, ink: GREYS.ink, text: 13 } as const;

/** The fixed bottom bar of a page with a main action (the memo, section 0): its ground, its top line and its padding. */
export const BOTTOM_BAR = {
  bg: '#ffffff',
  line: GREYS.line,
  /** The room above the presses, at their sides and below them. */
  padding: { top: 12, side: 16, bottom: 20 },
  /** The back press's square, and the gap to the main press. */
  back: 52,
  gap: 12,
} as const;

/** The "Tạo phiếu giao" window (the delivery notes' memo, section 3): the ground of the saved address's card, and the type of its fields' titles, a part's name and its unit. */
export const SEND_WINDOW = {
  fieldTitle: { size: 'sm', fw: WEIGHTS.emphasis },
  partName: { size: '0.9375rem', fw: WEIGHTS.emphasis, lh: 'md' },
  unit: { size: '0.9375rem' },
  address: { size: 'md' },
  /** The quantity box's width and the unit column's. */
  quantityW: 88,
  unitW: 76,
} as const;

/** The phone's orders list (the design agent's memo, section 7): the ink of the chosen chip and of the words under a row's name, and the ground of a day's head. Fixed values, like the status colours. */
export const ORDER_ROWS = {
  chosen: { bg: GREYS.ink, text: '#ffffff' },
  muted: GREYS.quiet,
  head: '#f6f7f9',
  /** An order a person marked urgent and not finished: its row's ground, Mantine's red.1 (#ffe3e3); the list's usual ink (13:1) and muted grey (4.94:1) read on it as on white. */
  urgent: { bg: 'var(--mantine-color-red-1)' },
} as const;

/** A step's colour as a CSS colour value for words and icons on a white ground: its `text` value; the danger's is the app's one red for words (`DANGER_INK`). */
export const flowInk = (colour: FlowColour): string | undefined =>
  colour === 'danger' ? DANGER_INK : flowTone(colour)?.text;

/** A length in px grown by the text size, as a phone's larger text grows it: `calc(<px>px * var(--credo-scale, 1))`. */
export const scaledPx = (px: number) => `calc(${px}px * var(${SCALE_VAR}, 1))`;

/** The washes on the menu's ground, as percent of the text on it, by role. */
export const MENU_WASHES = { 'menu-hover': 5, 'menu-current': 10 } as const;

/** The lengths in px that the page and part stylesheets draw, each by its number: a stylesheet reads `var(--credo-px-12)` (`1.5` is `1_5`), never the number, so a length is written once, here (C1). */
const PIXELS = [
  1, 1.5, 2, 3, 4, 6, 8, 10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 44, 48, 52, 56, 64, 66, 72,
] as const;
const PIXEL_VALUES: Record<string, string> = Object.fromEntries(
  PIXELS.map((length) => [`px-${String(length).replace('.', '_')}`, `${length}px`]),
);
/** The sizes a stylesheet reads by name, as `var(--credo-size-<name in dashes>)` (`notesDay` is `size-notes-day`). */
const SIZE_VARS = [
  'notesDay',
  'notesTotal',
  'notesState',
  'previewColumn',
  'previewColumnWide',
  'orderNameLeast',
  'orderBadge',
  'flowMain',
  'flowSide',
  'moneyCard',
  'driverPage',
] as const;
const SIZE_VALUES: Record<string, string> = Object.fromEntries(
  SIZE_VARS.map((name) => [
    `size-${name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`,
    `${SIZES[name]}px`,
  ]),
);
/** The one column's width in rem, as the sheets that hold a page to it read it (`--credo-size-column`). */
const COLUMN = `${WIDTHS.column / 16}rem`;

/** The frame's sizes, weights, lines and shadows that Mantine has no slot for, written as
 * `--credo-<name>` variables by the theme's resolver beside the colours. */
export const FRAME_VALUES = {
  ...PIXEL_VALUES,
  ...SIZE_VALUES,
  'size-column': COLUMN,
  /** The press: 44 px, grown by the text size (`PRESS` reads it). */
  press: `calc(${PRESS_PX}px * var(${SCALE_VAR}, 1))`,
  /** A field and a full-width button on a phone: 48 px, grown by the text size (`SIZES.field`). */
  field: `calc(${SIZES.field}px * var(${SCALE_VAR}, 1))`,
  /** A bottom sheet's top corners (`TOKENS.sheetCorner`). */
  'sheet-corner': TOKENS.sheetCorner,
  /** The text of the menu's labels and the bar's links: 0.875rem, 14 px at the default root (weight: `weight-emphasis`). */
  'menu-size': '0.875rem',
  /** The weights by role, for a stylesheet: `var(--credo-weight-label)`. */
  'weight-label': String(WEIGHTS.label),
  'weight-emphasis': String(WEIGHTS.emphasis),
  'weight-title': String(WEIGHTS.title),
  /** The frame's small sizes: the side tip, the language chip, the avatar, a bar link. */
  'tip-size': '0.8125rem',
  'chip-size': `${SIZES.chip / 16}rem`,
  'avatar-size': '0.6875rem',
  /** The order page's head and the colour picker: the fixed inks and grounds of the design (`ORDER_ROWS`, `STATUS_BUTTON`) and the two sizes no Mantine size is. */
  'order-muted': ORDER_ROWS.muted,
  'order-card': GREYS.ground,
  'order-initials-bg': STATUS_BUTTON.plain.hover,
  'order-initials-text': '#414851',
  'on-chip': STATUS_BUTTON.white,
  ring: ORDER_ROWS.chosen.bg,
  'head-size': '1.375rem',
  'initials-size': '0.9375rem',
  /** The delivery notes' own sizes and weights, as the memo's pages write them (the driver's phone, the day's close, the note's mark): `--credo-fs-<size>` and `--credo-fw-<weight>`, for a stylesheet's `font-size` and `font-weight`. A size is in rem, so a phone's text size grows it. */
  'fs-0_75rem': '0.75rem',
  'fs-0_8125rem': '0.8125rem',
  'fs-0_875rem': '0.875rem',
  'fs-0_9375rem': '0.9375rem',
  'fs-1_0625rem': '1.0625rem',
  'fs-1_125rem': '1.125rem',
  'fs-1_1875rem': '1.1875rem',
  'fs-1_25rem': '1.25rem',
  'fs-1_3125rem': '1.3125rem',
  'fs-1_375rem': '1.375rem',
  'fs-1_75rem': '1.75rem',
  'fs-1rem': '1rem',
  'fw-400': '400',
  'fw-600': '600',
  'fw-700': '700',
  'fw-800': '800',
  /** The paper slip's three text sizes: in points, so that the paper does not follow the screen's "Cỡ chữ". */
  'paper-text': '10.5pt',
  'paper-name': '13pt',
  'paper-title': '15pt',
  /** The day's close (the delivery notes memo, section 5): its inks, lines and grounds, and the back press of a full-screen dialog's bar. */
  'day-line': GREYS.line,
  'day-ink': GREYS.ink,
  'day-deep': '#0f1620',
  'day-muted': '#4a5361',
  'day-quiet': GREYS.quiet,
  'day-edge': '#8a93a0',
  'day-ground': GREYS.ground,
  'day-chip': GREYS.chip,
  'day-white': '#ffffff',
  'day-card-edge': '#c9d1da',
  /** The phone bar's line above, with no shadow. */
  'bar-line': '1px solid var(--mantine-color-default-border)',
} as const;
