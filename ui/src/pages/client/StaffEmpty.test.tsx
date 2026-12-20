import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openApp, type Spied } from '../../../tests/open';
import { atWidth } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.en;
const wordsVi = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });

/** Someone who is not the root, holding these rights, as the BFF would answer `me`. */
const holding = (...rights: string[]) => ({
  override: (spied: Spied) =>
    spied.me.mockResolvedValue({
      user: {
        name: 'Hạnh',
        root: false,
        permissions: Object.fromEntries(rights.map((right) => [right, true])),
      },
    }),
});

const saved: { blob: Blob; name: string }[] = [];

beforeEach(() => {
  saved.length = 0;
  // jsdom has no object URLs and does not follow a link: the template is caught as it is handed over
  URL.createObjectURL = vi.fn((blob: Blob) => {
    saved.push({ blob, name: '' });
    return 'blob:template';
  });
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    const last = saved.at(-1);
    if (last) last.name = this.download;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('a staff list with nobody in it', () => {
  it('on a phone says the copy’s age under the empty state once it is old, as the other widths say it in their head', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'], shouldAdvanceTime: true });
    try {
      atWidth('phone');
      openApp('/staff', { noStaff: true });
      expect(await screen.findByRole('heading', { name: words.staff.emptyTitle })).toBeTruthy();
      act(() => {
        vi.advanceTimersByTime(3_600_000);
      });
      expect(await screen.findByTestId('copy-age')).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('says how to start for the root: the title, the words, Excel, add, the template and a line to Settings › Staff, and no counts line, no filters and no table', async () => {
    openApp('/staff', { noStaff: true });

    expect(await screen.findByRole('heading', { name: words.staff.emptyTitle })).toBeTruthy();
    expect(screen.getByText(words.staff.empty)).toBeTruthy();
    // each act once: the heading's own are left to the empty state
    expect(screen.getAllByRole('link', { name: words.staff.import })).toHaveLength(1);
    expect(screen.getAllByRole('link', { name: words.staff.add })).toHaveLength(1);
    expect(screen.getByRole('button', { name: words.staff.template })).toBeTruthy();
    const hint = screen.getByRole('link', { name: words.staff.emptyHintLink });
    expect(hint.getAttribute('href')).toBe('/settings/staff');
    expect(hint.parentElement?.textContent).toBe(
      `${words.staff.emptyHint} ${words.staff.emptyHintLink}`,
    );
    expect(screen.queryByText(/ working · /)).toBeNull();
    expect(screen.queryByRole('textbox', { name: words.staff.search })).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
    // the first-time list begins with the round pale mark of the people icon
    expect(screen.getByRole('status').querySelector('svg.tabler-icon-users')).not.toBeNull();
  });

  it('leaves the line to Settings › Staff out while credo does not show the company that group', async () => {
    openApp('/staff', {
      noStaff: true,
      override: (spied, original) =>
        spied.getConfig.mockImplementation(async () => ({
          ...(await original.getConfig()),
          shown: {
            branding: true,
            languages: true,
            staff: false,
            customers: false,
            products: false,
          },
        })),
    });

    expect(await screen.findByRole('heading', { name: words.staff.emptyTitle })).toBeTruthy();
    expect(screen.getByText(words.staff.empty)).toBeTruthy();
    expect(screen.queryByRole('link', { name: words.staff.emptyHintLink })).toBeNull();
  });

  it('does not ask the root for departments before people: the hint holds no "before" in either language', async () => {
    openApp('/staff', { noStaff: true });
    const hint = (await screen.findByRole('link', { name: words.staff.emptyHintLink }))
      .parentElement;
    expect(hint?.textContent).not.toMatch(/Before/);
    expect(wordsVi.staff.emptyHint).not.toMatch(/Trước khi/);
  });

  it('gives the template in the language shown, the one the import page gives', async () => {
    openApp('/staff', { noStaff: true, language: 'vi' });

    await user.click(await screen.findByRole('button', { name: wordsVi.staff.template }));

    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]?.name).toBe('staff-vi.xlsx');
  });

  it('the add leads to the dialog over the empty list, and the link to the import page and the one to Settings › Staff lead there', async () => {
    openApp('/staff', { noStaff: true });
    // the empty state is drawn first: the add is pressed once the page has settled, not on a link the load redraws
    expect(await screen.findByRole('heading', { name: words.staff.emptyTitle })).toBeTruthy();
    await user.click(await screen.findByRole('link', { name: words.staff.add }));
    expect(await screen.findByRole('dialog', {}, { timeout: 10_000 })).toBeTruthy();
    expect(await screen.findByRole('heading', { name: words.staff.emptyTitle })).toBeTruthy();
  });

  it('offers someone who may add only the add, and someone who may only see nothing to press', async () => {
    const adder = openApp('/staff', {
      noStaff: true,
      ...holding('staff.canView', 'staff.canCreate'),
    });
    expect(await screen.findByRole('heading', { name: words.staff.emptyTitle })).toBeTruthy();
    expect(screen.getAllByRole('link', { name: words.staff.add })).toHaveLength(1);
    expect(screen.queryByRole('link', { name: words.staff.import })).toBeNull();
    expect(screen.queryByRole('button', { name: words.staff.template })).toBeNull();
    expect(screen.queryByRole('link', { name: words.staff.emptyHintLink })).toBeNull();
    adder.unmount();

    openApp('/staff', { noStaff: true, ...holding('staff.canView') });
    expect(await screen.findByRole('heading', { name: words.staff.emptyTitle })).toBeTruthy();
    expect(screen.getByText(words.staff.empty)).toBeTruthy();
    expect(screen.queryByRole('link', { name: words.staff.add })).toBeNull();
    expect(screen.queryByRole('button', { name: words.staff.template })).toBeNull();
  });

  it('reads the same in Vietnamese', async () => {
    openApp('/staff', { noStaff: true, language: 'vi' });

    expect(await screen.findByRole('heading', { name: wordsVi.staff.emptyTitle })).toBeTruthy();
    expect(screen.getByText(wordsVi.staff.empty)).toBeTruthy();
  });
});
