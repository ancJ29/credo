import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { staffConfig } from '@credo/shared';
import { changePeople, changeSetup, openApp, person } from '../../../tests/open';
import { atWidth } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.en;
const user = userEvent.setup({ delay: null });
const at = (code: string) => `/staff/${person(code).id}`;
const heading = (code: string) =>
  screen.findByRole('heading', { level: 2, name: person(code).name });
/** The names of the acts block under the header, in the order they stand. */
const acts = async (code: string) => {
  const title = await heading(code);
  const grid = document.querySelector('.mantine-SimpleGrid-root') as HTMLElement;
  expect(grid, `the acts' grid, under ${title.textContent}`).not.toBeNull();
  return [...grid.querySelectorAll('button, a')].map((act) => act.textContent);
};
const basic = () => screen.queryByRole('heading', { level: 3, name: words.person.basic });

describe('a person’s page on a phone', () => {
  it('the root, QR sign-in on, number on file: the sign-in acts first, then the call, and the main act last; no “…” menu', async () => {
    atWidth('phone');
    openApp(at('EMP-0002'), { signIns: true });

    expect(await acts('EMP-0002')).toEqual([
      words.person.openQr,
      words.person.openPassword,
      words.staff.call,
      words.person.edit,
    ]);
    expect(screen.queryByRole('button', { name: words.person.moreActs })).toBeNull();
    expect(screen.getByRole('link', { name: words.staff.call }).getAttribute('href')).toBe(
      'tel:0903111002',
    );

    await user.click(screen.getByRole('button', { name: words.person.openQr }));
    expect(await screen.findByRole('dialog', { name: words.person.qrTitle })).toBeTruthy();
  });

  it('the header line keeps the code, the department and the position, not the number the call act carries', async () => {
    atWidth('phone');
    openApp(at('EMP-0002'));
    const title = await heading('EMP-0002');

    const line = title.parentElement!.parentElement!.textContent ?? '';
    expect(line).toContain(person('EMP-0002').code);
    expect(line).not.toContain('0903 111 002');
  });

  it('with QR sign-in off the QR act is not drawn', async () => {
    atWidth('phone');
    openApp(at('EMP-0002'), {
      override: (api, original) =>
        changeSetup(api, original, (setup) => ({
          ...setup,
          fields: { ...staffConfig(setup).fields, qr: false },
        })),
    });

    expect(await acts('EMP-0002')).toEqual([
      words.person.openPassword,
      words.staff.call,
      words.person.edit,
    ]);
  });

  it('with no number on file there is no call act', async () => {
    atWidth('phone');
    openApp(at('EMP-0002'), {
      override: (api, original) =>
        changePeople(api, original, (employee) => ({
          ...employee,
          extra: { ...employee.extra, phone: undefined },
        })),
    });

    expect(await acts('EMP-0002')).toEqual([
      words.person.openQr,
      words.person.openPassword,
      words.person.edit,
    ]);
    expect(screen.queryByRole('link', { name: words.staff.call })).toBeNull();
  });

  it('someone with the right to edit staff, not the root, has the call and the edit', async () => {
    atWidth('phone');
    openApp(at('EMP-0006'), { as: 'EMP-0001' });

    expect(await acts('EMP-0006')).toEqual([words.staff.call, words.person.edit]);
  });

  it('someone who may only view staff has the call alone', async () => {
    atWidth('phone');
    openApp(at('EMP-0006'), { as: 'EMP-0004' });

    expect(await acts('EMP-0006')).toEqual([words.staff.call]);
  });

  it('a locked person, seen by whoever may unlock, has the unlock on a whole row and the call', async () => {
    atWidth('phone');
    openApp(at('EMP-0008'));

    expect(await acts('EMP-0008')).toEqual([words.person.switchOn, words.staff.call]);
    const unlock = screen.getByRole('button', { name: words.person.switchOn });
    expect(unlock.parentElement!.getAttribute('style') ?? '').toContain('grid-column');

    await user.click(unlock);
    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByText(
        words.person.switchOnTitle.replace('{{name}}', person('EMP-0008').name),
      ),
    ).toBeTruthy();
  });

  it('while reading, the basic card is not drawn; while editing, the acts are one row to stop and the basic card comes first as boxes', async () => {
    atWidth('phone');
    openApp(at('EMP-0002'));
    await heading('EMP-0002');
    expect(
      await screen.findByRole('heading', { level: 3, name: words.person.contacts }),
    ).toBeTruthy();
    expect(basic()).toBeNull();

    await user.click(screen.getByRole('button', { name: words.person.edit }));

    expect(await acts('EMP-0002')).toEqual([words.person.stopEdit]);
    const cards = screen.getAllByRole('heading', { level: 3 }).map((one) => one.textContent);
    expect(cards[0]).toBe(words.person.basic);
    expect(screen.getByLabelText(new RegExp(words.person.name))).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.person.stopEdit }));
    expect(basic()).toBeNull();
  });

  it('the code’s change is under the sign-in name, in the sign-in tab, for the root', async () => {
    atWidth('phone');
    openApp(at('EMP-0002'));
    await heading('EMP-0002');
    await user.click(screen.getByRole('tab', { name: words.person.tab.signIn }));

    await user.click(await screen.findByRole('button', { name: words.person.openCode }));
    expect(await screen.findByRole('dialog')).toBeTruthy();
  });

  it('the code’s change is not offered on a phone to someone who is not the root', async () => {
    atWidth('phone');
    openApp(at('EMP-0006'), { as: 'EMP-0001' });
    await heading('EMP-0006');
    await user.click(screen.getByRole('tab', { name: words.person.tab.signIn }));

    await screen.findByText(words.person.signInName);
    expect(screen.queryByRole('button', { name: words.person.openCode })).toBeNull();
  });

  it('the lock’s confirm is a bottom sheet over the page', async () => {
    atWidth('phone');
    openApp(at('EMP-0006'));
    await heading('EMP-0006');

    await user.click(await screen.findByRole('button', { name: words.person.switchOff }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog.closest('.mantine-Drawer-content')).not.toBeNull();
  });

  it('the passkeys’ confirm is a bottom sheet over the page', async () => {
    atWidth('phone');
    openApp(at('EMP-0001'));
    await heading('EMP-0001');
    await user.click(screen.getByRole('tab', { name: words.person.tab.signIn }));

    await user.click(await screen.findByRole('button', { name: words.person.passkeysRemoveAll }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog.closest('.mantine-Drawer-content')).not.toBeNull();
  });

  it('at 768 and up the header keeps its acts and the “…” menu, and the basic card is drawn', async () => {
    openApp(at('EMP-0002'));
    await heading('EMP-0002');

    expect(screen.getByRole('button', { name: words.person.openPassword })).toBeTruthy();
    expect(screen.getByRole('button', { name: words.person.moreActs })).toBeTruthy();
    expect(basic()).not.toBeNull();
  });
});
