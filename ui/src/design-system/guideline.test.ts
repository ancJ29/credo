import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ENTRIES } from './entries';
import { GUIDELINE, type Contract, type Rule } from './guideline';
import {
  ICON_SIZES,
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

/** The repository's root, from this file's folder. */
const ROOT = `${import.meta.dirname}/../../..`;

/** The open items' headings, which a rule's `followed` item must be one of. */
const ITEMS = [
  ...readFileSync(`${ROOT}/docs/open-items.md`, 'utf8').matchAll(/^## (\d+)\. /gm),
].map((heading) => Number(heading[1]));

/** What is wrong with a rule's two claims: a check whose file is not there, an item not listed. */
function problems(rules: Rule[], exists: (path: string) => boolean, items: number[]) {
  const found: string[] = [];
  for (const { says, heldBy, followed } of rules) {
    if (heldBy !== 'review' && !exists(heldBy.check))
      found.push(`${says} | no file ${heldBy.check}`);
    if (followed !== 'yes' && !items.includes(followed.item))
      found.push(`${says} | no open item ${followed.item}`);
  }
  return found;
}

/** Every screen's source, the design system's own and the tests left out. */
const SCREENS = import.meta.glob<string>(
  [
    '../**/*.tsx',
    '!../**/*.test.tsx',
    '!../design-system/**',
    '!../components/atoms/ActionButton.tsx',
  ],
  { query: '?raw', import: 'default', eager: true },
);

/** The looks a source draws its `Button`s in: the variants its tag names (filled where none), `red` added where its colour is red. */
function drawnButtons(source: string) {
  const looks: string[] = [];
  for (const start of source.matchAll(/<Button\b/g)) {
    let depth = 0;
    let quote = '';
    let end = start.index + 7;
    for (; end < source.length; end += 1) {
      const c = source[end];
      if (quote) quote = c === quote ? '' : quote;
      else if (c === '"' || c === "'" || c === '`') quote = c;
      else if (c === '{') depth += 1;
      else if (c === '}') depth -= 1;
      else if (c === '>' && depth === 0 && source[end - 1] !== '=') break;
    }
    const tag = source.slice(start.index, end);
    const variant = /variant=(?:"([^"]+)"|\{([^}]+)\})/.exec(tag);
    const colour = /color=(?:"([^"]+)"|\{([^}]+)\})/.exec(tag);
    const red = /\bred\b/.test(colour?.[1] ?? colour?.[2] ?? '') ? ' red' : '';
    const named = variant ? [...(variant[1] ?? variant[2]).matchAll(/'([^']+)'|^([a-z]+)$/g)] : [];
    const variants = named.map((m) => m[1] ?? m[2]);
    for (const each of variants.length > 0 ? variants : variant ? ['?'] : ['filled'])
      looks.push(`${each}${red}`);
  }
  return looks;
}

/** How many times a source names the main meaning outright; a meaning picked by a condition (`meaning={a ? 'main' : 'other'}`) is the condition's and not counted. */
function namedMains(source: string): number {
  return [...source.matchAll(/\bmeaning=(?:"main"|\{'main'\})/g)].length;
}

/** The page files that name the main meaning more than once, each with how many times and why: the acts sit in states a page never draws together, or in a form of their own. */
const MAIN_MORE_THAN_ONCE: Record<string, number> = {
  // The done state's rest, the preview's add, and the pick's read: three steps of one import, one drawn at a time.
  'parts/ExcelImport.tsx': 3,
  // The send's press and a company that confirms first's one press (the delivery day's move is main on a delivery's page, plain on an order's): cards of an order's page and of a delivery's, each drawn alone.
  // The row's main press (the move, or the filled act) is drawn twice: in the plain row, and in the order page's arranged row, which builds the same press for its phone and wide forms; one row is drawn at a time.
  'components/molecules/MoveRow.tsx': 4,
  // The phone's form: the next stage's press at each of its first stages, and the draft's save at the last: one drawn at a time.
  'parts/OrderForm.tsx': 2,
  // The empty list's add, and the page head's where the list holds something: two states of one page, never drawn together.
  'pages/client/OrdersPage.tsx': 2,
  // The invitation's "enter", and the refused page's way to the password: two states of one page, never drawn together.
  'pages/client/QrLanding.tsx': 2,
  // The scan's start and the paste's read: two views of one sign-in page, one drawn at a time.
  'pages/client/QrScanPage.tsx': 2,
  // The new operator's list button once it is added, and the form's own press: two views of one page, one drawn at a time.
  'pages/operator/AddOperatorPage.tsx': 2,
  // The move's go-on after a stop and after a failure, and its send: three steps of one move, one drawn at a time.
  'pages/operator/MoveClientPage.tsx': 3,
};

/** The looks drawn that no meaning of `ActionButton` takes. */
const unmapped = (looks: string[], map: Record<string, string>) =>
  [...new Set(looks)].filter((look) => !(look in map));

const rulesOf = () => GUIDELINE.charter.rules;
const contractsOf = () => GUIDELINE.contracts;

/** The theme's tables by the name a contract gives them. */
const TABLES: Record<string, object> = {
  TONES,
  TYPE,
  WEIGHTS,
  SIZES,
  SPACING,
  WIDTHS,
  ICON_SIZES,
  RADII,
  ROLES,
  TOKENS,
};

/** A prop that is a style a screen would choose: a colour, size, gap, weight, width, variant or corner. */
const STYLE =
  /^(c|color|colour|bg|size|fz|gap|fw|weight|w|h|mih|width|height|variant|radius|corner)$/i;

/** A style-named prop a part takes on purpose, by part, with why: the badge's `size` says where the chip sits (a row's, a line's), as three heights the part fixes, never a number a screen picks. */
const STYLE_KEPT: Record<string, string[]> = {
  StatusBadge: ['size'],
};

/** The takes of contracts that take a style, by part and prop, but those kept above. */
const styled = (contracts: Pick<Contract, 'part' | 'takes'>[]) =>
  contracts.flatMap(({ part, takes }) =>
    takes
      .filter(({ prop }) => STYLE.test(prop) && !(STYLE_KEPT[part] ?? []).includes(prop))
      .map(({ prop }) => `${part} takes ${prop}`),
  );

/** The decisions that read nothing, or a key its table does not have. */
const unkeyed = (contracts: Pick<Contract, 'part' | 'decides'>[]) =>
  contracts.flatMap(({ part, decides }) =>
    decides
      .filter(
        ({ from }) =>
          from.length === 0 || from.some(({ table, key }) => !(key in (TABLES[table] ?? {}))),
      )
      .map(({ what }) => `${part}: ${what}`),
  );

/** The contracts that serve no rule of the charter, by the words they open with. */
const serving = (contracts: Pick<Contract, 'part' | 'serves'>[], rules: Pick<Rule, 'says'>[]) =>
  contracts
    .filter(({ serves }) => !rules.some(({ says }) => says.startsWith(`${serves}`)))
    .map(({ part }) => part);

/** A text that says "not yet" and names no open item that is listed, by the text's start. */
function unnamed(texts: string[], items: number[]) {
  return texts
    .filter((text) => /not yet/i.test(text))
    .filter((text) => {
      const named = [...text.matchAll(/open items? (\d+)/gi)].map((m) => Number(m[1]));
      return named.length === 0 || named.some((item) => !items.includes(item));
    })
    .map((text) => text.slice(0, 40));
}

/** Every sentence of the guideline that can say "not yet". */
const wordsOf = () => {
  const { goal, credo, readers, lookHere, rules } = GUIDELINE.charter;
  const { notes, ...tables } = GUIDELINE.values;
  return [
    goal,
    credo,
    ...readers.flatMap((r) => [r.reader, r.does]),
    ...lookHere.flatMap((l) => [l.need, l.where]),
    ...rules.flatMap((r) => [r.says, r.why]),
    ...notes.map((note) => note.text),
    ...GUIDELINE.contracts.flatMap((contract) => [
      ...contract.takes.map((take) => take.line),
      ...contract.decides.map((decision) => decision.what),
      ...contract.fixes,
      ...contract.states.map((state) => state.line),
    ]),
    ...Object.values(tables).flatMap((table) => Object.values(table)),
  ];
};

describe('The guideline’s rules', () => {
  it('each says what holds it, a check whose file exists or review, and whether the app follows it or the open item that moves it', () => {
    // A set that found nothing would quiet the check below.
    expect(rulesOf().length).toBeGreaterThan(3);
    expect(ITEMS.length).toBeGreaterThan(100);
    expect(rulesOf().some((rule) => rule.heldBy !== 'review')).toBe(true);
    expect(rulesOf().some((rule) => rule.heldBy === 'review')).toBe(true);
    expect(problems(rulesOf(), (path) => existsSync(`${ROOT}/${path}`), ITEMS)).toEqual([]);
  });

  it('a check whose file is gone and an item that is not listed are each found by name', () => {
    const rule = (heldBy: Rule['heldBy'], followed: Rule['followed']): Rule => ({
      says: 'r',
      why: 'w',
      heldBy,
      followed,
    });
    const none = () => false;
    expect(problems([rule({ check: 'a/b.test.ts' }, 'yes')], none, [1])).toEqual([
      'r | no file a/b.test.ts',
    ]);
    expect(problems([rule('review', { item: 9 })], none, [1])).toEqual(['r | no open item 9']);
    expect(problems([rule('review', { item: 1 })], none, [1])).toEqual([]);
  });

  it('each “not yet” the guideline says names an open item that is listed', () => {
    // A set that found no note, or no "not yet", would quiet the check below.
    expect(wordsOf().filter((text) => /not yet/i.test(text)).length).toBeGreaterThan(3);
    expect(unnamed(wordsOf(), ITEMS)).toEqual([]);
    expect(unnamed(['Not yet: the screens write it.'], [1])).toEqual([
      'Not yet: the screens write it.',
    ]);
    expect(unnamed(['Not yet: open item 9 moves it.'], [1])).toEqual([
      'Not yet: open item 9 moves it.',
    ]);
    expect(unnamed(['Not yet: open item 1 moves it.'], [1])).toEqual([]);
  });
});

describe('The guideline’s rules about who decides', () => {
  it('the charter says a part’s look is the design-system coder’s and feedback reaches that coder in its giver’s words, and a kind of page is written at its first page', () => {
    const says = rulesOf().map((rule) => rule.says);
    const look = says.filter((text) => text.startsWith('A part’s look'));
    expect(look).toHaveLength(1);
    expect(look[0]).toMatch(/design-system coder/);
    expect(look[0]).toMatch(/never asked of a person/);
    expect(look[0]).toMatch(/product owners, sales/);
    expect(says.filter((text) => text.startsWith('A kind of page'))).toHaveLength(1);
    // The gap rule stands beside them.
    expect(
      says.some((text) => text.startsWith('A choice this guideline does not make is asked')),
    ).toBe(true);
  });
});

describe('The guideline’s contracts', () => {
  it('each names an existing entry, a part to come’s entry too, and a rule of the charter it serves', () => {
    // A set that found nothing would quiet the checks below.
    expect(contractsOf().length).toBeGreaterThan(1);
    const names = ENTRIES.map((entry) => entry.name);
    for (const { part } of contractsOf()) expect(names, part).toContain(part);
    expect(new Set(contractsOf().map((c) => c.part)).size).toBe(contractsOf().length);
    expect(serving(contractsOf(), rulesOf())).toEqual([]);
    expect(serving([{ part: 'X', serves: 'A rule nobody wrote' }], rulesOf())).toEqual(['X']);
    // A part to come has its contract, and its `followed` names the item that builds it.
    const coming = ENTRIES.filter((entry) => entry.toCome).map((entry) => entry.name);
    expect(coming).toEqual([]);
    for (const part of coming)
      expect(contractsOf().find((c) => c.part === part)?.followed, part).toEqual({ item: 651 });
    const held = contractsOf().map(({ part, heldBy, followed }) => ({
      says: part,
      why: '',
      heldBy,
      followed,
    }));
    expect(problems(held, (path) => existsSync(`${ROOT}/${path}`), ITEMS)).toEqual([]);
  });

  it('no contract takes a style, and each take is a content or a meaning', () => {
    expect(contractsOf().flatMap((c) => c.takes).length).toBeGreaterThan(3);
    expect(styled(contractsOf())).toEqual([]);
    expect(styled([{ part: 'X', takes: [{ prop: 'variant', is: 'meaning', line: 'l' }] }])).toEqual(
      ['X takes variant'],
    );
    for (const { part, takes } of contractsOf())
      for (const take of takes) {
        expect(['content', 'meaning'], part).toContain(take.is);
        expect(take.line.length, part).toBeGreaterThan(8);
      }
  });

  it('each decision reads keys that are in a theme table, and WEIGHTS and SIZES each have a use line', () => {
    expect(contractsOf().flatMap((c) => c.decides).length).toBeGreaterThan(5);
    expect(unkeyed(contractsOf())).toEqual([]);
    const decision = (from: Contract['decides'][number]['from']) => ({
      part: 'X',
      decides: [{ what: 'w', from }],
    });
    expect(unkeyed([decision([])])).toEqual(['X: w']);
    expect(unkeyed([decision([{ table: 'TONES', key: 'purple' as 'danger' }])])).toEqual(['X: w']);
    expect(unkeyed([decision([{ table: 'TONES', key: 'danger' }])])).toEqual([]);
    const { weights, sizes } = GUIDELINE.values;
    expect(Object.keys(weights)).toEqual(Object.keys(WEIGHTS));
    expect(Object.keys(sizes)).toEqual(Object.keys(SIZES));
    for (const line of [...Object.values(weights), ...Object.values(sizes)])
      expect(line.length).toBeGreaterThan(20);
  });
});

describe('The guideline’s buttons', () => {
  it('every look a screen draws a Button in maps to one of ActionButton’s four meanings', () => {
    const looks = Object.values(SCREENS).flatMap(drawnButtons);
    // A set that found nothing would quiet the check below: the plan counts 109 on its tree, the screens' moves leave 3, the doors.
    expect(Object.keys(SCREENS).length).toBeGreaterThan(50);
    expect(looks.length).toBeGreaterThan(2);
    expect(new Set(looks).size).toBeGreaterThan(0);
    const map: Record<string, string> = GUIDELINE.buttons;
    expect(unmapped(looks, map)).toEqual([]);
    expect(new Set(Object.values(map))).toEqual(new Set(['main', 'other', 'quiet', 'danger']));
    const meanings = contractsOf()
      .find((c) => c.part === 'ActionButton')!
      .states.map((state) => state.name);
    expect(meanings.slice(0, 4)).toEqual(['Main', 'Other', 'Quiet', 'Danger']);
  });

  it('a variant the table does not name is found, whether a word, a conditional or a red one', () => {
    const map: Record<string, string> = GUIDELINE.buttons;
    expect(drawnButtons('<Button>Save</Button>')).toEqual(['filled']);
    expect(drawnButtons('<Button variant="outline" color="red" loading={a}>x</Button>')).toEqual([
      'outline red',
    ]);
    expect(
      drawnButtons("<Button variant={rest > 0 ? 'default' : 'filled'} onClick={() => go(a > 1)}>"),
    ).toEqual(['default', 'filled']);
    expect(drawnButtons('<ActionIcon variant="light"><Button color="red">x</Button>')).toEqual([
      'filled red',
    ]);
    expect(unmapped(['light', 'subtle red', 'filled'], map)).toEqual(['light']);
    expect(unmapped(drawnButtons('<Button variant="transparent">x</Button>'), map)).toEqual([
      'transparent',
    ]);
    expect(unmapped(drawnButtons('<Button variant={pick}>x</Button>'), map)).toEqual(['pick']);
  });
});

describe('The screens’ main actions', () => {
  it('no page file names the main meaning twice outside a condition, but those listed, by their count', () => {
    expect(namedMains('<ActionButton meaning="main">A</ActionButton>')).toBe(1);
    expect(
      namedMains('<ActionButton meaning="main">A</ActionButton><ActionButton meaning="main">B'),
    ).toBe(2);
    expect(namedMains("<ActionButton meaning={rest > 0 ? 'other' : 'main'}>A")).toBe(0);
    expect(namedMains('<ActionButton meaning="other">A</ActionButton>')).toBe(0);
    const found: string[] = [];
    for (const [path, source] of Object.entries(SCREENS)) {
      const named = namedMains(source);
      const allowed = MAIN_MORE_THAN_ONCE[path.replace('../', '')] ?? Math.min(named, 1);
      if (named !== allowed) found.push(`${path} names it ${named} times, not ${allowed}`);
    }
    expect(found).toEqual([]);
    expect(Object.keys(MAIN_MORE_THAN_ONCE).filter((file) => `../${file}` in SCREENS)).toEqual(
      Object.keys(MAIN_MORE_THAN_ONCE),
    );
  });
});

/** The raw pieces a screen may draw that a part decides, by the words a failure names them: the tag each is drawn by, a table's own tag not its cells. */
const RAW_KINDS: Record<string, RegExp> = {
  'a bordered Paper': /<Paper\b[^>]*\bwithBorder\b/g,
  'a page title': /<Title \{\.\.\.TYPE\.pageTitle/g,
  'a least width': /minWidth=\{/g,
  'a Button': /<Button\b/g,
  'a Modal': /<Modal(?![\w.])/g,
  'a Drawer': /<Drawer(?![\w.])/g,
  'a Tabs': /<Tabs(?![\w.])/g,
  'a Menu': /<Menu(?![\w.])/g,
  'an Avatar': /<Avatar(?![\w.])/g,
  'an Accordion': /<Accordion(?![\w.])/g,
  'a Table': /<Table(?![\w.])/g,
  'a Badge': /<Badge\b/g,
  'an ActionIcon': /<ActionIcon\b/g,
  'a Pill': /<Pill(?![\w.])/g,
};

/** How many of each raw piece a file draws, a table of the kind's words and its count; kinds drawn none are left out. */
type RawCounts = Record<string, number>;

/**
 * Each file that still draws raw pieces of its own, and how many of each: a file absent draws none, and a count above or below its number is red, so the table only falls, written down. A page title and a least width stay at none everywhere.
 * Each file's line names the piece that empties it; a file no piece is cut for names open item 704.
 */
const RAW_DRAWN: Record<string, RawCounts> = {
  'pages/SignIn.tsx': { 'a Button': 3 }, // open item 651 (the doors)
  'pages/operator/JoinPage.tsx': { 'a Button': 1 }, // open item 651 (the doors)
  'pages/operator/OperatorSignIn.tsx': { 'a Button': 1 }, // open item 651 (the doors)
  'parts/SignUpForm.tsx': { 'a Button': 1 }, // open item 651 (the doors)
  'parts/SessionEnded.tsx': { 'a Modal': 1 }, // open item 704: no piece cut yet
  'parts/BrandingPreview.tsx': { 'a Drawer': 1 }, // open item 704: no piece cut yet
  'frame/Shell.tsx': { 'a Menu': 2, 'a Badge': 1, 'an ActionIcon': 1 }, // open item 704: no piece cut yet
  'parts/IdentityFields.tsx': { 'an Accordion': 1 }, // open item 704: no piece cut yet
  'parts/CopyAge.tsx': { 'an ActionIcon': 1 }, // open item 704: no piece cut yet
  'parts/FlowEditor.tsx': { 'an ActionIcon': 3 }, // the step's up and down arrows are ActionIcons with a tip (IconAction has no disabled), the step's pencil says whether it is open (aria-expanded) and the plus is a ring inside its press, which IconAction does not yet
  'pages/operator/ServicesPage.tsx': { 'a Badge': 2 }, // open item 704: no piece cut yet
  'pages/client/OrdersPage.tsx': { 'a Table': 1 }, // open item 704: no piece cut yet
  'parts/ExcelImport.tsx': { 'a Table': 2 }, // open item 704: no piece cut yet
  'pages/client/DeliveryNote.tsx': { 'an ActionIcon': 1 }, // the customer card's round call link (an anchor of 44, in the memo's own look): IconAction draws no link, open item 704: no piece cut yet
  'pages/client/MyDeliveriesPage.tsx': { 'a Tabs': 1 }, // the driver's list (memo 4a): the office's tabs, each with a count pill, which `PageTabs`'s plain names cannot draw, open item 704: no piece cut yet
  'pages/client/MyDeliveryPage.tsx': { 'a Button': 2 }, // the driver's bottom bar presses (memo 4b to 4g), as the day's close draws its own: a link and a button in one look, open item 704: no piece cut yet
  'parts/DayClose.tsx': { 'a Button': 4, 'a Modal': 1 }, // the day's close by the memo (section 5): the bar's press, the sheet's two presses and the confirm in a bottom sheet or a centred window, each in the memo's own look, open item 704: no piece cut yet
  'pages/client/OwnPasswordPage.tsx': { 'a bordered Paper': 1 }, // open item 704: no piece cut yet
  'parts/IconPreview.tsx': { 'a bordered Paper': 1 }, // open item 704: no piece cut yet
};

/** What a source draws itself that a part decides, and how many of each: a page title, a table's least width, a `Button`, a Modal, Drawer, Tabs, Menu, Avatar, Accordion, Table, Badge, ActionIcon, Pill or bordered Paper. */
function drawnRaw(source: string): RawCounts {
  const found: RawCounts = {};
  for (const [kind, pattern] of Object.entries(RAW_KINDS)) {
    const count = [...source.matchAll(pattern)].length;
    if (count > 0) found[kind] = count;
  }
  return found;
}

/** Where the files' drawn counts differ from the table, each by file, kind and both numbers. */
function rawOff(files: (readonly [string, string])[], table: Record<string, RawCounts>) {
  return files.flatMap(([path, source]) => {
    const drawn = drawnRaw(source);
    const allowed = table[path] ?? {};
    return [...new Set([...Object.keys(drawn), ...Object.keys(allowed)])]
      .filter((kind) => (drawn[kind] ?? 0) !== (allowed[kind] ?? 0))
      .map((kind) => `${path} draws ${kind} ${drawn[kind] ?? 0} times, not ${allowed[kind] ?? 0}`);
  });
}

describe('The screens’ page base', () => {
  it('each screen draws the raw pieces RAW_DRAWN counts for it and no more or fewer: a page title, a least width, a Button, a Modal, a Drawer, Tabs, a Menu, an Avatar, an Accordion, a bordered Paper, a Table, a Badge, an ActionIcon or a Pill', () => {
    expect(drawnRaw('<Title {...TYPE.pageTitle}>x</Title>')).toEqual({ 'a page title': 1 });
    expect(drawnRaw('<Table.ScrollContainer minWidth={640}>')).toEqual({ 'a least width': 1 });
    expect(drawnRaw('<Button>x</Button><Button>y</Button>')).toEqual({ 'a Button': 2 });
    expect(drawnRaw('<Modal opened onClose={f}>x</Modal>')).toEqual({ 'a Modal': 1 });
    expect(drawnRaw('<Drawer opened>x</Drawer>')).toEqual({ 'a Drawer': 1 });
    expect(drawnRaw('<Tabs value="a"><Tabs.Tab value="a" /></Tabs>')).toEqual({ 'a Tabs': 1 });
    expect(drawnRaw('<Menu><Menu.Item>x</Menu.Item></Menu>')).toEqual({ 'a Menu': 1 });
    expect(drawnRaw('<Avatar src="x" />')).toEqual({ 'an Avatar': 1 });
    expect(drawnRaw('<Paper withBorder p="md">')).toEqual({ 'a bordered Paper': 1 });
    expect(drawnRaw('<Paper\n  p="md"\n  withBorder\n>')).toEqual({ 'a bordered Paper': 1 });
    expect(drawnRaw('<Paper p="md"><Panel>x</Panel>')).toEqual({});
    expect(drawnRaw('<Accordion><Accordion.Item value="a" /></Accordion>')).toEqual({
      'an Accordion': 1,
    });
    // A table is its own tag, not its cells; a badge, an action icon and a pill each count.
    expect(drawnRaw('<Table><Table.Tr><Table.Td>x</Table.Td></Table.Tr></Table>')).toEqual({
      'a Table': 1,
    });
    expect(drawnRaw('<Badge>x</Badge><ActionIcon /><Pill>x</Pill><Pill.Group />')).toEqual({
      'a Badge': 1,
      'an ActionIcon': 1,
      'a Pill': 1,
    });
    expect(
      drawnRaw(
        '<PageHeader title="x" /><ActionButton meaning="main">x</ActionButton><PersonAvatar /><MenuRow /><ActionMenu /><PageTabs /><StatusBadge /><DataTable /><TableScroll /><PillList />',
      ),
    ).toEqual({});
    // A count that rose, one that fell and a kind not in the table are each red, by file, kind and both numbers.
    const table = { 'pages/a.tsx': { 'a Button': 2 } };
    expect(rawOff([['pages/a.tsx', '<Button /><Button />']], table)).toEqual([]);
    expect(rawOff([['pages/a.tsx', '<Button /><Button /><Button />']], table)).toEqual([
      'pages/a.tsx draws a Button 3 times, not 2',
    ]);
    expect(rawOff([['pages/a.tsx', '<Button />']], table)).toEqual([
      'pages/a.tsx draws a Button 1 times, not 2',
    ]);
    expect(rawOff([['pages/a.tsx', '<Button /><Button /><Table />']], table)).toEqual([
      'pages/a.tsx draws a Table 1 times, not 0',
    ]);
    expect(rawOff([['pages/b.tsx', '<Pill>x</Pill>']], table)).toEqual([
      'pages/b.tsx draws a Pill 1 times, not 0',
    ]);
    const screens = Object.entries(SCREENS)
      .map(([path, source]) => [path.replace('../', ''), source] as const)
      .filter(([path]) => !path.startsWith('components/') && !path.startsWith('mock/'));
    // A set that found nothing would quiet the check below.
    expect(screens.length).toBeGreaterThan(50);
    expect(screens.map(([path]) => path)).toEqual(expect.arrayContaining(Object.keys(RAW_DRAWN)));
    expect(rawOff(screens, RAW_DRAWN)).toEqual([]);
    // A page title and a least width stay at none everywhere.
    for (const counts of Object.values(RAW_DRAWN)) {
      expect(counts).not.toHaveProperty('a page title');
      expect(counts).not.toHaveProperty('a least width');
    }
  });
});

describe('The screens’ page states', () => {
  it('no screen draws Mantine’s Alert or Loader; the parts and the mock draw them', () => {
    const drawsOne = (source: string) => /<(Alert|Loader)\b/.test(source);
    expect(drawsOne('<Alert color="red">A</Alert>')).toBe(true);
    expect(drawsOne('<Loader size="sm" />')).toBe(true);
    expect(drawsOne('<AlertBox /><LoaderBar />')).toBe(false);
    const scanned = Object.keys(SCREENS).filter(
      (path) => !path.startsWith('../components/') && !path.startsWith('../mock/'),
    );
    expect(scanned.length).toBeGreaterThan(50);
    expect(scanned.filter((path) => drawsOne(SCREENS[path] ?? ''))).toEqual([]);
  });
});
