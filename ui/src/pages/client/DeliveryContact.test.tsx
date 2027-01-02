import type { CustomerDoc } from '@credo/shared';
import { addDays, ATTEMPTS, customerIdOf, PAGE_BEHIND } from '@credo/shared';
import { DEMO_CUSTOMERS, DEMO_DELIVERIES, DEMO_TODAY, demoId } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useNavigate } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { daysRead, holdRequests } from '../../../tests/deliveries';
import { docIn } from '../../../tests/lists';
import { openApp, person, type Spied } from '../../../tests/open';
import { unhurried } from '../../../tests/taps';
import { atWidth } from '../../../tests/width';
import { ApiError } from '../../api';
import { DICTIONARIES } from '../../i18n';

// a test presses faster than a hand: a foot's or a bar's second tap is held off
beforeEach(unhurried);

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const TUNG = 'EMP-0005';
const OFFICE = 'EMP-0001';
const todays = DEMO_DELIVERIES.filter((one) => one.day === DEMO_TODAY && one.driver.code === TUNG);
const waiting = todays.find((one) => one.state === 'waiting')!;
const delivered = todays.find((one) => one.state === 'delivered')!;
const at = (request: { day: string; id: string }) => `/my-deliveries/${request.id}`;
const record = DEMO_CUSTOMERS.find((one) => one.id === customerIdOf(waiting.customer)!)!;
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
  holdRequests(spied, [{ ...waiting, customer: { ...waiting.customer, extra } }]);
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
function GoTo({ path }: { path: string }) {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => void navigate(path)}>
      go
    </button>
  );
}
const press = async (name: string) => await user.click(await screen.findByRole('button', { name }));
/** An act of the page's “⋯” menu: the menu opened, the act pressed. */
const fromMenu = async (name: string) => {
  await press(words.orders.requestActs);
  await user.click(await within(await screen.findByRole('dialog')).findByRole('button', { name }));
};
const windowOf = async () => within(await screen.findByRole('dialog'));
const box = (label: string) => screen.getByRole<HTMLInputElement>('textbox', { name: label });
const saved = (v: string, extra: Record<string, unknown>): CustomerDoc => ({
  v,
  record: { ...record, extra },
});

describe('a phone and an address added from the delivery', () => {
  it('a delivery’s page that finds no note says so while the customers are held, never the error page', async () => {
    rights();
    record.extra = {};
    openApp(at(waiting), {
      as: TUNG,
      language: 'vi',
      override: copyOf({}),
      // a note of today's by its id that today's list does not hold (given to another driver)
      beside: (
        <GoTo
          path={`/my-deliveries/D${DEMO_TODAY.replaceAll('-', '')}01ARZ3NDEKTSV4RRFFQ69G5FAV`}
        />
      ),
    });
    // The menu's act is drawn once the customers are read.
    await press(words.orders.requestActs);
    await within(await screen.findByRole('dialog')).findByRole('button', {
      name: words.contact.addBoth,
    });
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await press('go');
    expect(await screen.findByText(words.orders.requestNotThere)).toBeTruthy();
    expect(screen.queryByText(words.crash.title)).toBeNull();
  });

  it('both missing: one act, two empty boxes and no other, saved to the customer alone, then the number is read with its call and the act reads Sửa', async () => {
    rights();
    record.extra = {};
    const drawn = open({});
    const { v } = await docIn(drawn.api, 'customers', record.id);

    await fromMenu(words.contact.addBoth);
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
      version: v,
      name: record.name,
      extra: { phone: PHONE, address: ADDRESS },
    });
    expect(drawn.api.deliver).not.toHaveBeenCalled();
    // The contact is drawn once, in the card: its call press holds the number, its address stands once, and the correction is
    // the “⋯” menu's act, no longer a block under the card.
    expect(
      (await screen.findByRole('link', { name: words.myDeliveries.call })).getAttribute('href'),
    ).toBe(`tel:${PHONE}`);
    expect(screen.getAllByText(ADDRESS)).toHaveLength(1);
    expect(screen.queryByRole('button', { name: words.person.edit })).toBeNull();
    await press(words.orders.requestActs);
    expect(
      within(await screen.findByRole('dialog')).getByRole('button', { name: words.person.edit }),
    ).toBeTruthy();
    expect((await docIn(drawn.api, 'customers', record.id)).record.extra).toEqual({
      phone: PHONE,
      address: ADDRESS,
    });
  });

  it('neither held: the card says so with “Thêm” beside it, which opens the same window; one held is its press alone', async () => {
    rights();
    record.extra = {};
    const none = open({});
    expect(await screen.findByText(words.contact.none)).toBeTruthy();
    await press(words.contact.add);
    expect(
      (await windowOf()).getByRole('textbox', { name: words.lists.columns.phone }),
    ).toBeTruthy();
    none.unmount();

    record.extra = { phone: PHONE };
    open({ phone: PHONE });
    expect(await screen.findByRole('link', { name: words.myDeliveries.call })).toBeTruthy();
    expect(screen.queryByRole('link', { name: words.myDeliveries.mapButton })).toBeNull();
    expect(screen.queryByText(words.contact.none)).toBeNull();
  });

  it('keeps the customer’s own fields as they stand: a phone and an address saved from the delivery take none of them away', async () => {
    rights();
    record.extra = { taxId: '0312345678', group: 'dealer' };
    const drawn = open({});
    const { v } = await docIn(drawn.api, 'customers', record.id);

    await fromMenu(words.contact.addBoth);
    const form = await windowOf();
    await user.type(box(words.lists.columns.phone), PHONE);
    await user.type(box(words.lists.columns.address), ADDRESS);
    await user.click(form.getByRole('button', { name: words.parts.save }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(drawn.api.saveCustomer).toHaveBeenCalledExactlyOnceWith(record.id, {
      version: v,
      name: record.name,
      extra: { taxId: '0312345678', group: 'dealer', phone: PHONE, address: ADDRESS },
    });
  });

  it.each([
    ['takes a photo’s point off', true, {}],
    ['keeps a point a person chose', false, { lat: 10.75, lng: 106.67 }],
  ])('%s with the address it was beside, changed', async (_name, photo, left) => {
    rights();
    const point = { lat: 10.75, lng: 106.67 };
    const photoPins = photo ? { photoPins: [point] } : {};
    record.extra = { address: ADDRESS, ...point, ...photoPins };
    const drawn = open({});
    await fromMenu(words.contact.addPhone);
    await windowOf();
    await user.clear(box(words.lists.columns.address));
    await user.type(box(words.lists.columns.address), '5 Lê Lợi');

    await user.click(screen.getByRole('button', { name: words.parts.save }));

    await waitFor(() => expect(drawn.api.saveCustomer).toHaveBeenCalledOnce());
    expect(drawn.api.saveCustomer.mock.calls[0][1].extra).toEqual({
      address: '5 Lê Lợi',
      ...photoPins,
      ...left,
    });
  });

  it('one missing: the act and the box are for that place alone, and a place the copy holds is never offered', async () => {
    rights();
    record.extra = { phone: '0909000111' };
    open({ phone: '0909000111' });

    await fromMenu(words.contact.addAddress);
    await windowOf();

    expect(screen.queryByRole('textbox', { name: words.lists.columns.phone })).toBeNull();
    expect(box(words.lists.columns.address).value).toBe('');
  });

  it('a wrong phone is said under its box and nothing is saved; the box holds what the record says now', async () => {
    rights();
    record.extra = { phone: PHONE, address: ADDRESS };
    const drawn = open({});

    await fromMenu(words.person.edit);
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
    const { v } = await docIn(drawn.api, 'customers', record.id);
    await fromMenu(words.person.edit);
    const form = await windowOf();
    await user.clear(box(words.lists.columns.phone));
    await user.click(form.getByRole('button', { name: words.parts.save }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(drawn.api.saveCustomer).toHaveBeenCalledWith(record.id, {
      version: v,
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
    for (const call of [without.api.customersCopy, without.api.saveCustomer]) {
      expect(call).not.toHaveBeenCalled();
    }
  });

  it('a delivered request is never filled or offered an act', async () => {
    rights();
    record.extra = {};
    const drawn = openApp(at(delivered), { as: TUNG, language: 'vi' });
    expect(await screen.findByText(delivered.customer.name)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Thêm/ })).toBeNull();
    // the list is read for the customer's code alone, and nothing of it fills a place
    expect(drawn.api.saveCustomer).not.toHaveBeenCalled();
    expect(screen.queryByText(ADDRESS, { exact: false })).toBeNull();
  });

  it('the copy’s own phone is drawn even where the list has a newer one; an empty place is filled from the list', async () => {
    rights();
    record.extra = { phone: '0909999999', address: ADDRESS };
    open({ phone: '0909000111' });

    // the driver's page reads the copy's phone as the call's number, never the list's newer one
    expect(
      (await screen.findByRole('link', { name: words.myDeliveries.call })).getAttribute('href'),
    ).toBe('tel:0909000111');
    expect(await screen.findByText(ADDRESS)).toBeTruthy();
  });

  it('a customer deleted since has no act', async () => {
    rights();
    open({}, (spied) =>
      spied.customersCopy.mockImplementation(() =>
        Promise.resolve({
          changed: true,
          version: 'x',
          data: { records: [] },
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
    await fromMenu(words.contact.addBoth);
    const form = await windowOf();
    await user.type(box(words.lists.columns.phone), PHONE);
    await user.click(form.getByRole('button', { name: words.parts.save }));

    expect(await form.findByText(words.lists.customers.saveFailed)).toBeTruthy();
    expect(box(words.lists.columns.phone).value).toBe(PHONE);
    await user.click(form.getByRole('button', { name: words.parts.cancel }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('a save refused because the page is too old says to reload', async () => {
    rights();
    record.extra = {};
    open({}, (spied) =>
      spied.saveCustomer.mockRejectedValue(new ApiError(412, true, null, PAGE_BEHIND)),
    );
    await fromMenu(words.contact.addBoth);
    const form = await windowOf();
    await user.type(box(words.lists.columns.phone), PHONE);
    await user.click(form.getByRole('button', { name: words.parts.save }));
    expect(await form.findByText(words.newVersion.failed)).toBeTruthy();
  });

  it('a save refused as forbidden says so', async () => {
    rights();
    record.extra = {};
    open({}, (spied) => spied.saveCustomer.mockRejectedValue(new ApiError(403)));
    await fromMenu(words.contact.addBoth);
    const form = await windowOf();
    await user.type(box(words.lists.columns.phone), PHONE);
    await user.click(form.getByRole('button', { name: words.parts.save }));
    expect(await form.findByText(words.lists.customers.saveForbidden)).toBeTruthy();
  });
});

describe('two people adding at once', () => {
  /** The record has moved under us: the first save is refused with the record as it is `now`, and the saves after it are answered as saved. */
  const moved = (now: CustomerDoc) => (spied: Spied) => {
    spied.saveCustomer.mockResolvedValueOnce({ kind: 'conflict', current: now });
    spied.saveCustomer.mockImplementation((_id, request) =>
      Promise.resolve({
        kind: 'saved' as const,
        doc: saved('c10', request.extra),
        copy: { before: 'l9', after: 'l10' },
      }),
    );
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
    await fromMenu(words.contact.addBoth);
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
    await fromMenu(words.contact.addBoth);
    const form = await typeBoth();
    await user.click(form.getByRole('button', { name: words.parts.save }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(drawn.api.saveCustomer).toHaveBeenCalledTimes(1);
  });

  it('they saved another value in the same box: the window stays with what was typed and says what they saved; saving again replaces it knowingly', async () => {
    rights();
    record.extra = {};
    const drawn = open({}, moved(saved('c9', { phone: '0909000111' })));
    await fromMenu(words.contact.addBoth);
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
    await fromMenu(words.contact.addBoth);
    const form = await typeBoth();
    await user.click(form.getByRole('button', { name: words.parts.save }));

    expect(
      await form.findByText(words.contact.theirs.replace('{{value}}', '1 Lê Lợi')),
    ).toBeTruthy();
  });

  it('a customer deleted meanwhile, or a record that keeps moving, ends in the failure line', async () => {
    rights();
    record.extra = {};
    const one = open({}, (spied) => spied.saveCustomer.mockRejectedValue(new ApiError(404)));
    await fromMenu(words.contact.addBoth);
    const form = await typeBoth();
    await user.click(form.getByRole('button', { name: words.parts.save }));
    expect(await form.findByText(words.lists.customers.saveFailed)).toBeTruthy();
    expect(one.api.saveCustomer).toHaveBeenCalledOnce();
    one.unmount();

    const moving = open({}, (spied) =>
      spied.saveCustomer.mockResolvedValue({
        kind: 'conflict',
        current: saved('c9', { note: 'x' }),
      }),
    );
    await fromMenu(words.contact.addBoth);
    const again = await typeBoth();
    await user.click(again.getByRole('button', { name: words.parts.save }));
    expect(await again.findByText(words.lists.customers.saveFailed)).toBeTruthy();
    expect(moving.api.saveCustomer).toHaveBeenCalledTimes(ATTEMPTS);
  });
});

describe('the office’s page of a waiting delivery', () => {
  it('fills the empty places from the list, and its driver gets one press to open it to deliver', async () => {
    rights();
    record.extra = { phone: PHONE, address: ADDRESS };
    driver.permissions = { ...driver.permissions, 'deliveries.canView': true };
    openApp(`/deliveries/${waiting.id}`, {
      as: TUNG,
      language: 'vi',
      override: copyOf({}),
    });

    const open = await screen.findByRole('link', { name: words.myDeliveries.open });
    expect(open.getAttribute('href')).toBe(at(waiting));
    // the call under the card is the filled number
    await waitFor(() =>
      expect(
        screen.getAllByRole('link').some((link) => link.getAttribute('href') === `tel:${PHONE}`),
      ).toBe(true),
    );
    expect(screen.queryByRole('button', { name: /^Thêm/ })).toBeNull();
  });

  it('a delivery still waiting from yesterday opens to its driver, and its page can be delivered', async () => {
    const day = addDays(DEMO_TODAY, -1);
    const old = { ...waiting, day };
    driver.permissions = { 'deliveries.canView': true };
    const drawn = openApp(`/deliveries/${waiting.id}`, {
      as: TUNG,
      language: 'vi',
      override: (spied) => holdRequests(spied, [old]),
    });

    const link = await screen.findByRole('link', { name: words.myDeliveries.open });
    expect(daysRead(drawn.api)).toEqual([day]);
    await user.click(link);
    expect(await screen.findByRole('button', { name: words.myDeliveries.deliver })).toBeTruthy();
  });

  it('offers no such press to the root, to the office, to a driver it was not given to, or on a delivered one', async () => {
    const root = openApp(`/deliveries/${waiting.id}`, { language: 'vi' });
    expect(await screen.findByText(waiting.number, { exact: false })).toBeTruthy();
    expect(screen.queryByRole('link', { name: words.myDeliveries.open })).toBeNull();
    root.unmount();

    const office = openApp(`/deliveries/${waiting.id}`, {
      as: OFFICE,
      language: 'vi',
    });
    expect(await screen.findByText(waiting.number, { exact: false })).toBeTruthy();
    expect(screen.queryByRole('link', { name: words.myDeliveries.open })).toBeNull();
    office.unmount();

    // a driver who may also see every delivery, on one given to another driver, and on his own delivered one
    driver.permissions = { 'deliveries.canView': true };
    const target = DEMO_DELIVERIES.find(
      (one) => one.state === 'waiting' && one.driver.code !== TUNG && one.day === DEMO_TODAY,
    )!;
    const other = openApp(`/deliveries/${target.id}`, { as: TUNG, language: 'vi' });
    expect(await screen.findByText(target.number, { exact: false })).toBeTruthy();
    expect(screen.queryByRole('link', { name: words.myDeliveries.open })).toBeNull();
    other.unmount();
    openApp(`/deliveries/${delivered.id}`, {
      as: TUNG,
      language: 'vi',
    });
    expect(await screen.findByText(delivered.number, { exact: false })).toBeTruthy();
    expect(screen.queryByRole('link', { name: words.myDeliveries.open })).toBeNull();
  });
});

describe('the place a delivery went to, kept for the customer', () => {
  const PLACE = '5 Hai Bà Trưng, Quận 1';
  const MAP = 'https://maps.app.goo.gl/abc123';
  const MINE = '12 Nguyễn Trãi, Quận 5';
  /** The office's page of the delivery, opened by someone who may see deliveries and change customers. */
  const rights = () => {
    atWidth('wide');
    driver.permissions = {
      'customers.canView': true,
      'customers.canEdit': true,
      'deliveries.canView': true,
    };
  };
  const open = (extra: Record<string, unknown>, more?: (spied: Spied) => void) =>
    openApp(`/deliveries/${waiting.id}`, {
      as: TUNG,
      language: 'vi',
      override: (spied) => {
        copyOf(extra)(spied);
        more?.(spied);
      },
    });
  const answeredSaved = (spied: Spied) =>
    spied.saveCustomer.mockImplementation((_id, request) =>
      Promise.resolve({
        kind: 'saved' as const,
        doc: saved('c10', request.extra),
        copy: { before: 'l9', after: 'l10' },
      }),
    );

  it('a place the customer does not hold has its act, which asks once with the place and its map link, and saves it as one more address beside the main one', async () => {
    rights();
    record.extra = { phone: PHONE, address: MINE };
    const drawn = open({ phone: PHONE, address: PLACE, mapUrl: MAP }, answeredSaved);
    const { v } = await docIn(drawn.api, 'customers', record.id);

    await press(words.contact.keep);
    const asked = await windowOf();
    expect(
      asked.getByRole('heading', {
        name: words.contact.keepTitle.replace('{{name}}', record.name),
      }),
    ).toBeTruthy();
    expect(asked.getByText(PLACE)).toBeTruthy();
    expect(asked.getByRole('link', { name: words.places.view }).getAttribute('href')).toBe(MAP);
    await user.click(asked.getByRole('button', { name: words.parts.cancel }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(drawn.api.saveCustomer).not.toHaveBeenCalled();

    await press(words.contact.keep);
    await user.click((await windowOf()).getByRole('button', { name: words.contact.keepSave }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(drawn.api.saveCustomer).toHaveBeenCalledExactlyOnceWith(record.id, {
      version: v,
      name: record.name,
      extra: {
        phone: PHONE,
        address: MINE,
        addresses: [{ id: expect.any(String) as string, address: PLACE, mapUrl: MAP }],
      },
    });
    expect(
      await screen.findByText(words.contact.keepDone.replace('{{name}}', record.name)),
    ).toBeTruthy();
    // it is held now: no second act
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: words.contact.keep })).toBeNull(),
    );
  });

  it('says to reload, in the window that keeps a place, where the page is too old to save', async () => {
    rights();
    record.extra = { phone: PHONE };
    open({ phone: PHONE, address: PLACE }, (spied) =>
      spied.saveCustomer.mockRejectedValue(new ApiError(412, true, null, PAGE_BEHIND)),
    );

    await press(words.contact.keep);
    await user.click((await windowOf()).getByRole('button', { name: words.contact.keepSave }));

    expect((await windowOf()).getByText(words.newVersion.failed)).toBeTruthy();
  });

  it('a customer with no main address takes the place as the main one, its link with it; a place with no link keeps none', async () => {
    rights();
    record.extra = { phone: PHONE };
    const drawn = open({ phone: PHONE, address: PLACE }, answeredSaved);
    const { v } = await docIn(drawn.api, 'customers', record.id);

    await press(words.contact.keep);
    expect((await windowOf()).queryByRole('link', { name: words.places.view })).toBeNull();
    await user.click((await windowOf()).getByRole('button', { name: words.contact.keepSave }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(drawn.api.saveCustomer).toHaveBeenCalledExactlyOnceWith(record.id, {
      version: v,
      name: record.name,
      extra: { phone: PHONE, address: PLACE },
    });
  });

  it('a place the customer holds already is not offered, and nor is one to whoever may not change customers', async () => {
    rights();
    record.extra = { phone: PHONE, address: MINE };
    const same = open({ phone: PHONE, address: MINE });
    await screen.findByText(waiting.customer.name);
    expect(screen.queryByRole('button', { name: words.contact.keep })).toBeNull();
    same.unmount();

    driver.permissions = { 'customers.canView': true, 'deliveries.canView': true };
    open({ phone: PHONE, address: PLACE });
    await screen.findByText(waiting.customer.name);
    expect(screen.queryByRole('button', { name: words.contact.keep })).toBeNull();
  });

  it('a full book offers no press and says where to make room; a customer changed meanwhile says to look again; a save that fails says so', async () => {
    rights();
    const book = Array.from({ length: 10 }, (_, at) => ({
      id: demoId(9100 + at),
      address: `${at + 1} Lý Thường Kiệt`,
    }));
    record.extra = { phone: PHONE, address: MINE, addresses: book };
    const full = open({ phone: PHONE, address: PLACE });
    const press1 = await screen.findByRole('button', { name: words.contact.keep });
    expect(press1.hasAttribute('disabled')).toBe(true);
    expect(
      screen
        .getAllByRole('link', { name: record.name })
        .some((one) => one.getAttribute('href') === `/customers/${record.id}`),
    ).toBe(true);
    full.unmount();

    record.extra = { phone: PHONE, address: MINE };
    const moving = open({ phone: PHONE, address: PLACE }, (spied) =>
      spied.saveCustomer.mockResolvedValue({
        kind: 'conflict',
        current: saved('c9', { phone: PHONE, address: MINE, note: 'x' }),
      }),
    );
    await press(words.contact.keep);
    await user.click((await windowOf()).getByRole('button', { name: words.contact.keepSave }));
    expect(
      await screen.findByText(words.contact.keepMoved.replace('{{name}}', record.name)),
    ).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    moving.unmount();

    open({ phone: PHONE, address: PLACE }, (spied) =>
      spied.saveCustomer.mockRejectedValue(new ApiError(503)),
    );
    await press(words.contact.keep);
    const form = await windowOf();
    await user.click(form.getByRole('button', { name: words.contact.keepSave }));
    expect(await form.findByText(words.lists.customers.saveFailed)).toBeTruthy();
    await user.click(form.getByRole('button', { name: words.parts.cancel }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('a save refused as forbidden says so in the window, and Escape closes the window without a save', async () => {
    rights();
    record.extra = { phone: PHONE, address: MINE };
    const drawn = open({ phone: PHONE, address: PLACE }, (spied) =>
      spied.saveCustomer.mockRejectedValue(new ApiError(403)),
    );
    await press(words.contact.keep);
    const form = await windowOf();
    await user.click(form.getByRole('button', { name: words.contact.keepSave }));
    expect(await form.findByText(words.lists.customers.saveForbidden)).toBeTruthy();

    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(drawn.api.saveCustomer).toHaveBeenCalledTimes(1);
  });
});
