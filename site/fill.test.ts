// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MARKER, SHAPES, STORE_KEY, apply, linesOf, start } from './fill';
import { onRouteDidUpdate } from './fill-client';

const read = (path: string) => readFileSync(resolve(__dirname, '..', path), 'utf8');
const GUIDE = read('docs/partners/new-environment.md');

const escape = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const inline = (text: string) =>
  escape(text).replace(/`([^`]+)`/g, (_, code: string) => `<code>${code}</code>`);

/** The guide's table, its lines as cells. */
const TABLE = GUIDE.split('\n')
  .filter((line) => line.startsWith('|'))
  .map((line) =>
    line
      .split('|')
      .slice(1, -1)
      .map((cell) => cell.trim()),
  );
const ROWS = TABLE.slice(2).map(([label, word]) => ({
  label: label,
  word: word.replace(/`/g, ''),
}));
/** The guide's code blocks, each its text as the page shows it. */
const BLOCKS = Array.from(GUIDE.matchAll(/^```\w+\n([\s\S]*?)\n```$/gm), (m) => m[1]);

/**
 * A block as the theme draws it: a div a line, cut into spans as a highlighter cuts, then a br. The classes are the
 * theme's, which the module finds; the test reads by the data- marks.
 */
const block = (code: string) =>
  `<div class="theme-code-block" data-block><pre><code>${code
    .split('\n')
    .map(
      (line) =>
        `<div class="token-line" data-line>${line
          .split(/(\d+|=|\s+)/)
          .filter((part) => part !== '')
          .map((part) => `<span>${escape(part)}</span>`)
          .join('')}<br></div>`,
    )
    .join(
      '',
    )}</code></pre><div><button title="Toggle word wrap"></button><button title="Copy" aria-label="Copy code to clipboard"><span>icon</span></button></div></div>`;

const PROSE = GUIDE.replace(/^```[\s\S]*?^```$/gm, '')
  .split('\n')
  .filter((line) => !line.startsWith('|') && line.includes('`'));

function draw(): void {
  const [head, , ...body] = TABLE;
  document.body.innerHTML = `<article>
    <table><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead>
    <tbody>${body.map((row) => `<tr>${row.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>
    ${PROSE.map((line) => `<p>${inline(line)}</p>`).join('')}
    ${BLOCKS.map(block).join('')}
  </article>`;
}

const box = (label: string) =>
  document.querySelector<HTMLInputElement>(`input[data-fill-label="${label}"]`)!;
const message = (label: string) => document.getElementById(`${box(label).id}-message`)!.textContent;
function type(label: string, value: string): void {
  box(label).value = value;
  box(label).dispatchEvent(new Event('input', { bubbles: true }));
}
const blocks = () => Array.from(document.querySelectorAll('[data-block]'));
const shown = () => blocks().map(linesOf);
const inlineCodes = () =>
  Array.from(document.querySelectorAll('article p code'), (e) => e.textContent);
const copyButtons = () =>
  Array.from(document.querySelectorAll<HTMLButtonElement>('button[title="Copy"]'));

const ACCOUNT = '000000000000';
const GOOD: Record<string, string> = {
  Environment: 'harbour',
  Region: 'ap-southeast-1',
  Domain: 'harbour.example.com',
  Certificate: `arn:aws:acm:us-east-1:${ACCOUNT}:certificate/00000000-0000-0000-0000-000000000000`,
  'Slack workspace': 'T0000000',
  'Slack channel': 'C0000000',
};
/** The page's blocks with every word replaced, worked out apart from the module. */
const filled = () =>
  BLOCKS.map((code) =>
    ROWS.reduce((text, { label, word }) => text.split(word).join(GOOD[label]), code),
  );

const EXAMPLES = ROWS.filter((r) => !r.word.startsWith('YOUR-')).map((r) => r.label);
/** The page's blocks with each named example box's word in capitals, worked out apart from the module. */
const without = (...labels: string[]) =>
  BLOCKS.map((code) =>
    ROWS.filter((r) => labels.includes(r.label) && EXAMPLES.includes(r.label)).reduce(
      (text, { label, word }) => text.split(word).join(`YOUR-${label.toUpperCase()}`),
      code,
    ),
  );

let written: string[] = [];
let writeText: (text: string) => Promise<void>;

beforeEach(() => {
  window.sessionStorage.clear();
  written = [];
  writeText = (text) => {
    written.push(text);
    return Promise.resolve();
  };
  Object.defineProperty(window.navigator, 'clipboard', {
    configurable: true,
    get: () => (writeText === undefined ? undefined : { writeText }),
  });
  draw();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('the guide’s table', () => {
  it('is the marker, with a shape for each line and each word standing in a command', () => {
    expect(TABLE[0][0]).toBe(MARKER);
    expect(ROWS.map((r) => r.label)).toEqual(Object.keys(SHAPES));
    ROWS.forEach(({ word }) => {
      expect(BLOCKS.some((code) => code.includes(word))).toBe(true);
    });
  });

  it('has example values that pass their shapes and blanks that do not', () => {
    ROWS.forEach(({ label, word }) => {
      expect(SHAPES[label].pattern.test(word)).toBe(!word.startsWith('YOUR-'));
    });
    Object.entries(GOOD).forEach(([label, value]) => {
      expect(SHAPES[label].pattern.test(value)).toBe(true);
    });
  });

  it('holds the shapes the scripts themselves hold', () => {
    const stack = read('ops/stack.sh');
    const env = read('ops/env.yml');
    const source = (label: string) => SHAPES[label].pattern.source.replace(/\\\//g, '/');
    ['Environment', 'Domain', 'Certificate'].forEach((label) => {
      expect(stack).toContain(source(label));
    });
    expect(env).toContain(SHAPES.Environment.pattern.source);
    ['Slack workspace', 'Slack channel'].forEach((label) => {
      expect(env).toContain(`(none|${source(label).slice(1, -1)})`);
    });
  });
});

describe('the boxes', () => {
  it('draws a labelled box a line, the examples filled and the blanks empty with a hint', () => {
    start(document);
    ROWS.forEach(({ label, word }) => {
      expect(document.querySelector(`label[for="${box(label).id}"]`)!.textContent).toBe(label);
      expect(box(label).value).toBe(word.startsWith('YOUR-') ? '' : word);
      expect(box(label).placeholder).toBe(SHAPES[label].hint);
      expect(message(label)).toBe('');
      expect(box(label).getAttribute('aria-invalid')).toBe('false');
    });
    expect(shown()).toEqual(BLOCKS);
  });

  it('fills every block and inline code outside the table, and marks what changed', () => {
    start(document);
    Object.entries(GOOD).forEach(([label, value]) => type(label, value));
    expect(shown()).toEqual(filled());
    expect(inlineCodes().join('\n')).toContain('credo-harbour-alarms');
    expect(inlineCodes().join('\n')).not.toContain('fjord');
    // a marked value is a span the module adds inside a highlighter's own
    const marks = Array.from(
      document.querySelectorAll('[data-line] span > span'),
      (e) => e.textContent,
    );
    expect(marks).toContain('harbour');
    expect(document.querySelector('table code span')).toBeNull();
    expect(document.querySelector('table')!.textContent).toContain('fjord');
  });

  it('never searches a typed value for another word', () => {
    start(document);
    type('Domain', 'fjord.example.com');
    type('Environment', 'harbour');
    expect(shown().join('\n')).toContain('https://app.fjord.example.com/');
    expect(shown().join('\n')).toContain('bash ops/check.sh harbour');
  });

  it('puts capitals the scripts refuse, never the example, for an emptied example box', () => {
    start(document);
    type('Environment', 'harbour');
    type('Environment', '');
    type('Region', '');
    expect(shown()).toEqual(without('Environment', 'Region'));
    expect(shown().join('\n')).toContain('bash ops/check.sh YOUR-ENVIRONMENT');
    expect(shown().join('\n')).toContain('CREDO_REGION=YOUR-REGION');
    expect(shown().join('\n')).not.toContain('fjord');
    expect(message('Environment')).toBe('Empty, so the commands say YOUR-ENVIRONMENT.');
    expect(message('Region')).toBe('Empty, so the commands say YOUR-REGION.');
    expect(box('Environment').getAttribute('aria-invalid')).toBe('false');
    type('Environment', 'fjord');
    type('Region', 'ap-southeast-7');
    expect(shown()).toEqual(BLOCKS);
    expect(message('Environment')).toBe('');
  });

  it('keeps a blank box’s own word when it is emptied again', () => {
    start(document);
    type('Domain', 'harbour.example.com');
    type('Domain', '');
    expect(shown()).toEqual(BLOCKS);
    expect(message('Domain')).toBe('');
  });

  it.each([
    ['Environment', 'Harbour'],
    ['Region', 'Singapore'],
    ['Domain', 'https://example.com'],
    ['Certificate', 'arn:aws:acm:ap-southeast-1:000000000000:certificate/x'],
    ['Slack workspace', 'my-workspace'],
    ['Slack channel', 'alarms'],
  ])('fills nothing from a bad %s, and says why', (label, value) => {
    start(document);
    type(label, value);
    const example = EXAMPLES.includes(label);
    expect(shown()).toEqual(example ? without(label) : BLOCKS);
    expect(message(label)).toBe(
      `Not used: type ${SHAPES[label].wrong}.` +
        (example ? ` The commands say YOUR-${label.toUpperCase()}.` : ''),
    );
    expect(box(label).getAttribute('aria-invalid')).toBe('true');
  });

  it('lets no shell text into a command from any box', () => {
    start(document);
    ROWS.forEach(({ label }) => {
      ["'; rm -rf ~; '", 'a b', '$(id)', '`id`', 'a;b', 'a"b', 'a&&b'].forEach((value) => {
        type(label, value);
        // the boxes before this one hold their last bad value
        const soFar = ROWS.slice(0, ROWS.findIndex((r) => r.label === label) + 1);
        expect(shown()).toEqual(without(...soFar.map((r) => r.label)));
        expect(SHAPES[label].pattern.test(value)).toBe(false);
      });
    });
  });

  it('writes a value as text, never as HTML', () => {
    start(document);
    type('Domain', '<img src=x>');
    expect(document.querySelector('img')).toBeNull();
  });

  it('keeps the values for the tab, a reload included', () => {
    start(document);
    type('Environment', 'harbour');
    type('Region', '');
    draw();
    apply(document);
    expect(box('Environment').value).toBe('harbour');
    expect(box('Region').value).toBe('');
    expect(shown().join('\n')).toContain('bash ops/check.sh harbour');
    expect(JSON.parse(window.sessionStorage.getItem(STORE_KEY)!)).toEqual({
      Environment: 'harbour',
      Region: '',
    });
  });

  it('works where the browser refuses its storage, or holds something else there', () => {
    window.sessionStorage.setItem(STORE_KEY, '3');
    apply(document);
    expect(box('Environment').value).toBe('fjord');
    draw();
    window.sessionStorage.setItem(STORE_KEY, 'null');
    apply(document);
    expect(box('Environment').value).toBe('fjord');
    draw();
    const refused = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('refused');
    });
    apply(document);
    type('Environment', 'harbour');
    expect(shown().join('\n')).toContain('bash ops/check.sh harbour');
    refused.mockRestore();
  });

  it('fills the blocks the site draws afresh after the page loaded', async () => {
    start(document);
    type('Environment', 'harbour');
    const first = blocks()[0].parentElement!;
    blocks().forEach((b) => b.remove());
    first.insertAdjacentHTML('beforeend', BLOCKS.map(block).join(''));
    await vi.waitFor(() => {
      expect(shown().join('\n')).toContain('bash ops/check.sh harbour');
    });
  });

  it('fills a line whose spans were drawn afresh', () => {
    start(document);
    type('Environment', 'harbour');
    const line = document.querySelector('[data-line]')!;
    line.innerHTML = '<span>bash ops/check.sh </span><span>fj</span><span>ord</span><br>';
    apply(document);
    expect(line.textContent).toBe('bash ops/check.sh harbour');
  });

  it('leaves a page without the table as it is', () => {
    document.body.innerHTML = `<article><table><thead><tr><th>Other</th></tr></thead></table><table></table><code>fjord</code>${block('echo fjord')}</article>`;
    const before = document.body.innerHTML;
    start(document);
    expect(document.body.innerHTML).toBe(before);
    copyButtons()[0].click();
    expect(written).toEqual([]);
  });

  it('gives no box to a line it has no shape for', () => {
    document.body.innerHTML = `<table><thead><tr><th>Your value</th></tr></thead><tbody><tr><td>Colour</td><td>red</td></tr><tr><td>Region</td></tr><tr></tr></tbody></table><code>red</code>`;
    apply(document);
    expect(document.querySelector('input')).toBeNull();
  });

  it('is started by the client module', () => {
    onRouteDidUpdate();
    expect(box('Environment')).not.toBeNull();
  });
});

describe('the copy button', () => {
  it('copies the lines as they stand, filled, with no prompt and no line added', async () => {
    start(document);
    Object.entries(GOOD).forEach(([label, value]) => type(label, value));
    const theme = vi.fn();
    copyButtons().forEach((button) => button.addEventListener('click', theme));
    copyButtons().forEach((button) => (button.firstElementChild as HTMLElement).click());
    await Promise.resolve();
    expect(written).toEqual(filled());
    expect(theme).not.toHaveBeenCalled();
  });

  it('says it copied, for two seconds', async () => {
    vi.useFakeTimers();
    start(document);
    const button = copyButtons()[0];
    button.click();
    button.click();
    await Promise.resolve();
    expect(button.getAttribute('data-fill-note')).toBe('Copied');
    expect(document.querySelector('[role="status"]')!.textContent).toBe('Copied');
    vi.advanceTimersByTime(2000);
    expect(button.hasAttribute('data-fill-note')).toBe(false);
    expect(document.querySelectorAll('[role="status"]')).toHaveLength(1);
  });

  it.each([
    ['refuses', () => Promise.reject(new Error('no'))],
    ['has no clipboard', undefined],
  ])('selects the text when the browser %s', async (_, clipboard) => {
    writeText = clipboard as typeof writeText;
    start(document);
    const button = copyButtons()[0];
    button.click();
    await vi.waitFor(() => {
      expect(button.getAttribute('data-fill-note')).toBe('Selected: copy it yourself');
    });
    expect(window.getSelection()!.toString()).toContain('git rev-parse');
  });

  it('leaves another button to the theme', () => {
    start(document);
    document.querySelector<HTMLButtonElement>('button[title="Toggle word wrap"]')!.click();
    document.body.click();
    expect(written).toEqual([]);
  });

  it('reads a block with no lines of its own', () => {
    const bare = document.createElement('div');
    bare.innerHTML = '<pre><code>a\nb</code></pre>';
    expect(linesOf(bare)).toBe('a\nb');
    expect(linesOf(document.createElement('div'))).toBe('');
  });

  it('is found by the title the theme gives it', () => {
    const preset = createRequire(require.resolve('@docusaurus/preset-classic/package.json'));
    const theme = dirname(preset.resolve('@docusaurus/theme-classic'));
    const source = readFileSync(join(theme, 'theme/CodeBlock/Buttons/CopyButton/index.js'), 'utf8');
    expect(source).toMatch(/id: 'theme\.CodeBlock\.copy',\s+message: 'Copy',/);
    expect(source).toContain('title={title()}');
  });
});
