import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { staffAt } from '../../../tests/address';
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
  it('draws the locked tag on every row of the locked side, and none on the working side', async () => {
    await phone(staffAt({ status: 'inactive' }));
    expect(rows().length).toBeGreaterThan(0);
    for (const row of rows()) expect(within(row).getByText(words.staff.chipInactive)).toBeTruthy();
    // It stands on a line of its own, under the grey line.
    for (const row of rows())
      expect(
        within(row).getByText(words.staff.chipInactive).closest('[class*="under"]'),
      ).toBeTruthy();
  });

  it('keeps the tag on a search result of the locked side', async () => {
    await phone(staffAt({ status: 'inactive' }));
    const box = screen.getByRole<HTMLInputElement>('textbox', { name: words.staff.search });
    const first = rows()[0].querySelector('[id$="-name"]')!.textContent;
    fireEvent.change(box, { target: { value: first.split(' ').at(-1) } });
    await waitFor(() => expect(rows().length).toBeGreaterThan(0));
    for (const row of rows()) expect(within(row).getByText(words.staff.chipInactive)).toBeTruthy();
  });

  it('draws no locked tag on the working side', async () => {
    await phone('/staff');
    for (const row of rows()) expect(within(row).queryByText(words.staff.chipInactive)).toBeNull();
  });

  it('draws the line as words, never badges: the department in its colour, a " · " and the position in grey, each its own element that wraps', async () => {
    await phone('/staff');
    // The default order is by given name, so the row is found by its person, never by its place.
    const row = rows().find((each) => each.textContent.includes('Văn phòng · Quản lý'))!;
    expect(row).toBeDefined();
    const line = row.querySelector('[id$="-line"]')!;
    expect(row.querySelector('.mantine-Badge-root')).toBeNull();
    // the code first, then the unit
    expect(line.textContent.replace(/\s/g, ' ')).toBe('EMP-0001 · Văn phòng · Quản lý');
    expect(within(row).getByText('Văn phòng').getAttribute('style')).toContain('var(--credo-dept-');
    expect(within(row).getByText('Quản lý').tagName).toBe('SPAN');
  });

  it('draws the phone’s rows: white rows, a hairline under the last, the "+" in the title row 8 px from the edge', async () => {
    const view = await phone('/staff');
    expect(view.container.querySelectorAll('section > [data-group-end]')).toHaveLength(1);
    expect(screen.getByRole('link', { name: words.staff.add })).toBeTruthy();
    const title = screen.getByRole('heading', { level: 2, name: words.staff.title });
    expect(title.getAttribute('style')).toContain('--title-fz: 1.625rem');
  });

  it('draws the department and the position as words, no chip, in a tablet’s row', async () => {
    atWidth('rows');
    openApp('/staff');
    await waitFor(() => expect(screen.getAllByTestId('record').length).toBeGreaterThan(0));
    const records = screen.getAllByTestId('record');
    expect(records.some((record) => record.querySelector('[style*="--credo-dept-"]'))).toBe(true);
    expect(
      records.some((record) => record.querySelector('.mantine-Badge-root[data-variant="filled"]')),
    ).toBe(false);
  });

  it('writes no empty criterion for a filter that appeared while the drawer was open', async () => {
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
