import { employeesOf } from '../../../tests/staff';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { openApp, person } from '../../../tests/open';
import { atWidth } from '../../../tests/width';
import { unhurried } from '../../../tests/taps';
import { actsOf } from '../../staffActs';
import { DICTIONARIES } from '../../i18n';

// a test presses faster than a hand: a foot's or a bar's second tap is held off
beforeEach(unhurried);

const words = DICTIONARIES.en;
const user = userEvent.setup({ delay: null });
const open = (code: string, options: Parameters<typeof openApp>[1] = {}) =>
  openApp(`/staff/${person(code).id}`, options);
const zone = async () =>
  (await screen.findByRole('heading', { level: 3, name: words.parts.dangerZone })).closest(
    'section',
  ) as HTMLElement;

/** "⋯" of the head's row, opened: from 768 several dangerous acts all stand in it, red. */
const menu = async () => {
  await user.click(await screen.findByRole('button', { name: words.person.moreActs }));
  return within(await screen.findByRole('menu'));
};
const titled = (name: string) => screen.findByRole('heading', { level: 2, name });
const lock = () => screen.queryByRole('button', { name: words.person.switchOff });

/** A phone's zone is folded: its acts are there once its title is pressed. */
const unfolded = async () => {
  const card = await zone();
  await user.click(within(card).getByRole('button', { name: words.parts.dangerZone }));
  await within(card).findByRole('button', { name: words.person.switchOff });
  return within(card);
};

describe('the danger zone on a person’s page', () => {
  it('on a phone the root sees the card on the profile tab, with the lock row named and worded as the old app draws it', async () => {
    atWidth('phone');
    open('EMP-0006');
    await titled('Đặng Hoài Nam');

    const card = await unfolded();
    expect(card.getByText(words.person.switchOff)).toBeTruthy();
    expect(card.getByText(words.person.lockLine)).toBeTruthy();
    expect(card.getByRole('button', { name: words.person.switchOff })).toBeTruthy();
  });

  it('from 768 the root’s lock and delete stand in "⋯", with no zone and neither on the row', async () => {
    open('EMP-0006');
    await titled('Đặng Hoài Nam');

    expect(screen.queryByRole('heading', { name: words.parts.dangerZone })).toBeNull();
    expect(lock()).toBeNull();
    const held = await menu();
    expect(held.getByRole('menuitem', { name: words.person.switchOff })).toBeTruthy();
    expect(held.getByRole('menuitem', { name: words.person.delete })).toBeTruthy();
  });

  it('a person allowed to lock but not the root has the lock on the row, alone', async () => {
    open('EMP-0006', { as: 'EMP-0001' });
    await titled('Đặng Hoài Nam');

    expect(lock()).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.person.delete })).toBeNull();
  });

  it('a person who may not lock sees no act that takes away, at a phone and from 768', async () => {
    for (const width of ['phone', 'wide'] as const) {
      atWidth(width);
      const drawn = open('EMP-0006', { as: 'EMP-0004' });
      await titled('Đặng Hoài Nam');

      expect(screen.queryByRole('heading', { name: words.parts.dangerZone })).toBeNull();
      expect(lock()).toBeNull();
      expect(screen.queryByRole('button', { name: words.person.delete })).toBeNull();
      expect(screen.queryByRole('button', { name: words.person.moreActs })).toBeNull();
      drawn.unmount();
    }
  });

  it('on a phone is drawn on the profile tab alone, and is hidden while the details are edited', async () => {
    atWidth('phone');
    open('EMP-0006');
    await zone();

    await user.click(screen.getByRole('tab', { name: words.person.tab.signIn }));
    expect(screen.queryByRole('heading', { name: words.parts.dangerZone })).toBeNull();
    await user.click(screen.getByRole('tab', { name: words.person.tab.profile }));
    await zone();
    await user.click(screen.getByRole('button', { name: words.person.edit }));
    expect(screen.queryByRole('heading', { name: words.parts.dangerZone })).toBeNull();
  });

  it('from 768 is out of reach while the details are edited', async () => {
    open('EMP-0006', { as: 'EMP-0001' });
    await titled('Đặng Hoài Nam');

    await user.click(screen.getByRole('button', { name: words.person.edit }));
    expect(screen.queryByRole('heading', { name: words.parts.dangerZone })).toBeNull();
    expect(lock()).toBeNull();
  });

  it('is the last card of the tab on a phone, as of the right column', async () => {
    atWidth('phone');
    open('EMP-0006');
    const card = await zone();

    const sections = [...document.querySelectorAll('section')];
    expect(sections.at(-1)).toBe(card);
  });

  it('a locked person has no lock and the row offers to unlock; the root’s delete stands alone on it', async () => {
    open('EMP-0008');
    await titled('Hoàng Gia Huy');

    expect(lock()).toBeNull();
    expect(screen.getByRole('button', { name: words.person.delete })).toBeTruthy();
    expect(screen.getByRole('button', { name: words.person.switchOn })).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.person.moreActs })).toBeNull();
  });

  it('a person allowed to lock, viewing a locked person, has nothing that takes away and the row offers to unlock', async () => {
    open('EMP-0008', { as: 'EMP-0001' });
    await titled('Hoàng Gia Huy');

    expect(screen.queryByRole('heading', { name: words.parts.dangerZone })).toBeNull();
    expect(screen.queryByRole('button', { name: words.person.delete })).toBeNull();
    expect(screen.getByRole('button', { name: words.person.switchOn })).toBeTruthy();
  });

  it('the lock in "⋯" opens the confirm, worded as a lock', async () => {
    open('EMP-0006');
    await titled('Đặng Hoài Nam');

    await user.click((await menu()).getByRole('menuitem', { name: words.person.switchOff }));

    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByText(new RegExp(words.person.switchOffTitle))).toBeTruthy();
    expect(dialog.getByRole('button', { name: words.person.switchOffConfirm })).toBeTruthy();
  });
});

describe('the acts on a person’s page are the ones `actsOf` gives', () => {
  it('for the root on a person working and on a locked one, for somebody without the right and for the company’s owner', async () => {
    atWidth('phone');
    const fields = { qr: true, email: true } as Parameters<typeof actsOf>[2];
    const cases: [string, string | undefined, boolean][] = [
      ['EMP-0006', undefined, false],
      ['EMP-0008', undefined, false],
      ['EMP-0006', 'EMP-0004', false],
      ['EMP-0001', undefined, true],
    ];
    for (const [code, as, owner] of cases) {
      document.body.innerHTML = '';
      const options = { as, ...(owner ? { empty: true, noStaff: true } : {}) };
      let path = `/staff/${person(code).id}`;
      if (owner) {
        const first = openApp('/staff', options);
        path = `/staff/${(await employeesOf(first.api))[0].id}`;
        document.body.innerHTML = '';
      }
      const drawn = openApp(path, options);
      await screen.findByRole('heading', { level: 2 });
      const me = (await drawn.api.me()).user;
      const employee = (await employeesOf(drawn.api)).find((one) => one.id === path.slice(7))!;
      const may = actsOf(me, employee, fields);
      const shown = [
        [words.person.openPassword, may.password],
        [words.person.openQr, may.qr],
        [words.invite.act, may.qr],
        [words.person.switchOn, may.switch && employee.archived],
      ] as const;
      for (const [label, expected] of shown) {
        const found = screen.queryByRole('button', { name: label }) !== null;
        expect(found, `${code} as ${as ?? 'root'}: ${label}`).toBe(expected);
      }
    }
  });
});
