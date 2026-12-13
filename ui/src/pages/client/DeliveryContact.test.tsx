import type { CustomerDoc } from '@credo/shared';
import { addDays } from '@credo/shared';
import { DEMO_CUSTOMERS, DEMO_DELIVERIES, DEMO_TODAY } from '@credo/shared/demo';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openApp, person, type Spied } from '../../../tests/open';
import { atWidth } from '../../../tests/width';
import { ApiError } from '../../api';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const TUNG = 'EMP-0005';
const OFFICE = 'EMP-0001';
const todays = DEMO_DELIVERIES.filter((one) => one.day === DEMO_TODAY && one.driver.code === TUNG);
const waiting = todays.find((one) => one.state === 'waiting')!;
const delivered = todays.find((one) => one.state === 'delivered')!;
const at = (request: { day: string; id: string }) => `/my-deliveries/${request.day}/${request.id}`;
const record = DEMO_CUSTOMERS.find((one) => one.id === waiting.customer.id)!;
const PHONE = '0903111001';
const ADDRESS = '12 Nguyễn Trãi, Quận 5';

/** What the driver is allowed besides delivering, and what the data set held before a test changed it. */
const driver = person(TUNG);
const first = { permissions: driver.permissions, extra: record.extra };
beforeEach(() => {
  atWidth('phone');
});
afterEach(() => {
  driver.permissions = first.permissions;
  record.extra = first.extra;
});
const rights = () => {
  driver.permissions = { 'customers.canView': true, 'customers.canEdit': true };
};
/** The delivery as the order made it: the customer's copy with none, or only some, of the places. */
const copyOf = (extra: Record<string, unknown>) => (spied: Spied) => {
  const request = { ...waiting, customer: { ...waiting.customer, extra } };
  spied.getDelivery.mockResolvedValue({ request, version: 'g1' });
};
const open = (extra: Record<string, unknown>, more?: (spied: Spied) => void) =>
  openApp(at(waiting), {
    as: TUNG,
    language: 'vi',
    override: (spied) => {
      copyOf(extra)(spied);
      more?.(spied);
    },
  });
const press = async (name: string) => await user.click(await screen.findByRole('button', { name }));
const windowOf = async () => within(await screen.findByRole('dialog'));
const box = (label: string) => screen.getByRole<HTMLInputElement>('textbox', { name: label });
const saved = (version: string, extra: Record<string, unknown>): CustomerDoc => ({
  customer: { ...record, extra },
  version,
});

describe('a phone and an address added from the delivery', () => {
  it('both missing: one act, two empty boxes and no other, saved to the customer alone, then the number is read with its call and the act reads Sửa', async () => {
    rights();
    record.extra = {};
    const drawn = open({});

    await press(words.contact.addBoth);
    const form = await windowOf();
    expect(
      form.getByRole('heading', {
        name: new RegExp(`^${words.contact.title.replace('{{name}}', record.name)}`),
      }),
    ).toBeTruthy();
    expect(
      screen.getAllByRole('textbox').map((one) => one.getAttribute('aria-label') ?? one.id),
    ).toHaveLength(2);
    expect(box(words.lists.columns.phone).value).toBe('');
    expect(box(words.lists.columns.address).value).toBe('');
    expect(form.getByRole('button', { name: words.parts.save }).hasAttribute('disabled')).toBe(
      true,
    );

    await user.type(box(words.lists.columns.phone), PHONE);
    await user.type(box(words.lists.columns.address), ADDRESS);
    await user.click(form.getByRole('button', { name: words.parts.save }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(drawn.api.saveCustomer).toHaveBeenCalledExactlyOnceWith(record.id, {
      version: 'c1',
      name: record.name,
      extra: { phone: PHONE, address: ADDRESS },
    });
    expect(drawn.api.deliver).not.toHaveBeenCalled();
    expect(
      (
        await screen.findByRole('link', {
          name: words.phone.call.replace('{{phone}}', '0903-111-001'),
        })
      ).getAttribute('href'),
    ).toBe(`tel:${PHONE}`);
    expect(screen.getByText(words.orders.address.replace('{{address}}', ADDRESS))).toBeTruthy();
    expect(screen.getByRole('button', { name: words.person.edit })).toBeTruthy();
    expect((await drawn.api.getCustomer(record.id))!.customer.extra).toEqual({
      phone: PHONE,
      address: ADDRESS,
    });
  });

  it('one missing: the act and the box are for that place alone, and a place the copy holds is never offered', async () => {
    rights();
    record.extra = { phone: '0909000111' };
    open({ phone: '0909000111' });

    await press(words.contact.addAddress);
    await windowOf();

    expect(screen.queryByRole('textbox', { name: words.lists.columns.phone })).toBeNull();
    expect(box(words.lists.columns.address).value).toBe('');
  });

  it('a wrong phone is said under its box and nothing is saved; the box holds what the record says now', async () => {
    rights();
    record.extra = { phone: PHONE, address: ADDRESS };
    const drawn = open({});

    await press(words.person.edit);
    const form = await windowOf();
    expect(box(words.lists.columns.phone).value).toBe(PHONE);
    await user.clear(box(words.lists.columns.phone));
    await user.type(box(words.lists.columns.phone), '0903');
    await user.click(form.getByRole('button', { name: words.parts.save }));

    expect(await form.findByText(words.phone.invalid)).toBeTruthy();
    expect(drawn.api.saveCustomer).not.toHaveBeenCalled();
  });

  it('a box emptied takes the place off the customer', async () => {
    rights();
    record.extra = { phone: PHONE, address: ADDRESS };
    const drawn = open({});
    await press(words.person.edit);
    const form = await windowOf();
    await user.clear(box(words.lists.columns.phone));
    await user.click(form.getByRole('button', { name: words.parts.save }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(drawn.api.saveCustomer).toHaveBeenCalledWith(record.id, {
      version: 'c1',
      name: record.name,
      extra: { address: ADDRESS },
    });
  });

  it('none missing: no act; and without the right to see and change customers no act and no call to the customers at all', async () => {
    rights();
    const withRight = open(waiting.customer.extra);
    expect(await screen.findByText(waiting.customer.name)).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.person.edit })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Thêm/ })).toBeNull();
    withRight.unmount();

    driver.permissions = first.permissions;
    const without = open({});
    expect(await screen.findByText(waiting.customer.name)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Thêm/ })).toBeNull();
    for (const call of [
      without.api.customersCopy,
      without.api.getCustomer,
      without.api.saveCustomer,
    ]) {
      expect(call).not.toHaveBeenCalled();
    }
  });

  it('a delivered request is never filled or offered an act', async () => {
    rights();
    record.extra = {};
    const drawn = openApp(at(delivered), { as: TUNG, language: 'vi' });
    expect(await screen.findByText(delivered.customer.name)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Thêm/ })).toBeNull();
    expect(drawn.api.customersCopy).not.toHaveBeenCalled();
  });

  it('the copy’s own phone is drawn even where the list has a newer one; an empty place is filled from the list', async () => {
    rights();
    record.extra = { phone: '0909999999', address: ADDRESS };
    open({ phone: '0909000111' });

    expect(await screen.findByText('0909-000-111')).toBeTruthy();
    expect(screen.queryByText('0909-999-999')).toBeNull();
    expect(
      await screen.findByText(words.orders.address.replace('{{address}}', ADDRESS)),
    ).toBeTruthy();
  });

  it('a customer deleted since has no act', async () => {
    rights();
    open({}, (spied) =>
      spied.customersCopy.mockImplementation(() =>
        Promise.resolve({
          changed: true,
          version: 'x',
          data: { customers: [] },
        }),
      ),
    );
    expect(await screen.findByText(waiting.customer.name)).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Thêm/ })).toBeNull());
  });

  it('a save that fails keeps what was typed and says so; one that is forbidden says that', async () => {
    rights();
    record.extra = {};
    open({}, (spied) => spied.saveCustomer.mockRejectedValue(new ApiError(503)));
    await press(words.contact.addBoth);
    const form = await windowOf();
    await user.type(box(words.lists.columns.phone), PHONE);
    await user.click(form.getByRole('button', { name: words.parts.save }));

    expect(await form.findByText(words.lists.customers.saveFailed)).toBeTruthy();
    expect(box(words.lists.columns.phone).value).toBe(PHONE);
    await user.click(form.getByRole('button', { name: words.parts.cancel }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('a save refused as forbidden says so', async () => {
    rights();
    record.extra = {};
    open({}, (spied) => spied.saveCustomer.mockRejectedValue(new ApiError(403)));
    await press(words.contact.addBoth);
    const form = await windowOf();
    await user.type(box(words.lists.columns.phone), PHONE);
    await user.click(form.getByRole('button', { name: words.parts.save }));
    expect(await form.findByText(words.lists.customers.saveForbidden)).toBeTruthy();
  });
});

describe('two people adding at once', () => {
  /** The record has moved under us: the first save is refused, the record read again is `now`, and the saves after it are answered as saved. */
  const moved = (now: CustomerDoc) => (spied: Spied) => {
    spied.saveCustomer.mockResolvedValueOnce({ kind: 'conflict' });
    spied.saveCustomer.mockImplementation((_id, request) =>
      Promise.resolve({ kind: 'saved' as const, doc: saved('c10', request.extra) }),
    );
    spied.getCustomer.mockResolvedValue(now);
  };
  const typeBoth = async () => {
    const form = await windowOf();
    await user.type(box(words.lists.columns.phone), PHONE);
    await user.type(box(words.lists.columns.address), ADDRESS);
    return form;
  };

  it('the other person changed something else: ours is saved over the new version and both stand', async () => {
    rights();
    record.extra = {};
    const drawn = open({}, moved(saved('c9', { note: 'giao buổi sáng' })));
    await press(words.contact.addBoth);
    const form = await typeBoth();
    await user.click(form.getByRole('button', { name: words.parts.save }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(drawn.api.saveCustomer).toHaveBeenCalledTimes(2);
    expect(drawn.api.saveCustomer).toHaveBeenLastCalledWith(record.id, {
      version: 'c9',
      name: record.name,
      extra: { note: 'giao buổi sáng', phone: PHONE, address: ADDRESS },
    });
  });

  it('they saved the same value: it is done, with no second save', async () => {
    rights();
    record.extra = {};
    const drawn = open({}, moved(saved('c9', { phone: PHONE, address: ADDRESS })));
    await press(words.contact.addBoth);
    const form = await typeBoth();
    await user.click(form.getByRole('button', { name: words.parts.save }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(drawn.api.saveCustomer).toHaveBeenCalledTimes(1);
  });

  it('they saved another value in the same box: the window stays with what was typed and says what they saved; saving again replaces it knowingly', async () => {
    rights();
    record.extra = {};
    const drawn = open({}, moved(saved('c9', { phone: '0909000111' })));
    await press(words.contact.addBoth);
    const form = await typeBoth();
    await user.click(form.getByRole('button', { name: words.parts.save }));

    expect(
      await form.findByText(words.contact.theirs.replace('{{value}}', '0909-000-111')),
    ).toBeTruthy();
    expect(box(words.lists.columns.phone).value).toBe(PHONE);
    expect(box(words.lists.columns.address).value).toBe(ADDRESS);
    expect(drawn.api.saveCustomer).toHaveBeenCalledTimes(1);

    await user.click(form.getByRole('button', { name: words.parts.save }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(drawn.api.saveCustomer).toHaveBeenLastCalledWith(record.id, {
      version: 'c9',
      name: record.name,
      extra: { phone: PHONE, address: ADDRESS },
    });
  });

  it('they saved another address in the same box: it says that address', async () => {
    rights();
    record.extra = {};
    open({}, moved(saved('c9', { address: '1 Lê Lợi' })));
    await press(words.contact.addBoth);
    const form = await typeBoth();
    await user.click(form.getByRole('button', { name: words.parts.save }));

    expect(
      await form.findByText(words.contact.theirs.replace('{{value}}', '1 Lê Lợi')),
    ).toBeTruthy();
  });

  it('a customer gone when it is read again, or a record that keeps moving, ends in the failure line', async () => {
    rights();
    record.extra = {};
    const one = open({}, (spied) => {
      spied.saveCustomer.mockResolvedValue({ kind: 'conflict' });
      spied.getCustomer.mockResolvedValue(null);
    });
    await press(words.contact.addBoth);
    const form = await typeBoth();
    await user.click(form.getByRole('button', { name: words.parts.save }));
    expect(await form.findByText(words.lists.customers.saveFailed)).toBeTruthy();
    await user.click(form.getByRole('button', { name: words.parts.cancel }));
    one.unmount();
    const read = open({}, (spied) => {
      spied.getCustomer.mockRejectedValue(new ApiError(503));
      spied.saveCustomer.mockResolvedValue({ kind: 'conflict' });
    });
    await press(words.contact.addBoth);
    const third = await typeBoth();
    await user.click(third.getByRole('button', { name: words.parts.save }));
    expect(await third.findByText(words.lists.customers.saveFailed)).toBeTruthy();
    expect(read.api.getCustomer).toHaveBeenCalledTimes(1);
    read.unmount();

    open({}, (spied) => {
      spied.saveCustomer.mockResolvedValue({ kind: 'conflict' });
      spied.getCustomer.mockResolvedValue(saved('c9', { note: 'x' }));
    });
    await press(words.contact.addBoth);
    const again = await typeBoth();
    await user.click(again.getByRole('button', { name: words.parts.save }));
    expect(await again.findByText(words.lists.customers.saveFailed)).toBeTruthy();
  });
});

describe('the office’s page of a waiting delivery', () => {
  it('fills the empty places from the list, and its driver gets one press to open it to deliver', async () => {
    rights();
    record.extra = { phone: PHONE, address: ADDRESS };
    driver.permissions = { ...driver.permissions, 'deliveries.canView': true };
    openApp(`/deliveries/${waiting.day}/${waiting.id}`, {
      as: TUNG,
      language: 'vi',
      override: copyOf({}),
    });

    const open = await screen.findByRole('link', { name: words.myDeliveries.open });
    expect(open.getAttribute('href')).toBe(at(waiting));
    // the call under the card is the filled number
    expect(
      screen.getAllByRole('link').some((link) => link.getAttribute('href') === `tel:${PHONE}`),
    ).toBe(true);
    expect(screen.queryByRole('button', { name: /^Thêm/ })).toBeNull();
  });

  it('a delivery still waiting from yesterday opens to its driver, and its page can be delivered', async () => {
    const day = addDays(DEMO_TODAY, -1);
    const old = { ...waiting, day };
    driver.permissions = { 'deliveries.canView': true };
    const drawn = openApp(`/deliveries/${day}/${waiting.id}`, {
      as: TUNG,
      language: 'vi',
      override: (spied) => {
        spied.getDelivery.mockResolvedValue({ request: old, version: 'g1' });
        spied.myDeliveries.mockImplementation((asked) =>
          Promise.resolve(asked === day ? [old] : []),
        );
      },
    });

    const link = await screen.findByRole('link', { name: words.myDeliveries.open });
    expect(drawn.api.myDeliveries).toHaveBeenCalledWith(day);
    await user.click(link);
    expect(await screen.findByRole('button', { name: words.myDeliveries.deliver })).toBeTruthy();
  });

  it('offers no such press to the root, to the office, to a driver it was not given to, or on a delivered one', async () => {
    const root = openApp(`/deliveries/${waiting.day}/${waiting.id}`, { language: 'vi' });
    expect(await screen.findByText(waiting.number, { exact: false })).toBeTruthy();
    expect(screen.queryByRole('link', { name: words.myDeliveries.open })).toBeNull();
    expect(root.api.myDeliveries).not.toHaveBeenCalled();
    root.unmount();

    const office = openApp(`/deliveries/${waiting.day}/${waiting.id}`, {
      as: OFFICE,
      language: 'vi',
    });
    expect(await screen.findByText(waiting.number, { exact: false })).toBeTruthy();
    expect(screen.queryByRole('link', { name: words.myDeliveries.open })).toBeNull();
    expect(office.api.myDeliveries).not.toHaveBeenCalled();
    office.unmount();

    // a driver who may also see every delivery, on one given to another driver, and on his own delivered one
    driver.permissions = { 'deliveries.canView': true };
    const target = DEMO_DELIVERIES.find(
      (one) => one.state === 'waiting' && one.driver.code !== TUNG && one.day === DEMO_TODAY,
    )!;
    const other = openApp(`/deliveries/${target.day}/${target.id}`, { as: TUNG, language: 'vi' });
    expect(await screen.findByText(target.number, { exact: false })).toBeTruthy();
    await waitFor(() => expect(other.api.myDeliveries).toHaveBeenCalled());
    // the press is looked for once the question is answered, never as it is asked
    await act(async () => {
      await Promise.all(
        other.api.myDeliveries.mock.results.map((one) => one.value as Promise<unknown>),
      );
    });
    expect(screen.queryByRole('link', { name: words.myDeliveries.open })).toBeNull();
    other.unmount();
    const done = openApp(`/deliveries/${delivered.day}/${delivered.id}`, {
      as: TUNG,
      language: 'vi',
    });
    expect(await screen.findByText(delivered.number, { exact: false })).toBeTruthy();
    expect(screen.queryByRole('link', { name: words.myDeliveries.open })).toBeNull();
    expect(done.api.myDeliveries).not.toHaveBeenCalled();
  });
});
