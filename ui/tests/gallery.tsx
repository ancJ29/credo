// What the Gallery.*.test.tsx files share: the page's address, how a test opens it, and the lists it reads.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { CREDO_COLOUR } from '@credo/shared';
import { atWidth, type Width } from './width';
import { DICTIONARIES } from '../src/i18n';
import { Gallery, Part } from '../src/design-system/Gallery';
import { type Entry } from '../src/design-system/entries';
import { CredoMantine } from '../src/design-system/CredoMantine';

export const priceMoved = new RegExp(`^${DICTIONARIES.vi.orders.priceMoved.split('{{')[0]}`);

// Every component file of the three folders, by level and name: the list must hold each.
const FILES = Object.keys(
  import.meta.glob(['../src/components/*/*.tsx', '!../src/components/*/*.test.tsx']),
);
export const found = FILES.map((path) => path.split('/').slice(-2)).map(([level, file]) => ({
  level: level,
  name: file.replace('.tsx', ''),
}));

// The files of `parts/` read as text: the entries outside the three levels name exports of them.
export const PARTS = import.meta.glob(['../src/parts/*.tsx', '!../src/parts/*.test.tsx'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

// The same files read as text: each one's doc comment and props.
export const SOURCES = import.meta.glob(
  ['../src/components/*/*.tsx', '!../src/components/*/*.test.tsx'],
  {
    query: '?raw',
    import: 'default',
    eager: true,
  },
);

export const HEADINGS: Record<string, string> = {
  atoms: 'Atoms',
  molecules: 'Molecules',
  organisms: 'Organisms',
};

export const BASE = '/48b74d079/gallery';
export const user = userEvent.setup({ delay: null });
/** The confirm page's six states 241.4 added after the add page's two, in drawing order. */
/** The door card's states: the two it began with, the scan page's six after them, then 241.5's three for a company's sign-up. */
export const DOOR_CARD_STATES = [
  'Sign-in',
  'Login link',
  'The camera',
  'A picture',
  'Paste the link',
  'Signed in',
  'A code refused',
  'No camera',
  'A company’s sign-up',
  'An address taken',
  'A password being typed',
];

export const NEW_PASSKEY_STATES = [
  'Your passkeys',
  'A removal asked',
  'A passkey removed',
  'Renaming a passkey',
  'No passkey yet',
  'A person’s passkeys',
  'Their removal asked',
];

export function open(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Gallery test />
    </MemoryRouter>,
  );
}

export const list = () => within(screen.getByRole('navigation', { name: 'Parts' }));
export const part = () => within(screen.getByRole('article'));
export const bar = () => within(screen.getByRole('banner'));
/** A save bar plate: the bar is pinned to its frame's foot, so each plate is drawn in a PC frame and read there. */
export const barIn = (name: string) => {
  const frame = part().getByTitle<HTMLIFrameElement>(`${name}, at the PC’s width`);
  atWidth('wide');
  act(() => {
    fireEvent.load(frame);
  });
  return within(frame.contentDocument!.body);
};
/** A picture's own links: the one its caption makes to itself is left out. */
export const inSample = (links: HTMLElement[]) =>
  links.filter((link) => link.closest('figcaption') === null);
export const about = () => within(screen.getByRole('complementary', { name: 'About this part' }));
// Each state is a figure named for it, so a sample's own headings are not taken for states.
export const stateNames = () =>
  part()
    .getAllByRole('figure')
    .map((figure) => figure.getAttribute('aria-label'));

/** A plate drawn in a frame of the width its state asks, read inside the frame. */
export const framed = (title: string, width: Width) => {
  const frame = part().getByTitle<HTMLIFrameElement>(title);
  atWidth(width);
  act(() => {
    fireEvent.load(frame);
  });
  return within(frame.contentDocument!.body);
};

export const drawn = (entry: Entry, language: 'vi' | 'en' = 'en') =>
  render(
    <MemoryRouter>
      <CredoMantine colour={CREDO_COLOUR} test>
        <Part entry={entry} language={language} colour={CREDO_COLOUR} test />
      </CredoMantine>
    </MemoryRouter>,
  );
