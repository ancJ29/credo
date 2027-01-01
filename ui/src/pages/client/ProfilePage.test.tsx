import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import type { OwnLine, PermissionLayer } from '@credo/shared';
import {
  changeCopy,
  changePeople,
  changeSetup,
  openApp,
  person,
  type Spied,
} from '../../../tests/open';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { ApiError } from '../../api';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.en;
const lan = person('EMP-0001');
const tung = person('EMP-0005');
const main = () => within(document.querySelector('main')!);
const cards = () => screen.queryAllByRole('heading', { level: 3 }).map((card) => card.textContent);
/** On a phone each section is a fold whose heading also holds its grey line: the titles, each read from its start. */
const foldTitles = (titles: string[]) =>
  expect(cards().map((card, at) => card?.startsWith(titles[at] ?? '\0'))).toEqual(
    titles.map(() => true),
  );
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
    expect((await main().findAllByText(lan.code)).length).toBeGreaterThan(0);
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

  it('reads the phone as 0903-111-001, a number to read and no call to press, in the basic information, and the sign-in after it, then the acts', async () => {
    atWidth('phone');
    openApp('/me', { as: lan.code });

    await heading(lan.name);
    expect(
      await main().findByRole('heading', { level: 3, name: /^Basic information/ }),
    ).toBeTruthy();
    await screen.findByText(words.person.passkeysCount);
    foldTitles([
      words.person.basic,
      words.person.tab.signIn,
      words.fields.personalCard,
      words.user.recent,
    ]);
    // the folds are closed, the acts' one opening on its press
    const recent = main().getByRole('button', { name: new RegExp(`^${words.user.recent}`) });
    expect(recent.getAttribute('aria-expanded')).toBe('false');
    await userEvent.click(recent);
    expect(recent.getAttribute('aria-expanded')).toBe('true');
    expect(main().getAllByText('0903-111-001')[0]).toBeTruthy();
    expect(main().queryByRole('link', { name: /0903/ })).toBeNull();
    expect(document.querySelector('a[href^="tel:"]')).toBeNull();
  });

  it('names the filled personal fields in the folded section’s grey line, and no value', async () => {
    atWidth('phone');
    openApp('/me', {
      as: lan.code,
      override: holding(lan, { 'staff.canView': true, 'staff.canSeePersonal': true }),
    });
    await heading(lan.name);

    const line = (
      await screen.findByRole('heading', {
        level: 3,
        name: new RegExp(`^${words.fields.personalCard}`),
      })
    ).textContent;
    expect(line).toContain(words.fields.idCard);
    expect(line).not.toContain(words.fields.licenceNumber);
    expect(line).not.toContain('000100000001');
  });

  it('opens the full record from its act, and the passkeys page from the other', async () => {
    atWidth('phone');
    openApp('/me', { as: lan.code });
    await heading(lan.name);

    await userEvent.click(await main().findByRole('button', { name: words.user.passkey }));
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
  it('has no way back and puts the three acts in the head as buttons; the own photo is read, whatever the rights', async () => {
    const { api } = openApp('/me', { as: lan.code });

    await heading(lan.name);
    expect(main().queryByRole('link', { name: words.nav.more })).toBeNull();
    for (const label of [words.user.password, words.user.passkey, words.staff.openFull]) {
      expect((await main().findAllByRole('button', { name: label })).length).toBeGreaterThan(0);
    }
    await waitFor(() => expect(api.ownPhoto).toHaveBeenCalled());
    expect(api.getPhoto).not.toHaveBeenCalled();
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
    // the own photo is read with no right at all to view the staff; the staff's photo route never is
    await waitFor(() => expect(api.ownPhoto).toHaveBeenCalled());
    expect(api.getPhoto).not.toHaveBeenCalled();
    // the acts that stay are the person’s own
    expect(main().getAllByRole('button', { name: words.user.password }).length).toBeGreaterThan(0);
  });

  it('draws the QR code act for the root where the company has the QR sign-in on, and opens its window', async () => {
    atWidth('phone');
    openApp('/me');

    await userEvent.click(await screen.findByRole('button', { name: words.user.qr }));

    const window = await screen.findByRole('dialog', { name: new RegExp(words.person.qrTitle) });
    expect(within(window).getByRole('button', { name: words.user.qrMake })).toBeTruthy();
    await userEvent.click(within(window).getByRole('button', { name: words.parts.cancel }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it.each([
    ['for a person who is not the root', { as: lan.code }],
    [
      'where the company has the QR sign-in off',
      {
        override: (spied: Spied, original: Spied) =>
          changeSetup(spied, original, (setup) => ({
            ...setup,
            fields: { ...setup.fields!, qr: false },
          })),
      },
    ],
    [
      'for a root who holds no password',
      {
        override: (spied: Spied) => {
          spied.ownPassword.mockResolvedValue({ held: false, setAt: null });
        },
      },
    ],
  ])('draws no QR code act %s', async (_, options) => {
    atWidth('phone');
    openApp('/me', options as Parameters<typeof openApp>[1]);

    // the acts are drawn once the password's read has answered
    await screen.findByText(words.person.passkeysCount);
    await waitFor(() => expect(screen.queryByRole('button', { name: words.user.qr })).toBeNull());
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
    expect(api.ownPhoto).not.toHaveBeenCalled();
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
    foldTitles([words.person.tab.signIn, words.user.recent]);
  });
});

describe('the profile page of a root with no person record, or of a person the copy does not hold', () => {
  it('draws the card from the session’s name with the admin’s word and the acts, no register, and asks for the staff copy for her acts', async () => {
    const { api } = openApp('/me');

    expect(await heading('root')).toBeTruthy();
    expect(main().getByText(words.staff.owner)).toBeTruthy();
    expect(main().getAllByRole('button', { name: words.user.password }).length).toBeGreaterThan(0);
    expect(cards()).toEqual([words.person.tab.signIn, words.user.recent]);
    expect(screen.queryByRole('button', { name: words.staff.openFull })).toBeNull();
    // the copy is asked for her too: her acts name the people they were done to from it
    await waitFor(() => expect(api.staffCopy).toHaveBeenCalled());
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
    foldTitles([words.person.tab.signIn, words.user.recent]);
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
    expect((await main().findAllByText(tung.code)).length).toBeGreaterThan(0);
    expect(main().queryByRole('button', { name: words.staff.openFull })).toBeNull();
  });
});

describe('the recent activity: the last acts the person did, each a link only where they may open its kind', () => {
  const hung = person('EMP-0002');
  const at = (hours: number) => `2026-12-01T0${hours}:00:00.000Z`;
  const line = (id: string, action: OwnLine['action'], over: Partial<OwnLine> = {}): OwnLine => ({
    id,
    action,
    at: at(Number(id.at(-1))),
    ...over,
  });
  const given =
    (lines: OwnLine[], rights: PermissionLayer = {}) =>
    (spied: Spied) => {
      spied.ownActs.mockResolvedValue({ lines });
      holding(lan, rights)(spied);
    };
  const everything = {
    'staff.canView': true,
    'orders.canView': true,
    'deliveries.canView': true,
    'customers.canView': true,
    'products.canView': true,
  };
  const kinds = [
    line('a1', 'employee.create', { target: hung.id }),
    line('a2', 'order.confirm', { ref: { kind: 'order', id: 'o1', code: 'DH-1' } }),
    line('a3', 'delivery.deliver', { ref: { kind: 'delivery', id: 'd1', code: 'GH-1' } }),
    line('a4', 'reconciliation.close', {
      ref: { kind: 'driverDay', id: 'x1', code: 'TX-1', day: '2026-12-01' },
    }),
    line('a5', 'customer.save', { ref: { kind: 'customer', id: 'c1', code: 'KH-1' } }),
    line('a6', 'product.save', { ref: { kind: 'product', id: 'p1', code: 'SP-1' } }),
    line('a7', 'order.save', { ref: { kind: 'shop', id: 's1', code: 'CH-1' } as never }),
  ];
  const hrefOf = (code: string) => main().getByText(code).closest('a')?.getAttribute('href');

  it('draws the card at the side of the facts on a PC, each act with the page of its record where the person may open that kind, and the person it was done to by name', async () => {
    openApp('/me', { as: lan.code, override: given(kinds, everything) });

    expect(await screen.findByRole('heading', { level: 3, name: words.user.recent })).toBeTruthy();
    expect(await screen.findByText('DH-1')).toBeTruthy();
    expect(
      main()
        .getByRole('link', { name: new RegExp(hung.name) })
        .getAttribute('href'),
    ).toBe(`/staff/${hung.id}`);
    expect(hrefOf('DH-1')).toBe('/orders/o1');
    expect(hrefOf('GH-1')).toBe('/deliveries/d1');
    expect(hrefOf('TX-1')).toBe('/deliveries/2026-12-01/drivers/x1');
    expect(hrefOf('KH-1')).toBe('/customers/c1');
    expect(hrefOf('SP-1')).toBe('/products/p1');
    // a kind a newer release added: its code, no link
    expect(main().getByText('CH-1').closest('a')).toBeNull();
  });

  it('on a phone the history fold says the newest act’s day as its grey line, and a person with no act has the nothing words', async () => {
    atWidth('phone');
    const first = openApp('/me', { as: lan.code, override: given(kinds.slice(0, 3), everything) });
    await heading(lan.name);
    await waitFor(() =>
      expect(
        main().getByRole('button', { name: new RegExp(`^${words.user.recent}`) }).textContent,
      ).toMatch(/(0?1\/12\/2026|1 Dec 2026)$/),
    );
    first.unmount();

    openApp('/me', { as: lan.code, override: given([]) });
    await heading(lan.name);
    await waitFor(() =>
      expect(
        main().getByRole('button', { name: new RegExp(`^${words.user.recent}`) }).textContent,
      ).toBe(`${words.user.recent}${words.person.nothingYet}`),
    );
  });

  it('on a phone the sign-in fold says the password’s day where the company shows neither the code nor the email', async () => {
    atWidth('phone');
    openApp('/me', {
      as: lan.code,
      override: (spied) => {
        spied.signInMethods.mockResolvedValue({
          code: false,
          email: false,
          qr: false,
          passkey: false,
        });
        spied.ownPassword.mockResolvedValue({
          held: true,
          setAt: Date.parse('2026-12-02T09:00:00Z'),
        });
      },
    });
    await heading(lan.name);
    await waitFor(() =>
      expect(
        main().getByRole('button', { name: new RegExp(`^${words.person.tab.signIn}`) }).textContent,
      ).toMatch(/Set on (0?2\/12\/2026|2 Dec 2026)$/),
    );
  });

  it('on a phone each act with a page is one press to it, and its code is no link of its own', async () => {
    atWidth('phone');
    openApp('/me', { as: lan.code, override: given(kinds.slice(1, 2), everything) });

    const row = (await screen.findByText('DH-1')).closest('a');
    expect(row?.getAttribute('href')).toBe('/orders/o1');
    expect(row?.querySelectorAll('a')).toHaveLength(0);
  });

  it('names a record’s code where the person may not open its kind, with no link, and a person with no right to the staff by name alone', async () => {
    openApp('/me', { as: lan.code, override: given(kinds, {}) });

    expect(await screen.findByText('DH-1')).toBeTruthy();
    for (const code of ['DH-1', 'GH-1', 'TX-1', 'KH-1', 'SP-1']) {
      expect(main().getByText(code).closest('a')).toBeNull();
    }
    expect(main().getByText(hung.name).closest('a')).toBeNull();
  });

  it('leads a driver, who opens no office page, to their own delivery', async () => {
    atWidth('rows');
    openApp('/me', {
      as: tung.code,
      override: (spied) => {
        spied.ownActs.mockResolvedValue({ lines: [kinds[2], kinds[3]] });
        holding(tung, { 'deliveries.canDeliver': true })(spied);
      },
    });

    expect(await screen.findByText('GH-1')).toBeTruthy();
    expect(hrefOf('GH-1')).toBe('/my-deliveries/d1');
    expect(main().getByText('TX-1').closest('a')).toBeNull();
  });

  it('offers a driver on a PC no way to the page made for a phone: the delivery’s code, no link', async () => {
    openApp('/me', {
      as: tung.code,
      override: (spied) => {
        spied.ownActs.mockResolvedValue({ lines: [kinds[2]] });
        holding(tung, { 'deliveries.canDeliver': true })(spied);
      },
    });

    expect((await screen.findByText('GH-1')).closest('a')).toBeNull();
  });

  it('says there is nothing yet, while reading says it is loading, and a failed read says so with a press to read again', async () => {
    const { unmount } = openApp('/me', { as: lan.code });
    expect(await screen.findByText(words.history.empty)).toBeTruthy();
    unmount();

    const waiting = openApp('/me', {
      as: lan.code,
      override: (spied) => {
        spied.ownActs.mockReturnValue(new Promise(() => undefined));
      },
    });
    expect(await screen.findByRole('heading', { level: 3, name: words.user.recent })).toBeTruthy();
    expect(main().getByText(words.common.loading)).toBeTruthy();
    waiting.unmount();

    openApp('/me', {
      as: lan.code,
      override: (spied) => {
        spied.ownActs
          .mockRejectedValueOnce(new ApiError(null))
          .mockResolvedValue({ lines: [kinds[0]] });
      },
    });
    expect(await screen.findByText(words.history.failed)).toBeTruthy();
    await userEvent.click(main().getByRole('button', { name: words.common.retry }));
    expect(await screen.findByText(words.history.did.create)).toBeTruthy();
  });

  it('gives the root with no person her own acts, the people named from the copy', async () => {
    const { api } = openApp('/me', {
      override: (spied) => {
        spied.ownActs.mockResolvedValue({
          lines: [
            line('a1', 'employee.password', { target: hung.id }),
            line('a2', 'employee.restore', { target: 'no-one-held' }),
          ],
        });
      },
    });

    expect(await screen.findByText(words.history.did.password)).toBeTruthy();
    expect(await screen.findByText(hung.name)).toBeTruthy();
    // a person the copy lacks: the act alone
    expect(screen.getByText(words.history.did.restore)).toBeTruthy();
    expect(api.ownActs).toHaveBeenCalledOnce();
  });
});

describe('the basic information and the sign-in', () => {
  const ownField = {
    key: 'region',
    label: { vi: 'Khu vực', en: 'Region' },
    kind: 'text' as const,
    options: [],
    inList: true,
  };
  const key = (id: string, over: object = {}) => ({
    id,
    name: null,
    addedAt: 1,
    lastUsedAt: null,
    current: false,
    ...over,
  });
  const methodsOf =
    (over: object = {}) =>
    (spied: Spied) => {
      spied.signInMethods.mockResolvedValue({
        code: true,
        email: true,
        qr: false,
        passkey: true,
        ...over,
      });
    };
  const rowOf = (label: string) => screen.getByText(label).parentElement!;

  it('tells an office person their short name, phones and own field, and how they sign in: the code, the email, the password’s day and the passkeys held', async () => {
    const { api } = openApp('/me', {
      as: lan.code,
      override: (spied, original) => {
        spied.ownPasskeys.mockResolvedValue([key('a'), key('b')]);
        spied.ownPassword.mockResolvedValue({
          held: true,
          setAt: Date.parse('2026-12-02T09:00:00Z'),
        });
        changeCopy(spied, original, (data) => ({
          setup: {
            ...data.setup,
            fields: { ...data.setup.fields!, shortName: true },
            customFields: [ownField],
          },
          people: data.people.map(({ employee, ...doc }) => ({
            ...doc,
            employee: {
              ...employee,
              email: 'lan@minh-phat.example',
              shortName: 'Lan T.',
              extra: { ...employee.extra, region: employee.code === lan.code ? 'Miền Nam' : '' },
            },
          })),
        }));
      },
    });

    await heading(lan.name);
    await screen.findByText('lan@minh-phat.example');
    expect(await screen.findByText(words.person.shortName)).toBeTruthy();
    // the department and the position are said once, in the card, at every width: no row of the register
    expect(screen.queryByText(words.person.department)).toBeNull();
    expect(screen.queryByText(words.person.position)).toBeNull();
    expect(rowOf(words.person.shortName).textContent).toContain('Lan T.');
    expect(rowOf(words.person.phone).textContent).toContain('0903-111-001');
    await screen.findByText('Region');
    expect(rowOf('Region').textContent).toContain('Miền Nam');
    expect(rowOf(words.auth.username).textContent).toContain(lan.code);
    expect(rowOf(words.person.emailTitle).textContent).toContain('lan@minh-phat.example');
    expect(rowOf(words.person.password).textContent).toMatch(
      /^Password(Set on 0?2\/12\/2026|Set on 2 Dec 2026)/,
    );
    expect(await screen.findByText('2')).toBeTruthy();
    expect(api.ownPasskeys).toHaveBeenCalled();
  });

  it('draws an own field only where it holds a value, and no email where the company keeps none or signs in by none', async () => {
    openApp('/me', {
      as: lan.code,
      override: (spied, original) => {
        methodsOf({ email: false })(spied);
        changeSetup(spied, original, (setup) => ({ ...setup, customFields: [ownField] }));
        changePeople(spied, original, (employee) => ({ ...employee, email: 'x@x.example' }));
      },
    });

    await heading(lan.name);
    await screen.findByText(words.person.passkeysCount);
    expect(screen.queryByText('Region')).toBeNull();
    expect(screen.queryByText(words.person.emailTitle)).toBeNull();
  });

  it('tells a driver with no email and no passkey so, in words', async () => {
    openApp('/me', {
      as: tung.code,
      override: (spied) => {
        spied.ownPasskeys.mockResolvedValue([]);
        holding(tung, { 'deliveries.canDeliver': true })(spied);
      },
    });

    expect(await screen.findByText(words.ownPasskeys.none)).toBeTruthy();
    expect(screen.queryByText(words.person.emailTitle)).toBeNull();
  });

  it('has no sign-in name where the company signs in by no code', async () => {
    openApp('/me', { as: lan.code, override: methodsOf({ code: false }) });

    await heading(lan.name);
    await screen.findByText(words.person.password);
    expect(screen.queryByText(words.auth.username)).toBeNull();
  });

  it('asks for no passkeys and draws no count where the company has them off, and none where the read says they are off', async () => {
    const off = openApp('/me', { as: lan.code, override: methodsOf({ passkey: false }) });
    await heading(lan.name);
    await screen.findByText(words.person.password);
    expect(screen.queryByText(words.person.passkeysCount)).toBeNull();
    expect(off.api.ownPasskeys).not.toHaveBeenCalled();
    off.unmount();

    openApp('/me', {
      as: lan.code,
      override: (spied) => {
        spied.ownPasskeys.mockRejectedValue(new ApiError(404));
      },
    });
    await heading(lan.name);
    await screen.findByText(words.person.password);
    expect(screen.queryByText(words.person.passkeysCount)).toBeNull();
  });

  it('draws the page without the passkeys row where their read fails, and without the password row where its read fails', async () => {
    openApp('/me', {
      as: lan.code,
      override: (spied) => {
        spied.ownPasskeys.mockRejectedValue(new ApiError(500));
        spied.ownPassword.mockRejectedValue(new ApiError(500));
      },
    });

    expect(await heading(lan.name)).toBeTruthy();
    expect(await screen.findByText(words.auth.username)).toBeTruthy();
    expect(screen.queryByText(words.person.password)).toBeNull();
    expect(screen.queryByText(words.person.passkeysCount)).toBeNull();
  });

  it('says no password yet where none is held, and only that it is set where the record has no date', async () => {
    const none = openApp('/me', {
      as: lan.code,
      override: (spied) => {
        spied.ownPassword.mockResolvedValue({ held: false, setAt: null });
      },
    });
    expect(await screen.findByText(words.user.passwordNone)).toBeTruthy();
    // no password to give: the act that asks for the current one is not offered
    expect(screen.queryByRole('button', { name: words.user.password })).toBeNull();
    none.unmount();

    openApp('/me', {
      as: lan.code,
      override: (spied) => {
        spied.ownPassword.mockResolvedValue({ held: true, setAt: null });
      },
    });
    expect(await screen.findByText(words.user.passwordHeld)).toBeTruthy();
    expect(screen.getAllByRole('button', { name: words.user.password }).length).toBeGreaterThan(0);
  });

  it('gives the root with no person record a sign-in card of her name alone, the door’s hint where the company signed itself up, and no basic card', async () => {
    openApp('/me', { override: methodsOf({ ownerPhone: true }) });

    expect(await heading('root')).toBeTruthy();
    expect(await screen.findByText(words.auth.ownerHint)).toBeTruthy();
    expect(rowOf(words.auth.username).textContent).toContain('root');
    expect(cards()).toEqual([words.person.tab.signIn, words.user.recent]);
  });
});
