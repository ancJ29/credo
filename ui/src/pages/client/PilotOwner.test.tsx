import { confirmThenSend } from '../../../tests/give';
import { newFiledId } from '@credo/shared';
import { firstMade } from '../../../tests/made';
import { newId } from '../../ids';
import { employeesOf } from '../../../tests/staff';
import { DEMO_TODAY, DEMO_WALK_PROOF } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { openApp, type Spied } from '../../../tests/open';
import { atWidth } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const HER = 'Nguyễn Thị Hoa';

afterEach(() => vi.restoreAllMocks());

/** The root of a new company, drawn at `path`: she is its first person, whom the root's record links. */
const first = (path: string) => openApp(path, { empty: true, noStaff: true, language: 'vi' });

describe('the owner is the first person of her company: the staff list, her page and the quick view', () => {
  it('stands first in her own list with "Quản trị" in the row, and the header names her', async () => {
    atWidth('wide');
    first('/staff');

    // her row's grey line says who she is, beside her code
    expect(await screen.findByText(`${words.staff.owner} · EMP-0001`)).toBeTruthy();
    expect(screen.queryByText(words.staff.emptyTitle)).toBeNull();
    expect(within(screen.getAllByRole('banner')[0]).getByText(HER, { exact: false })).toBeTruthy();
  });

  it('her page draws no password, QR code, invitation, lock, delete or passkeys, and the "Quyền" tab is one sentence', async () => {
    atWidth('wide');
    const drawn = first('/staff');
    const her = (await employeesOf(drawn.api))[0];
    document.body.innerHTML = '';
    first(`/staff/${her.id}`);

    expect(await screen.findByRole('heading', { name: HER })).toBeTruthy();
    for (const absent of [
      words.person.openPassword,
      words.person.openQr,
      words.invite.act,
      words.person.switchOff,
      words.person.delete,
    ]) {
      expect(screen.queryByRole('button', { name: absent }), absent).toBeNull();
    }
    expect(screen.queryByText(words.parts.dangerZone)).toBeNull();
    await user.click(screen.getByRole('tab', { name: words.person.tab.permissions }));
    expect(await screen.findByText(words.person.ownerPermissions)).toBeTruthy();
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  it('her code is hers and the root’s to change: she edits it, a colleague reads it in a box that is read only with no line that promises a change', async () => {
    atWidth('wide');
    const drawn = first('/staff');
    const her = (await employeesOf(drawn.api))[0];
    document.body.innerHTML = '';
    const code = () =>
      screen.getByRole<HTMLInputElement>('textbox', {
        name: new RegExp(`^${words.person.code}( \\*)?$`),
      });

    first(`/staff/${her.id}`);
    await user.click(await screen.findByRole('button', { name: words.person.edit }));
    await user.type(code(), '9');
    expect(code().readOnly).toBe(false);
    expect(screen.getByText(words.person.codeSignIn)).toBeTruthy();

    document.body.innerHTML = '';
    openApp(`/staff/${her.id}`, {
      empty: true,
      noStaff: true,
      language: 'vi',
      override: (spied, original) => {
        spied.me.mockImplementation(async () => {
          const read = await original.me();
          const { person: _her, ...rest } = read.user;
          return {
            ...read,
            user: {
              ...rest,
              name: 'Tuấn',
              root: false,
              permissions: { 'staff.canView': true, 'staff.canEdit': true },
            },
          };
        });
      },
    });
    await user.click(await screen.findByRole('button', { name: words.person.edit }));
    expect(code().readOnly).toBe(true);
    expect(code().value).toBe(her.code);
    expect(screen.queryByText(words.person.codeSignIn)).toBeNull();
  });

  it('a root with no person is as it was: no owner word, no person in her answer', async () => {
    atWidth('wide');
    const drawn = openApp('/staff', { language: 'vi' });

    await screen.findByText('Nguyễn Thị Lan');
    expect(screen.queryByText(words.staff.owner)).toBeNull();
    expect((await drawn.api.me()).user).toEqual({ name: 'root', root: true, permissions: {} });
  });
});

describe('the menu: "Của tôi" joins hers just before Settings, and a phone keeps its foot', () => {
  it('lists "Của tôi" before the settings, and under "Khác" on a phone, the foot staying as it is', async () => {
    atWidth('phone');
    first('/orders');

    // the foot keeps Home and the first three pages, hers included none of "Của tôi"
    const foot = within((await screen.findAllByRole('navigation', { name: words.nav.menu }))[1]);
    expect(foot.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      '/home',
      '/orders',
      '/deliveries',
      '/staff',
      '/more',
    ]);
    await user.click(foot.getByRole('link', { name: words.nav.more }));
    const more = within(document.querySelector('main')!);
    const mine = await more.findByRole('link', { name: words.nav.myDeliveries });
    const settings = more.getByRole('link', { name: words.nav.settings });
    expect(mine.compareDocumentPosition(settings) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

/** Tuấn, a colleague, adds an order and gives it to her, as the office gives one to a driver. */
async function tuanGivesHerAnOrder(api: Spied, device: { setAuthId: (id: string) => void }) {
  const added = await api.addEmployee({ name: 'Tuấn', extra: {} });
  if (added.kind !== 'added') throw new Error('Tuấn was not added');
  const tuan = added.reply.employee.employee.id;
  const her = (await employeesOf(api)).find((one) => one.owner === true)!;
  device.setAuthId(`fake.session.${tuan}`);
  const customer = await api.addCustomer({ name: 'Hưng Thịnh', extra: {} });
  const product = await api.addProduct({
    name: 'Xi măng',
    unit: 'bao',
    price: 95000,
    stocked: true,
    extra: {},
  });
  if (customer.kind !== 'added' || product.kind !== 'added') throw new Error('not added');
  const order = await firstMade(
    api.createOrder({
      id: newFiledId('orders', DEMO_TODAY, newId()),
      customerId: customer.doc.record.id,
      lines: [{ productId: product.doc.record.id, quantity: 3 }],
      extra: {},
    }),
  );
  const sent = await confirmThenSend(api, order.record.id, {
    id: newFiledId('deliveries', DEMO_TODAY, newId()),
    version: order.v,
    driverId: her.id,
    day: DEMO_TODAY,
  });
  device.setAuthId('fake.session');
  return { order, her, sent, tuan };
}

describe('the story, on a phone: Tuấn gives her an order and she delivers it', () => {
  it('she finds it under "Cần bạn giao", delivers it, and the history names Tuấn and her', async () => {
    atWidth('phone');
    const drawn = first('/more');
    await screen.findAllByRole('link', { name: words.nav.myDeliveries });
    const { order } = await tuanGivesHerAnOrder(drawn.api, drawn.device);

    // the orders page, where she lands, brings her delivery to her
    await user.click(
      within(screen.getAllByRole('navigation', { name: words.nav.menu })[1]).getByRole('link', {
        name: words.nav.orders,
      }),
    );
    expect(await screen.findByText(`${words.myDeliveries.toDo} · 1`)).toBeTruthy();
    // the customer's name heads the row in her turn's group and in the day's: the first is her delivery's
    await user.click((await screen.findAllByText('Hưng Thịnh'))[0]);

    const bytes = Uint8Array.from(atob(DEMO_WALK_PROOF.split(',')[1]), (c) => c.charCodeAt(0));
    await user.click(await screen.findByRole('button', { name: words.myDeliveries.deliver }));
    await user.upload(
      await screen.findByLabelText<HTMLInputElement>(words.myDeliveries.photoField),
      new File([bytes], 'photo.png', { type: 'image/png' }),
    );
    await user.click(await screen.findByRole('button', { name: words.myDeliveries.send }));
    await waitFor(() => expect(drawn.api.deliver).toHaveBeenCalledOnce());

    const history = await drawn.api.orderHistory(order.record.id);
    const named = history.lines.map((line) => line.by);
    expect(named).toContain('Tuấn');
    expect(named).toContain(HER);
    expect(named).not.toContain('root');
  });
});
