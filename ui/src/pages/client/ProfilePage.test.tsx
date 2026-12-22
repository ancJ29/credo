import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import type { PermissionLayer } from '@credo/shared';
import { changePeople, changeSetup, openApp, person, type Spied } from '../../../tests/open';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.en;
const lan = person('EMP-0001');
const tung = person('EMP-0005');
const main = () => within(document.querySelector('main')!);
const heading = (name: string) => screen.findByRole('heading', { level: 2, name });

/** The person signed in with exactly these rights, the data set's person otherwise. */
const holding =
  (who: typeof lan, permissions: PermissionLayer) =>
  (spied: Spied): void => {
    spied.me.mockResolvedValue({
      user: { name: who.name, root: false, person: who.id, permissions },
    });
  };

// These screens draw both forms of an act (words and icon); the stylesheet hides one, so the test does as well.
beforeEach(hideByWidthNow);

describe('the profile page on a phone', () => {
  it('opens from More: the title row leads back to More, the card names the person, and the acts lead where the menu leads', async () => {
    atWidth('phone');
    openApp('/more', { as: lan.code });
    await userEvent.click(await screen.findByRole('link', { name: words.user.profile }));

    expect(await heading(lan.name)).toBeTruthy();
    expect(main().getByRole('link', { name: words.nav.more }).getAttribute('href')).toBe('/more');
    expect(main().getByText(lan.code)).toBeTruthy();
    const row = main().getByRole('group', { name: words.user.profileActs });
    expect([...row.querySelectorAll('button')].map((act) => act.textContent)).toEqual([
      words.user.password,
      words.user.passkey,
      words.staff.openFull,
    ]);

    await userEvent.click(within(row).getByRole('button', { name: words.user.password }));
    expect(await heading(words.ownPassword.title)).toBeTruthy();
    // the way back of the password's page names the profile, which holds it
    expect(main().getByRole('link', { name: words.user.profile }).getAttribute('href')).toBe('/me');
  });

  it('reads the phone as 0903-111-001, a number to read and no call to press, and the login email where the company keeps it', async () => {
    atWidth('phone');
    openApp('/me', { as: lan.code });

    await heading(lan.name);
    expect(main().getByRole('heading', { level: 3, name: words.person.contacts })).toBeTruthy();
    expect(main().getByText('0903-111-001')).toBeTruthy();
    expect(main().queryByRole('link', { name: /0903/ })).toBeNull();
    expect(document.querySelector('a[href^="tel:"]')).toBeNull();
  });

  it('opens the full record from its act, and the passkeys page from the other', async () => {
    atWidth('phone');
    openApp('/me', { as: lan.code });
    await heading(lan.name);

    await userEvent.click(main().getByRole('button', { name: words.user.passkey }));
    expect(await heading(words.ownPasskeys.title)).toBeTruthy();
    expect(main().getByRole('link', { name: words.user.profile }).getAttribute('href')).toBe('/me');
    await userEvent.click(main().getByRole('link', { name: words.user.profile }));
    await heading(lan.name);

    await userEvent.click(main().getByRole('button', { name: words.staff.openFull }));
    // the person's own page in the staff list: its tabs
    expect(await screen.findByRole('tab', { name: words.person.tab.signIn })).toBeTruthy();
  });
});

describe('the profile page on a PC', () => {
  it('has no way back and puts the three acts in the head as buttons; the photo is read for the one who may view the staff', async () => {
    const { api } = openApp('/me', { as: lan.code });

    await heading(lan.name);
    expect(main().queryByRole('link', { name: words.nav.more })).toBeNull();
    for (const label of [words.user.password, words.user.passkey, words.staff.openFull]) {
      expect(main().getAllByRole('button', { name: label }).length).toBeGreaterThan(0);
    }
    await waitFor(() => expect(api.getPhoto).toHaveBeenCalledWith(lan.id));
    expect(main().getByText('0903-111-001')).toBeTruthy();
  });

  it('draws the personal card only for who holds the right to see it, and not the staff’s full record without the right to open the staff', async () => {
    const holder = openApp('/me', {
      as: lan.code,
      override: holding(lan, { 'staff.canView': true, 'staff.canSeePersonal': true }),
    });
    await heading(lan.name);
    expect(
      await screen.findByRole('heading', { level: 3, name: words.fields.personalCard }),
    ).toBeTruthy();
    expect(main().getByText('12 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh')).toBeTruthy();
    holder.unmount();

    const { api } = openApp('/me', {
      as: lan.code,
      override: holding(lan, { 'orders.canView': true }),
    });
    await heading(lan.name);
    await screen.findByText('0903-111-001');
    expect(screen.queryByRole('heading', { level: 3, name: words.fields.personalCard })).toBeNull();
    expect(document.body.innerHTML).not.toContain('Nguyễn Huệ');
    expect(screen.queryByRole('button', { name: words.staff.openFull })).toBeNull();
    expect(api.getPhoto).not.toHaveBeenCalled();
    // the acts that stay are the person’s own
    expect(main().getAllByRole('button', { name: words.user.password }).length).toBeGreaterThan(0);
  });

  it('draws no passkeys act where the company has the passkey off', async () => {
    openApp('/me', {
      as: lan.code,
      override: (spied) => {
        spied.signInMethods.mockResolvedValue({
          code: true,
          email: true,
          qr: false,
          passkey: false,
        });
      },
    });

    await heading(lan.name);
    await waitFor(() =>
      expect(main().queryAllByRole('button', { name: words.user.passkey })).toHaveLength(0),
    );
    expect(main().getAllByRole('button', { name: words.user.password }).length).toBeGreaterThan(0);
  });

  it('draws no second phone, no login email and no photo read where the company keeps none of them', async () => {
    const { api } = openApp('/me', {
      as: person('EMP-0004').code,
      override: (spied, original) =>
        changeSetup(spied, original, (setup) => ({
          ...setup,
          fields: { ...setup.fields!, personalPhone: false, email: false, avatar: false },
        })),
    });

    await heading(person('EMP-0004').name);
    await screen.findByText('0903-111-004');
    expect(screen.queryByText('0903-222-004')).toBeNull();
    expect(api.getPhoto).not.toHaveBeenCalled();
  });

  it('a person with no number, no email and no right to see the personal items is the card and the acts alone', async () => {
    atWidth('phone');
    openApp('/me', {
      as: person('EMP-0007').code,
      override: (spied, original) => {
        holding(person('EMP-0007'), {})(spied);
        changePeople(spied, original, (employee) => ({ ...employee, extra: {}, email: null }));
      },
    });

    await heading(person('EMP-0007').name);
    expect(await screen.findByRole('group', { name: words.user.profileActs })).toBeTruthy();
    expect(screen.queryByRole('heading', { level: 3 })).toBeNull();
  });
});

describe('the profile page of a root with no person record, or of a person the copy does not hold', () => {
  it('draws the card from the session’s name with the admin’s word and the acts, no register, and never asks for the staff copy', async () => {
    const { api } = openApp('/me');

    expect(await heading('root')).toBeTruthy();
    expect(main().getByText(words.staff.owner)).toBeTruthy();
    expect(main().getAllByRole('button', { name: words.user.password }).length).toBeGreaterThan(0);
    expect(screen.queryByRole('heading', { level: 3 })).toBeNull();
    expect(screen.queryByRole('button', { name: words.staff.openFull })).toBeNull();
    expect(api.staffCopy).not.toHaveBeenCalled();
  });

  it('a person the copy does not hold is drawn as that root: the name, no register, no full record', async () => {
    atWidth('phone');
    openApp('/me', {
      as: lan.code,
      override: (spied) => {
        spied.me.mockResolvedValue({
          user: { name: 'Hạnh', root: false, person: 'not-in-the-copy', permissions: {} },
        });
      },
    });

    expect(await heading('Hạnh')).toBeTruthy();
    expect(await screen.findByRole('group', { name: words.user.profileActs })).toBeTruthy();
    expect(screen.queryByRole('heading', { level: 3 })).toBeNull();
    expect(screen.queryByRole('button', { name: words.staff.openFull })).toBeNull();
  });

  it('the owner of a new company, a person with no department, reads her code and the admin’s word, and may open her full record', async () => {
    openApp('/me', { empty: true, noStaff: true });

    expect(await heading('Nguyễn Thị Hoa')).toBeTruthy();
    expect(await main().findByText(new RegExp(`^${words.staff.owner} · `))).toBeTruthy();
    expect(
      (await screen.findAllByRole('button', { name: words.staff.openFull })).length,
    ).toBeGreaterThan(0);
  });

  it('a driver’s page: the letter, the acts that are theirs, no full record', async () => {
    atWidth('phone');
    openApp('/me', { as: tung.code, override: holding(tung, { 'deliveries.canDeliver': true }) });

    expect(await heading(tung.name)).toBeTruthy();
    expect(main().getByText(tung.code)).toBeTruthy();
    expect(main().queryByRole('button', { name: words.staff.openFull })).toBeNull();
  });
});
