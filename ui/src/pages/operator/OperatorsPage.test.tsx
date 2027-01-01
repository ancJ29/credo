import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { openApp } from '../../../tests/open';
import { atWidth } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';

const wordsVi = DICTIONARIES.vi;
const staffActs = DICTIONARIES.en.staff.colActs;
const moreActs = DICTIONARIES.en.person.moreActs;
/** What the name cell says under the name. */
const added = (by: string, day: string, language: 'en' | 'vi' = 'en') =>
  DICTIONARIES[language].team.addedLine.replace('{{by}}', by).replace('{{day}}', day);
/** The same where the adder is gone: the day alone. */
const addedOn = (day: string, language: 'en' | 'vi' = 'en') =>
  DICTIONARIES[language].team.addedOn.replace('{{day}}', day);

const words = DICTIONARIES.en;
const open = (options: Parameters<typeof openApp>[1] = {}) =>
  openApp('/operator/operators', { operator: true, ...options });

/** The rows of the list, as their cells' texts (the last cell holds the acts). */
const rows = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((row) =>
      within(row)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    );
const rowOf = (name: string) =>
  screen.getAllByRole('row').find((row) => within(row).queryByText(name) !== null)!;

describe('the operators of the console', () => {
  it('lists everyone who may sign in, the last added first: name with who added them and when, passkeys, last sign-in, state as a tag; the reader tagged “you”', async () => {
    const { api } = open();

    expect(
      await screen.findByRole('heading', { level: 2, name: words.nav.operators }),
    ).toBeTruthy();
    await screen.findAllByRole('row');
    expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      words.team.colName,
      words.team.colPasskeys,
      words.team.colSignedIn,
      words.team.colState,
      staffActs,
    ]);
    expect(rows().map((cells) => cells.slice(0, 4))).toEqual([
      [
        'Lan Anh' + added('operator', '29 Oct 2026'),
        '0',
        words.team.notSignedIn,
        words.team.invited,
      ],
      ['Minh Quân' + addedOn('12 Oct 2026'), '1', '27 Oct 2026', ''],
      [`operator${words.team.you}` + addedOn('5 Oct 2026'), '2', '30 Oct 2026', ''],
    ]);
    // “You” and an invited one's state are tags, no brackets; a working one has no state.
    expect(screen.getAllByText(words.team.you)).toHaveLength(1);
    expect(api.listOperators).toHaveBeenCalledOnce();
    // no client’s data is read for this page
    expect(api.listClients).not.toHaveBeenCalled();
  });

  it('on a phone the title row holds the title and its add, with the short word, on its own row', async () => {
    atWidth('phone');
    open();

    expect(
      await screen.findByRole('heading', { level: 2, name: words.nav.operators }),
    ).toBeTruthy();
    const add = screen.getByRole('link', { name: words.team.add });
    expect(add.getAttribute('href')).toBe('/operator/operators/new');
    expect(add.textContent).toBe(words.common.addShort);
    expect(screen.getAllByRole('link', { name: words.team.add })).toHaveLength(1);
  });

  it('below 1200 the passkeys and the last sign-in stand in each row’s own line, after who added them and when; from 1200 they stay the table’s two columns and the line is not drawn', async () => {
    const line = (by: string | null, day: string, n: number, last?: string) =>
      [
        by === null ? addedOn(day) : added(by, day),
        `${words.team.colPasskeys}: ${n}`,
        ...(last === undefined ? [] : [`${words.team.colSignedIn}: ${last}`]),
      ].join(' · ');
    for (const width of ['rows', 'phone'] as const) {
      atWidth(width);
      const drawn = open();
      // someone never seen says no last sign-in, and each part is kept on one line
      const unseen = await screen.findByText(line('operator', '29 Oct 2026', 0));
      expect(unseen.textContent).toContain(
        `${words.team.colPasskeys}:\u00a00`.replaceAll(' ', '\u00a0'),
      );
      expect(screen.getByText(line(null, '12 Oct 2026', 1, '27 Oct 2026'))).toBeTruthy();
      expect(screen.getByText(line(null, '5 Oct 2026', 2, '30 Oct 2026'))).toBeTruthy();
      drawn.unmount();
    }

    atWidth('wide');
    open();
    await screen.findAllByRole('row');
    expect(screen.queryByText(new RegExp(`${words.team.colPasskeys}: \\d`))).toBeNull();
  });

  it('lets a part too long for a phone’s row wrap, a long name’s, and keeps the others whole', async () => {
    atWidth('phone');
    const by = 'Nguyễn Thị Minh Khai Phương';
    open({
      override: (spied, original) => {
        spied.listOperators.mockImplementation(async () =>
          (await original.listOperators()).map((one) =>
            one.addedBy === null ? one : { ...one, addedBy: by },
          ),
        );
      },
    });

    const [line] = await screen.findAllByText(new RegExp(by));
    expect(line?.textContent).toContain(`Added by ${by}`);
    expect(line?.textContent).toContain(`${words.team.colPasskeys}:\u00a0`);
  });

  it('says it in Vietnamese, the days as the day first', async () => {
    open({ language: 'vi' });

    expect(
      await screen.findByRole('heading', { level: 2, name: wordsVi.nav.operators }),
    ).toBeTruthy();
    await screen.findAllByRole('row');
    expect(rows()[0]?.slice(0, 4)).toEqual([
      'Lan Anh' + added('operator', '29/10/2026', 'vi'),
      '0',
      wordsVi.team.notSignedIn,
      wordsVi.team.invited,
    ]);
    expect(rows()[2]?.[0]).toBe(`operator${wordsVi.team.you}` + addedOn('05/10/2026', 'vi'));
  });

  it('a new link is offered to one invited as the row’s quick act, to one who has joined (a lost passkey) in the menu above the delete, never to the reader; each one’s delete waits in the menu, in the danger tone, the reader’s menu leading to their passkeys', async () => {
    open();
    await screen.findAllByRole('row');

    expect(within(rowOf('Lan Anh')).getByRole('button', { name: words.team.newLink })).toBeTruthy();
    expect(
      within(rowOf('Minh Quân')).queryByRole('button', { name: words.team.newLink }),
    ).toBeNull();
    expect(
      within(rowOf(`operator`)).queryByRole('button', { name: words.team.newLink }),
    ).toBeNull();
    // an invited one's delete is their one other act: its own press; the joined one's waits in "⋯"
    expect(within(rowOf('Lan Anh')).getByRole('button', { name: words.team.delete })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: words.team.delete })).toHaveLength(1);

    await userEvent.click(within(rowOf('Minh Quân')).getByRole('button', { name: moreActs }));
    const items = (await screen.findAllByRole('menuitem')).map((one) => one.textContent);
    expect(items).toEqual([words.team.replaceLink, words.team.delete]);
    await userEvent.click(await screen.findByRole('menuitem', { name: words.team.delete }));
    expect(
      await screen.findByRole('heading', {
        level: 2,
        name: words.team.deleteTitle.replace('{{name}}', 'Minh Quân'),
      }),
    ).toBeTruthy();
  });

  it('a colleague removed with the reader’s passkey leaves the list, read again', async () => {
    const { api } = open();
    await screen.findAllByRole('row');
    const ask = () =>
      userEvent.click(within(rowOf('Lan Anh')).getByRole('button', { name: words.team.delete }));
    await ask();
    await userEvent.click(await screen.findByRole('button', { name: words.parts.cancel }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.deleteOperator).not.toHaveBeenCalled();
    await ask();

    await userEvent.click(await screen.findByRole('button', { name: words.team.deleteMake }));

    await waitFor(() => expect(screen.queryByText('Lan Anh')).toBeNull());
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('Minh Quân')).toBeTruthy();
    expect(api.deleteOperator).toHaveBeenCalledOnce();
    expect(api.listOperators).toHaveBeenCalledTimes(2);
  });

  it('the new link of one invited opens its confirm over the list', async () => {
    open();
    await screen.findAllByRole('row');
    await userEvent.click(
      within(rowOf('Lan Anh')).getByRole('button', { name: words.team.newLink }),
    );
    expect(
      await screen.findByRole('heading', {
        level: 2,
        name: words.team.linkTitle.replace('{{name}}', 'Lan Anh'),
      }),
    ).toBeTruthy();
  });

  it('the new link of one who has joined, from the menu, opens its confirm for a lost passkey', async () => {
    open();
    await screen.findAllByRole('row');
    await userEvent.click(within(rowOf('Minh Quân')).getByRole('button', { name: moreActs }));
    await userEvent.click(await screen.findByRole('menuitem', { name: words.team.replaceLink }));
    expect(
      await screen.findByRole('heading', {
        level: 2,
        name: words.team.replaceTitle.replace('{{name}}', 'Minh Quân'),
      }),
    ).toBeTruthy();
  });

  it('the reader’s own menu leads to their passkeys', async () => {
    open();
    await screen.findAllByRole('row');
    await userEvent.click(
      within(rowOf('operator')).getByRole('button', { name: words.passkey.menu }),
    );
    expect(
      await screen.findByRole('heading', { level: 2, name: words.passkey.title }),
    ).toBeTruthy();
  });

  it('the menu’s Operators opens it, and Add an operator leads to the create page', async () => {
    openApp('/operator/clients', { operator: true });
    await userEvent.click(
      within((await screen.findAllByRole('navigation', { name: words.nav.menu }))[0]).getByRole(
        'link',
        {
          name: words.nav.operators,
        },
      ),
    );

    expect(await screen.findByText('Minh Quân')).toBeTruthy();
    await userEvent.click(screen.getByRole('link', { name: words.team.add }));
    expect(
      await screen.findByRole('heading', { level: 2, name: words.team.newTitle }),
    ).toBeTruthy();
  });

  it('a list that cannot be loaded offers another try', async () => {
    open({ cue: 'listOperators:503' });

    expect((await screen.findByRole('alert')).textContent).toBe(words.common.loadFailed);
    await userEvent.click(screen.getByRole('button', { name: words.common.retry }));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    expect(await screen.findByText('Minh Quân')).toBeTruthy();
  });

  it('a 401 on the list opens the sign-in prompt over the page', async () => {
    open({ cue: 'listOperators:401' });

    expect(await screen.findByRole('dialog', { name: words.passkey.endedTitle })).toBeTruthy();
  });
});
