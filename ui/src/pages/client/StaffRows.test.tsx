import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { openApp } from '../../../tests/open';
import { atWidth } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.en;

/** The phone list's rows: each is one button named by the person alone. */
const rows = () =>
  screen
    .getAllByRole('button')
    .filter((button) => button.getAttribute('aria-labelledby')?.endsWith('-name'));

const phone = async (path: string) => {
  atWidth('phone');
  const opened = openApp(path);
  await waitFor(() => expect(rows().length).toBeGreaterThan(0));
  return opened;
};

/** A finger at height `y`, as a plain event: jsdom's TouchEvent keeps no touches. */
const touch = (type: string, y: number) => {
  const event = new Event(type, { bubbles: true });
  const list = [{ clientX: 0, clientY: y }];
  Object.defineProperties(event, { touches: { value: list }, changedTouches: { value: list } });
  fireEvent(document.body, event);
};

describe('the staff rows', () => {
  it('draws the locked tag on every row of the locked side, and none on the working side (break 4)', async () => {
    await phone('/staff?status=inactive');
    expect(rows().length).toBeGreaterThan(0);
    for (const row of rows()) expect(within(row).getByText(words.staff.chipInactive)).toBeTruthy();
  });

  it('keeps the tag on a search result of the locked side (break 4)', async () => {
    await phone('/staff?status=inactive');
    const box = screen.getByRole<HTMLInputElement>('textbox', { name: words.staff.search });
    const first = rows()[0].querySelector('[id$="-name"]')!.textContent!;
    fireEvent.change(box, { target: { value: first.split(' ').at(-1) } });
    await waitFor(() => expect(rows().length).toBeGreaterThan(0));
    for (const row of rows()) expect(within(row).getByText(words.staff.chipInactive)).toBeTruthy();
  });

  it('draws no locked tag on the working side (break 4)', async () => {
    await phone('/staff');
    for (const row of rows()) expect(within(row).queryByText(words.staff.chipInactive)).toBeNull();
  });

  it('lets the row’s badges wrap onto a second line, never cut (break 3)', async () => {
    await phone('/staff');
    const line = rows()[0].querySelector('[id$="-line"]')!.firstElementChild as HTMLElement;
    expect(line.style.getPropertyValue('--group-wrap')).not.toBe('nowrap');
    expect(rows()[0].querySelector('.mantine-Badge-root')!.tagName).toBe('SPAN');
  });

  it('draws the department and the position as badges in a tablet’s row (break 7)', async () => {
    atWidth('rows');
    openApp('/staff');
    await waitFor(() => expect(screen.getAllByTestId('record').length).toBeGreaterThan(0));
    const badged = screen
      .getAllByTestId('record')
      .filter((record) => record.querySelector('.mantine-Badge-root[data-variant="filled"]'));
    expect(badged.length).toBeGreaterThan(0);
  });

  it('writes no empty criterion for a filter that appeared while the drawer was open (later 9)', async () => {
    atWidth('phone');
    let reads = 0;
    const { api } = openApp('/staff', {
      override: (spied, original) => {
        spied.staffCopy.mockImplementation(async (held) => {
          const read = await original.staffCopy(held);
          reads += 1;
          // the first read has no positions and a version of its own, so the next read is a whole copy
          return reads === 1 && read.changed
            ? {
                ...read,
                version: 'first',
                data: {
                  ...read.data,
                  setup: { ...read.data.setup, positions: [] },
                  people: read.data.people.map((one) => ({
                    ...one,
                    employee: { ...one.employee, position: null },
                  })),
                },
              }
            : read;
        });
      },
    });
    await waitFor(() => expect(rows().length).toBeGreaterThan(0));
    fireEvent.click(screen.getByRole('button', { name: new RegExp(words.staff.filterButton) }));
    // a pull refreshes the copy: the position filter appears under the open drawer
    touch('touchstart', 0);
    touch('touchmove', 200);
    touch('touchend', 200);
    await waitFor(() => expect(api.staffCopy.mock.calls.length).toBeGreaterThan(1));
    await screen.findByRole('radiogroup', { name: words.staff.filterPosition });
    const apply = screen.getByRole('button', { name: /^Show \d+/ });
    fireEvent.click(screen.getByRole('radio', { name: 'Locked' }));
    fireEvent.click(apply);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    // the locked people are listed: no empty position was written beside the status
    await waitFor(() => expect(rows().length).toBeGreaterThan(0));
    for (const row of rows()) expect(within(row).getByText(words.staff.chipInactive)).toBeTruthy();
    // the position filter still reads "all": no empty criterion was written
    fireEvent.click(screen.getByRole('button', { name: new RegExp(words.staff.filterButton) }));
    const position = await screen.findByRole('radiogroup', { name: words.staff.filterPosition });
    expect(within(position).getByRole('radio', { checked: true }).textContent).toBe(
      words.staff.pickAll,
    );
  });
});
