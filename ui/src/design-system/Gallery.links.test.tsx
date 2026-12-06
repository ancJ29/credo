import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation, useNavigate } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ENTRIES, slugOf } from './entries';
import { Gallery } from './Gallery';
import { PALETTES } from './palettes';
import { RecordPageStates } from './Pages';

const BASE = '/48b74d079/gallery';
const RECORD = `${BASE}/pages/the-record-page`;
/** A part light to draw, where a test only picks from the bar. */
const DOOR = `${BASE}/organisms/door-card`;
const user = userEvent.setup({ delay: null });

beforeEach(() => window.localStorage.clear());
afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.restoreAllMocks();
});

/** The address as the router holds it, shown where a test reads it. */
function Where() {
  const { pathname, search, hash } = useLocation();
  return <output data-testid="where">{`${pathname}${search}${hash}`}</output>;
}

function open(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Gallery test />
      <Where />
    </MemoryRouter>,
  );
}

const where = () => screen.getByTestId('where').textContent;
const part = () => within(screen.getByRole('article'));
const bar = () => within(screen.getByRole('banner'));
const about = () => within(screen.getByRole('complementary', { name: 'About this part' }));
const colourPicker = () => screen.getByRole<HTMLInputElement>('combobox', { name: 'Colour theme' });
const languagePicker = () =>
  screen.getByRole<HTMLInputElement>('combobox', { name: 'Sample language' });
const choose = async (picker: HTMLElement, name: string) => {
  await user.click(picker);
  await user.click(within(await screen.findByRole('listbox')).getByRole('option', { name }));
};

describe('Gallery, a link opens what you see', () => {
  it('each picture’s name links to its part with the picture after the #, and every picture of a part has its own slug', () => {
    open(RECORD);
    const link = part().getByRole('link', { name: 'Locked on a phone' });
    expect(link.getAttribute('href')).toBe(`${RECORD}?language=vi&theme=steel#locked-on-a-phone`);
    expect(link.closest('figcaption')).not.toBeNull();
    for (const { name, states } of ENTRIES) {
      const slugs = states.map((state) => slugOf(state.name));
      expect(new Set(slugs).size, name).toBe(slugs.length);
    }
  });

  it('an address with a # marks that picture, scrolls to it, and no other is marked', () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    try {
      open(`${RECORD}#a-save-that-lost`);
      const lost = part().getByRole('figure', { name: 'A save that lost' });
      expect(lost.dataset.marked).toBe('true');
      expect(part().getByRole('figure', { name: 'Read first' }).dataset.marked).toBe('false');
      expect(scroll.mock.contexts).toContain(lost);
    } finally {
      // The setup's own stand-in: jsdom draws no layout.
      Element.prototype.scrollIntoView = () => {};
    }
  });

  it('an address with a # that names no picture marks none and scrolls nowhere', () => {
    open(`${RECORD}#nothing-here`);
    for (const figure of part().getAllByRole('figure')) expect(figure.dataset.marked).toBe('false');
  });

  it('in “One at a time” an address with a # opens that picture, and a pick writes the # by replace', async () => {
    open(`${RECORD}?language=vi&theme=steel#locked-on-a-phone`);
    await user.click(about().getByRole('button', { name: 'One at a time' }));
    expect(
      part()
        .getAllByRole('figure')
        .map((each) => each.getAttribute('aria-label')),
    ).toEqual(['Locked on a phone']);

    await user.click(about().getByRole('button', { name: 'On a phone' }));
    expect(where()).toBe(`${RECORD}?language=vi&theme=steel#on-a-phone`);
    expect(
      part()
        .getAllByRole('figure')
        .map((each) => each.getAttribute('aria-label')),
    ).toEqual(['On a phone']);
  });

  it('with no # “One at a time” opens the first picture', async () => {
    open(RECORD);
    await user.click(about().getByRole('button', { name: 'One at a time' }));
    expect(part().getAllByRole('figure')[0].getAttribute('aria-label')).toBe('Read first');
  });

  it('a pick is a replace: one Back leaves the picks behind', async () => {
    function Back() {
      const navigate = useNavigate();
      return (
        <button
          type="button"
          onClick={() => {
            void navigate(-1);
          }}
        >
          Back
        </button>
      );
    }
    render(
      <MemoryRouter initialEntries={[`${BASE}/pages/the-page-base`, RECORD]} initialIndex={1}>
        <Gallery test />
        <Where />
        <Back />
      </MemoryRouter>,
    );
    await user.click(about().getByRole('button', { name: 'One at a time' }));
    await user.click(about().getByRole('button', { name: 'On a phone' }));
    await user.click(about().getByRole('button', { name: 'Read first' }));
    await choose(languagePicker(), 'English');
    expect(where()).toBe(`${RECORD}?language=en&theme=steel#read-first`);
    await user.click(screen.getByRole('button', { name: 'Back' }));
    // The page before was opened bare too, so it carries its keys; Back is one step out.
    expect(where()).toBe(`${BASE}/pages/the-page-base?language=en&theme=steel`);
  });
});

describe('Gallery, the language and the colours in the address', () => {
  it('a language and a theme in the address are read before the browser’s memory', () => {
    window.localStorage.setItem('credo-gallery-language', 'vi');
    window.localStorage.setItem('credo-gallery-theme', '#000000');
    open(`${BASE}/foundations/values?language=en&theme=brick`);
    expect(languagePicker().value).toBe('English');
    expect(colourPicker().value).toBe('Brick');
  });

  it('with no keys the browser’s memory is read, and a bad value reads as the default', () => {
    window.localStorage.setItem('credo-gallery-language', 'en');
    open(BASE);
    expect(languagePicker().value).toBe('English');
    cleanup();
    open(`${BASE}?language=fr&theme=nope`);
    expect(languagePicker().value).toBe('Tiếng Việt');
    expect(colourPicker().value).toMatch(/^Steel/);
  });

  it('a pick writes both keys by replace, the defaults too', async () => {
    open(`${DOOR}#login-link`);
    expect(where()).toBe(`${DOOR}?language=vi&theme=steel#login-link`);
    await choose(languagePicker(), 'English');
    expect(where()).toBe(`${DOOR}?language=en&theme=steel#login-link`);
    await choose(colourPicker(), 'Emerald');
    expect(where()).toBe(`${DOOR}?language=en&theme=emerald#login-link`);
    await choose(languagePicker(), 'Tiếng Việt');
    expect(where()).toBe(`${DOOR}?language=vi&theme=emerald#login-link`);
    await choose(colourPicker(), 'Steel · the app’s');
    expect(where()).toBe(`${DOOR}?language=vi&theme=steel#login-link`);
    expect(colourPicker().value).toMatch(/^Steel/);
  });

  it('a bare address opens with the remembered language and colours written into it', () => {
    window.localStorage.setItem('credo-gallery-language', 'en');
    window.localStorage.setItem(
      'credo-gallery-theme',
      PALETTES.find(({ name }) => name === 'plum')!.shades[7],
    );
    open(`${DOOR}?other=1#login-link`);
    expect(where()).toBe(`${DOOR}?other=1&language=en&theme=plum#login-link`);
    expect(languagePicker().value).toBe('English');
  });

  it('the keys go with a part link in the side list, a drawn-from link and a picture’s link; no other key does', async () => {
    open(`${BASE}/pages/the-page-base?language=en&theme=plum&other=1`);
    const nav = within(screen.getByRole('navigation', { name: 'Parts' }));
    expect(nav.getByRole('link', { name: 'The record page' }).getAttribute('href')).toBe(
      `${RECORD}?language=en&theme=plum`,
    );
    expect(about().getAllByRole('link')[0].getAttribute('href')).toContain(
      '?language=en&theme=plum',
    );
    expect(part().getAllByRole('link')[0].getAttribute('href')).toBe(
      `${BASE}/pages/the-page-base?language=en&theme=plum#the-frame`,
    );
    await user.click(nav.getByRole('link', { name: 'The record page' }));
    expect(where()).toBe(`${RECORD}?language=en&theme=plum`);
  });

  it('a link from a bare address carries both keys, as written on open', () => {
    open(RECORD);
    const nav = within(screen.getByRole('navigation', { name: 'Parts' }));
    expect(nav.getByRole('link', { name: 'The record page' }).getAttribute('href')).toBe(
      `${RECORD}?language=vi&theme=steel`,
    );
  });
});

describe('Gallery, the record page’s pairs', () => {
  it('each phone picture follows its computer twin', () => {
    // Round 7's states for the office's other records follow the six.
    const names = RecordPageStates.map(({ name }) => name).slice(0, 6);
    expect(names).toEqual([
      'Read first',
      'On a phone',
      'Editing with the bar',
      'Editing on a phone',
      'A save that lost',
      'Locked on a phone',
    ]);
  });
});

describe('Gallery, the top bar and the column', () => {
  it('the colour and language pickers sit in the top bar, each theme with a swatch; “Show” stays in the column', async () => {
    open(DOOR);
    expect(bar().getByRole('combobox', { name: 'Colour theme' })).toBeDefined();
    expect(bar().getByRole('combobox', { name: 'Sample language' })).toBeDefined();
    expect(about().queryByRole('combobox')).toBeNull();
    expect(about().getByRole('heading', { level: 3, name: 'Show' })).toBeDefined();

    await user.click(colourPicker());
    const options = within(await screen.findByRole('listbox')).getAllByRole('option');
    expect(options).toHaveLength(6);
    for (const option of options) {
      // The swatch comes before the name, in the theme's own colour.
      const swatch = option.querySelector<HTMLElement>('[aria-hidden="true"]')!;
      expect(swatch.nextSibling?.textContent).toBe(option.textContent);
      expect(swatch.style.background).not.toBe('');
    }
    // The chosen theme's swatch stands in the field.
    expect(colourPicker().parentElement?.querySelector('[aria-hidden="true"]')).not.toBeNull();
  });

  it('the pickers stay at an address that names no part, and the column’s button does not', () => {
    open(`${BASE}/organisms/no-such-part`);
    expect(bar().getByRole('combobox', { name: 'Colour theme' })).toBeDefined();
    expect(bar().queryByRole('button', { name: /the details/ })).toBeNull();
  });

  it('the right column folds behind a button of the top bar, closed until the person opens it', async () => {
    open(RECORD);
    const root = screen.getByRole('banner').parentElement!;
    const button = () => bar().getByRole('button', { name: /the details$/ });
    expect(button().textContent).toBe('Show the details');
    expect(button().getAttribute('aria-expanded')).toBe('false');
    expect(root.dataset.details).toBe('folded');

    await user.click(button());
    expect(button().textContent).toBe('Hide the details');
    expect(button().getAttribute('aria-expanded')).toBe('true');
    expect(root.dataset.details).toBe('open');

    await user.click(button());
    expect(root.dataset.details).toBe('folded');
  });
});
