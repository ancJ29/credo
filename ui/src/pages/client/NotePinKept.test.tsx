import { ATTEMPTS, customerIdOf, type CustomerDoc, PERMISSIONS } from '@credo/shared';
import { DEMO_CUSTOMERS, DEMO_DELIVERIES, DEMO_TODAY } from '@credo/shared/demo';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { openApp, type Spied } from '../../../tests/open';
import { atWidth } from '../../../tests/width';
import { type Api, ApiError } from '../../api';
import { DICTIONARIES } from '../../i18n';
import { newId } from '../../ids';

const POINT = { lat: 10.5, lng: 106.5 };
// the map's own window is another test's matter: a press answers it
vi.mock('../../parts/PinWindow', () => ({
  PinWindow: ({
    onDone,
    onClose,
  }: {
    onDone: (point: { lat: number; lng: number }) => void;
    onClose: () => void;
  }) => (
    <>
      <button type="button" onClick={() => onDone({ lat: 10.5, lng: 106.5 })}>
        pin-done
      </button>
      <button type="button" onClick={onClose}>
        pin-close
      </button>
    </>
  ),
}));

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const waiting = DEMO_DELIVERIES.find((one) => one.day === DEMO_TODAY && one.state === 'waiting')!;
const record = DEMO_CUSTOMERS.find((one) => one.id === customerIdOf(waiting.customer)!)!;
const ADDRESS = String(waiting.customer.extra['address']);
const kept = words.contact.pinKept.replace('{{name}}', record.name);
const notKept = words.contact.pinNotKept.replace('{{name}}', record.name);
const OTHER = { id: newId(), address: 'Kho Bình Tân', note: 'x' };

/** The company with a shop's place, and the customer's record holding `extra`. */
const open = async (
  extra: Record<string, unknown>,
  more?: (spied: Spied, original: Api) => void,
  { refused = false } = {},
) => {
  atWidth('wide');
  const drawn = openApp(`/deliveries/${waiting.id}`, {
    language: 'vi',
    override: (spied, original) => {
      spied.getConfig.mockImplementation(async () => {
        const read = await original.getConfig();
        return {
          ...read,
          config: { ...read.config, shopPlace: { address: 'Shop', lat: 10, lng: 106 } },
        };
      });
      spied.customersCopy.mockImplementation(async (version) => {
        const read = await original.customersCopy(version);
        if (!read.changed) return read;
        const records = read.data.records.map((doc: CustomerDoc) =>
          doc.record.id === record.id ? { ...doc, record: { ...doc.record, extra } } : doc,
        );
        return { ...read, data: { ...read.data, records } };
      });
      more?.(spied, original);
    },
  });
  await user.click(await screen.findByRole('button', { name: words.pin.press }));
  await waitFor(() => expect(drawn.api.customersCopy).toHaveBeenCalled());
  await user.click(screen.getByRole('button', { name: 'pin-done' }));
  // the note has its point: what follows it has started
  if (refused) return drawn;
  await waitFor(() => expect(screen.queryByText(words.stops.noPlace)).toBeNull());
  return drawn;
};

describe('the note’s pin kept for the customer', () => {
  it('goes to the main address, every other key, the name and the code left', async () => {
    const extra = { phone: '0909', address: ADDRESS, own: 'kept', addresses: [OTHER] };
    const { api } = await open(extra);
    expect(await screen.findByText(kept)).toBeTruthy();
    expect(api.saveCustomer).toHaveBeenCalledExactlyOnceWith(record.id, {
      version: expect.any(String) as string,
      name: record.name,
      extra: { ...extra, ...POINT },
    });
  });

  it('goes to the same address in the book, its other keys left', async () => {
    const place = { id: newId(), address: ` ${ADDRESS.toUpperCase()}`, mapUrl: 'm' };
    const extra = { address: 'Elsewhere', addresses: [OTHER, place], usualPlace: place.id };
    const { api } = await open(extra);
    expect(await screen.findByText(kept)).toBeTruthy();
    expect(api.saveCustomer.mock.calls[0][1].extra).toEqual({
      ...extra,
      addresses: [OTHER, { ...place, ...POINT }],
    });
  });

  it('writes nothing where the customer holds another address', async () => {
    const { api } = await open({ address: 'Elsewhere', addresses: [OTHER] });
    await screen.findByRole('button', { name: words.orders.requestActs });
    expect(api.saveCustomer).not.toHaveBeenCalled();
    expect(screen.queryByText(kept)).toBeNull();
    expect(screen.queryByText(notKept)).toBeNull();
  });

  it('writes nothing where the customer holds that point already', async () => {
    const { api } = await open({ address: ADDRESS, ...POINT });
    await screen.findByRole('button', { name: words.orders.requestActs });
    expect(api.saveCustomer).not.toHaveBeenCalled();
    expect(screen.queryByText(kept)).toBeNull();
  });

  it('says neither while the customer’s record is being saved', async () => {
    const { api } = await open({ address: ADDRESS }, (spied) => {
      spied.saveCustomer.mockImplementation(() => new Promise(() => {}));
    });
    await waitFor(() => expect(api.saveCustomer).toHaveBeenCalled());
    expect(screen.queryByText(kept)).toBeNull();
    expect(screen.queryByText(notKept)).toBeNull();
  });

  it('writes nothing for a person who may not change customers', async () => {
    const { api } = await open({ address: ADDRESS }, (spied, original) => {
      spied.me.mockImplementation(async () => {
        const read = await original.me();
        const all = Object.fromEntries(PERMISSIONS.map((right) => [right, true]));
        return {
          ...read,
          user: {
            ...read.user,
            root: false,
            permissions: { ...all, 'customers.canEdit': false },
          },
        };
      });
    });
    expect(api.saveCustomer).not.toHaveBeenCalled();
    expect(screen.queryByText(notKept)).toBeNull();
  });

  it('after a conflict is set on their record as read again', async () => {
    const { api } = await open({ address: ADDRESS }, (spied) => {
      spied.saveCustomer.mockImplementationOnce((_id, request) =>
        Promise.resolve({
          kind: 'conflict',
          current: {
            v: request.version,
            record: { ...record, extra: { address: ADDRESS, theirs: 'yes' } },
          },
        }),
      );
    });
    expect(await screen.findByText(kept)).toBeTruthy();
    expect(api.saveCustomer).toHaveBeenCalledTimes(2);
    expect(api.saveCustomer.mock.calls[1][1].extra).toEqual({
      address: ADDRESS,
      theirs: 'yes',
      ...POINT,
    });
  });

  it('says it could not where every try met a newer record', async () => {
    const { api } = await open({ address: ADDRESS }, (spied) => {
      spied.saveCustomer.mockImplementation((_id, request) =>
        Promise.resolve({
          kind: 'conflict',
          current: { v: request.version, record: { ...record, extra: { address: ADDRESS } } },
        }),
      );
    });
    expect(await screen.findByText(notKept)).toBeTruthy();
    expect(api.saveCustomer).toHaveBeenCalledTimes(ATTEMPTS);
  });

  it('says it could not where the customers cannot be read, and writes none of them', async () => {
    const { api } = await open({ address: ADDRESS }, (spied) => {
      spied.customersCopy.mockRejectedValue(new Error('offline'));
    });
    expect(await screen.findByText(notKept)).toBeTruthy();
    expect(api.saveCustomer).not.toHaveBeenCalled();
  });

  it('says it could not where the save fails', async () => {
    await open({ address: ADDRESS }, (spied) => {
      spied.saveCustomer.mockRejectedValue(new Error('lost'));
    });
    expect(await screen.findByText(notKept)).toBeTruthy();
  });

  it('says it could not where their list cannot be read, so whether they hold the address is unknown', async () => {
    await open({ address: ADDRESS }, (spied) => {
      spied.customersCopy.mockRejectedValue(new Error('down'));
    });
    expect(await screen.findByText(notKept)).toBeTruthy();
  });

  it('says nothing of a customer deleted since', async () => {
    const { api } = await open({ address: ADDRESS }, (spied) => {
      spied.saveCustomer.mockRejectedValue(new ApiError(404, true));
    });
    await waitFor(() => expect(api.saveCustomer).toHaveBeenCalled());
    await screen.findByRole('button', { name: words.orders.requestActs });
    expect(screen.queryByText(notKept)).toBeNull();
    expect(screen.queryByText(kept)).toBeNull();
  });

  it('shows the newer note where the pin itself was refused over it', async () => {
    const theirs = 'Gọi trước khi đến';
    await open(
      { address: ADDRESS },
      (spied) => {
        spied.setPoint.mockImplementationOnce((_id, request) =>
          Promise.resolve({
            kind: 'conflict',
            current: { v: request.version, record: { ...waiting, driverNote: theirs } },
          }),
        );
      },
      { refused: true },
    );
    expect(await screen.findByText(words.orders.conflict)).toBeTruthy();
    expect(screen.queryByText(theirs)).toBeNull();
    await user.click(screen.getByRole('button', { name: words.orders.showTheirs }));
    expect(await screen.findByText(theirs)).toBeTruthy();
  });

  it('is moved later from the note’s menu, and a map left moves nothing', async () => {
    const { api } = await open({ address: ADDRESS });
    const change = async () => {
      await user.click(await screen.findByRole('button', { name: words.orders.requestActs }));
      await user.click(await screen.findByRole('menuitem', { name: words.pin.change }));
    };
    await change();
    await user.click(screen.getByRole('button', { name: 'pin-close' }));
    expect(screen.queryByRole('button', { name: 'pin-done' })).toBeNull();
    expect(api.setPoint).toHaveBeenCalledTimes(1);
    await change();
    await user.click(screen.getByRole('button', { name: 'pin-done' }));
    await waitFor(() => expect(api.setPoint).toHaveBeenCalledTimes(2));
  });
});
