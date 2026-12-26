// The boxes that fill a page's commands. A table whose first heading reads "Your value" is the marker:
// each line gets a box, and the word in its second cell is replaced by what is typed in every code
// block and inline code of the page outside that table. A value that breaks its shape fills nothing: a
// word that is a real example (fjord) then reads YOUR-<LABEL>, which the scripts refuse, so an emptied
// or mistyped box never leaves a command aimed at the example.
//
// The copy button is taken over on such a page: Docusaurus copies a block's text from its own memory,
// not from the page, so a filled command would be copied unfilled, naming the example's environment.
//
// No spread of a node list or a map here: the site's Babel (loose mode) turns it into a list of one
// (gate-build.test.ts).

/** The marker: the text of the table's first heading. */
export const MARKER = 'Your value';
/** The key the typed values are kept under, for the life of the browser's tab. */
export const STORE_KEY = 'credo-fill';
/** A word starting so holds nothing real: its box starts empty, with its shape as a hint. */
const BLANK = 'YOUR-';

interface Shape {
  readonly pattern: RegExp;
  readonly hint: string;
  readonly wrong: string;
}

/** Each line's shape, by its label. The patterns are the scripts' own (`ops/stack.sh`, `ops/env.yml`). */
export const SHAPES: Readonly<Record<string, Shape>> = {
  Environment: {
    pattern: /^[a-z][a-z0-9-]{1,20}$/,
    hint: 'such as fjord',
    wrong: '2 to 21 small letters, digits or hyphens, starting with a letter',
  },
  Region: {
    pattern: /^[a-z]{2}(-[a-z]+)+-[0-9]$/,
    hint: 'such as ap-southeast-7',
    wrong: 'a Region’s code, such as ap-southeast-7',
  },
  Domain: {
    pattern: /^[a-z0-9][a-z0-9-]*(\.[a-z0-9][a-z0-9-]*)+$/,
    hint: 'such as name.example.com',
    wrong: 'a web name with a dot in it, in small letters, without https:// or a slash',
  },
  Certificate: {
    pattern: /^arn:aws:acm:us-east-1:[0-9]{12}:certificate\/[0-9a-f-]{36}$/,
    hint: 'arn:aws:acm:us-east-1:…:certificate/…',
    wrong: 'the whole long name that starts with arn:aws:acm:us-east-1:',
  },
  'Slack workspace': {
    pattern: /^T[0-9A-Z]{4,254}$/,
    hint: 'T…',
    wrong: 'the workspace’s ID: T, then capital letters and digits',
  },
  'Slack channel': {
    pattern: /^[CG][0-9A-Z]{4,254}$/,
    hint: 'C… or G…',
    wrong: 'the channel’s ID, not its name: C or G, then capital letters and digits',
  },
};

const STYLE = `
table[data-fill] td { vertical-align: top; }
table[data-fill] .fill-input { display: block; box-sizing: border-box; width: 100%; min-width: 14rem;
  min-height: 2.75rem; margin-top: 0.35rem; padding: 0.4rem 0.6rem; font-size: 1rem;
  font-family: var(--ifm-font-family-monospace); color: var(--ifm-font-color-base);
  background: var(--ifm-background-color); border: 1px solid var(--ifm-color-emphasis-600);
  border-radius: var(--ifm-global-radius); }
table[data-fill] .fill-input:focus { outline: 3px solid var(--ifm-color-primary); outline-offset: 1px; }
table[data-fill] .fill-input[aria-invalid='true'] { border: 2px solid var(--ifm-color-danger); }
table[data-fill] .fill-message { margin: 0.25rem 0 0; font-size: 0.85rem; }
table[data-fill] .fill-message:empty { display: none; }
table[data-fill] label { font-weight: var(--ifm-font-weight-bold); }
.fill-value { color: var(--ifm-color-warning-contrast-foreground);
  background: var(--ifm-color-warning-contrast-background); border-radius: 2px;
  outline: 1px solid var(--ifm-color-warning); }
.theme-code-block button[data-fill-note] { position: relative; opacity: 1; }
.theme-code-block button[data-fill-note]::after { content: attr(data-fill-note); position: absolute;
  right: calc(100% + 0.4rem); top: 50%; transform: translateY(-50%); white-space: nowrap;
  padding: 0.1rem 0.5rem; border-radius: var(--ifm-global-radius); font-size: 0.8rem;
  color: var(--ifm-font-color-base); background: var(--ifm-background-color); }
.fill-status { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
@media (max-width: 700px) {
  table[data-fill], table[data-fill] tbody, table[data-fill] tr, table[data-fill] td {
    display: block; width: 100%; box-sizing: border-box; }
  table[data-fill] thead { display: none; }
  table[data-fill] tr { border: 1px solid var(--ifm-table-border-color); margin-bottom: 0.75rem; }
  table[data-fill] td { border: 0; padding: 0.35rem 0.75rem; }
  table[data-fill] td:nth-child(2)::before { content: 'In the commands: '; }
  table[data-fill] .fill-input { min-width: 0; }
}
`;

/** One line of a code block, or one inline code: its leaf elements and their text as the page was built. */
interface Unit {
  readonly leaves: readonly Element[];
  readonly originals: readonly string[];
  shown: string;
}

const units = new WeakMap<Element, Unit>();
const started = new WeakSet<Document>();

/** The typed values; a browser that refuses its storage keeps them in the boxes alone. */
function stored(doc: Document): Record<string, string> {
  try {
    const read: unknown = JSON.parse(doc.defaultView!.sessionStorage.getItem(STORE_KEY) ?? '{}');
    return typeof read === 'object' && read !== null ? (read as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function keep(doc: Document, label: string, value: string): void {
  try {
    const all = stored(doc);
    all[label] = value;
    doc.defaultView!.sessionStorage.setItem(STORE_KEY, JSON.stringify(all));
  } catch {
    // no storage: nothing outlives the page
  }
}

function findTable(doc: Document): HTMLTableElement | undefined {
  return Array.from(doc.querySelectorAll('table')).find(
    (t) => t.querySelector('th')?.textContent?.trim() === MARKER,
  );
}

function element<K extends keyof HTMLElementTagNameMap>(
  doc: Document,
  tag: K,
  attributes: Record<string, string>,
): HTMLElementTagNameMap[K] {
  const made = doc.createElement(tag);
  Object.keys(attributes).forEach((name) => made.setAttribute(name, attributes[name]));
  return made;
}

/** What the commands say for a box with no usable value: a blank word as it is, an example in capitals. */
function blankFor(label: string, word: string): string {
  return word.startsWith(BLANK) ? word : `${BLANK}${label.toUpperCase().replace(/ /g, '-')}`;
}

/** What is wrong with a box's value, and what the commands say then; nothing for a good one or an empty blank. */
function wrongWith(label: string, word: string, value: string): string {
  const shape = SHAPES[label];
  if (shape.pattern.test(value)) return '';
  const blank = blankFor(label, word);
  if (value === '') return blank === word ? '' : `Empty, so the commands say ${blank}.`;
  const said = `Not used: type ${shape.wrong}.`;
  return blank === word ? said : `${said} The commands say ${blank}.`;
}

function judge(input: HTMLInputElement, message: Element): void {
  const label = input.dataset.fillLabel!;
  const shape = SHAPES[label];
  const value = input.value.trim();
  const said = wrongWith(label, input.dataset.fillWord!, value);
  input.setAttribute('aria-invalid', String(value !== '' && !shape.pattern.test(value)));
  if (message.textContent !== said) message.textContent = said;
}

/** A labelled box on each line of the table that has a shape, once. */
function addBoxes(doc: Document, table: HTMLTableElement): void {
  if (table.hasAttribute('data-fill')) return;
  table.setAttribute('data-fill', '');
  const values = stored(doc);
  table.querySelectorAll('tbody tr').forEach((row) => {
    const name = row.children[0];
    const cell = row.children[1];
    const label = name?.textContent?.trim() ?? '';
    const word = cell?.textContent?.trim() ?? '';
    if (!name || !cell || word === '' || !Object.prototype.hasOwnProperty.call(SHAPES, label))
      return;
    const id = `fill-${label.toLowerCase().replace(/ /g, '-')}`;
    const forBox = element(doc, 'label', { for: id });
    forBox.textContent = label;
    name.textContent = '';
    name.appendChild(forBox);
    const input = element(doc, 'input', {
      id,
      type: 'text',
      class: 'fill-input',
      placeholder: SHAPES[label].hint,
      autocomplete: 'off',
      autocapitalize: 'off',
      autocorrect: 'off',
      spellcheck: 'false',
      'aria-describedby': `${id}-message`,
      'data-fill-label': label,
      'data-fill-word': word,
    });
    const kept = Object.prototype.hasOwnProperty.call(values, label) ? values[label] : undefined;
    input.value = typeof kept === 'string' ? kept : word.startsWith(BLANK) ? '' : word;
    const message = element(doc, 'p', {
      id: `${id}-message`,
      class: 'fill-message',
      'aria-live': 'polite',
    });
    input.addEventListener('input', () => {
      keep(doc, label, input.value);
      judge(input, message);
      apply(doc);
    });
    cell.appendChild(input);
    cell.appendChild(message);
    judge(input, message);
  });
}

/** Each word of the table that is replaced, by a value of its shape or else by its blank. */
function replacements(table: HTMLTableElement): Map<string, string> {
  const words = new Map<string, string>();
  table.querySelectorAll<HTMLInputElement>('input[data-fill-word]').forEach((input) => {
    const word = input.dataset.fillWord!;
    const label = input.dataset.fillLabel!;
    const value = input.value.trim();
    const said = SHAPES[label].pattern.test(value) ? value : blankFor(label, word);
    if (said !== word) words.set(word, said);
  });
  return words;
}

function bind(unit: Element): Unit {
  const bound = units.get(unit);
  if (bound && bound.leaves.every((leaf) => unit.contains(leaf))) return bound;
  const leaves = [unit]
    .concat(Array.from(unit.querySelectorAll('*')))
    .filter((e) => e.children.length === 0 && e.tagName !== 'BR');
  const made = { leaves, originals: leaves.map((leaf) => leaf.textContent), shown: '[]' };
  units.set(unit, made);
  return made;
}

/**
 * Shows a unit with the words replaced, in one pass over its text as built, so a typed value is never
 * searched for another word. A word the highlighter cut in two goes whole into the leaf it starts in.
 */
function render(doc: Document, element_: Element, words: Map<string, string>): void {
  const unit = bind(element_);
  const text = unit.originals.join('');
  const found: { from: number; to: number; value: string }[] = [];
  for (let at = 0; at < text.length;) {
    let word = '';
    words.forEach((_, candidate) => {
      if (candidate.length > word.length && text.startsWith(candidate, at)) word = candidate;
    });
    if (word === '') {
      at += 1;
    } else {
      found.push({ from: at, to: at + word.length, value: words.get(word)! });
      at += word.length;
    }
  }
  const shown = JSON.stringify(found);
  if (shown === unit.shown) return;
  unit.shown = shown;
  let start = 0;
  unit.leaves.forEach((leaf, i) => {
    const original = unit.originals[i];
    const end = start + original.length;
    let done = start;
    leaf.textContent = '';
    const plain = (to: number) => {
      if (to > done) leaf.appendChild(doc.createTextNode(text.slice(done, to)));
    };
    found
      .filter((f) => f.from < end && f.to > start)
      .forEach((f) => {
        plain(f.from);
        if (f.from >= start) {
          const mark = element(doc, 'span', { class: 'fill-value' });
          mark.textContent = f.value;
          leaf.appendChild(mark);
        }
        done = Math.min(f.to, end);
      });
    plain(end);
    start = end;
  });
}

/** Puts the boxes on the page's table and shows their values in its code; a page without one is left. */
export function apply(doc: Document): void {
  const table = findTable(doc);
  if (!table) return;
  addBoxes(doc, table);
  const words = replacements(table);
  const root = table.closest('article') ?? doc.body;
  root.querySelectorAll('.theme-code-block .token-line, code:not(pre code)').forEach((unit) => {
    if (!table.contains(unit)) render(doc, unit, words);
  });
}

/** A code block's text as it stands on the page: its lines, with no line doubled and none added. */
export function linesOf(block: Element): string {
  const lines = Array.from(block.querySelectorAll('.token-line'));
  if (lines.length === 0) return block.querySelector('code')?.textContent ?? '';
  return lines.map((line) => line.textContent.replace(/\n$/, '')).join('\n');
}

/** Says on the button, and to a screen reader, what the press did. */
function note(doc: Document, button: Element, said: string): void {
  let status = doc.querySelector('.fill-status');
  if (!status) {
    status = element(doc, 'div', { class: 'fill-status', role: 'status' });
    doc.body.appendChild(status);
  }
  status.textContent = said;
  button.setAttribute('data-fill-note', said);
  doc.defaultView!.setTimeout(() => {
    button.removeAttribute('data-fill-note');
    status.textContent = '';
  }, 2000);
}

/** Catches the press on a page with boxes before Docusaurus sees it (its button's title is "Copy"). */
function onClick(doc: Document, event: Event): void {
  const target = event.target as Element | null;
  const button = target?.closest?.('.theme-code-block button[title="Copy"]');
  const block = button?.closest('.theme-code-block');
  if (!button || !block || !findTable(doc)) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  apply(doc);
  const refused = () => {
    doc.defaultView!.getSelection()!.selectAllChildren(block.querySelector('code')!);
    note(doc, button, 'Selected: copy it yourself');
  };
  const clipboard = doc.defaultView!.navigator.clipboard;
  if (!clipboard) {
    refused();
    return;
  }
  clipboard.writeText(linesOf(block)).then(() => note(doc, button, 'Copied'), refused);
}

/**
 * Once a document: the style, the copy button's catch and a watch on the page, since Docusaurus draws
 * every code block afresh after the page first loads and on each move to another page.
 */
export function start(doc: Document): void {
  if (!started.has(doc)) {
    started.add(doc);
    const style = element(doc, 'style', { 'data-fill-style': '' });
    style.textContent = STYLE;
    doc.head.appendChild(style);
    doc.addEventListener('click', (event) => onClick(doc, event), true);
    new doc.defaultView!.MutationObserver(() => apply(doc)).observe(doc.body, {
      childList: true,
      subtree: true,
    });
  }
  apply(doc);
}
