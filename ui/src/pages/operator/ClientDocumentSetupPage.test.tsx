import { ALL_SHOWN } from '@credo/shared';
import { DEMO_CODE } from '@credo/shared/demo';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { openApp } from '../../../tests/open';
import { wayBack } from '../../../tests/wayBack';
import { ApiError } from '../../api';
import { DICTIONARIES } from '../../i18n';
import { SLOW } from '../../../tests/wait';

const words = DICTIONARIES.en;
const NAME = 'Minh Phát';
const ORDERS = `/operator/clients/${DEMO_CODE}/order-setup`;
const DELIVERIES = `/operator/clients/${DEMO_CODE}/delivery-setup`;
const open = (path = ORDERS, options: Parameters<typeof openApp>[1] = {}) =>
  openApp(path, { operator: true, ...options });
const user = userEvent.setup({ delay: null });
const prefix = async () =>
  await screen.findByRole<HTMLInputElement>('textbox', { name: words.setup.numberingPrefix });
const digits = () =>
  screen.getByRole<HTMLInputElement>('textbox', { name: words.setup.numberingDigits });
const save = () => screen.getByRole('button', { name: words.settings.save });
/** A prefix typed over the one read. */
async function typed(value: string) {
  const box = await prefix();
  await user.clear(box);
  await user.type(box, value);
}

/** A fault of one box is said under that box, as the box's own description. */
const saidAt = async (box: () => HTMLElement, word: string) => {
  const line = await screen.findByText(word);
  expect(box().getAttribute('aria-describedby')?.split(' ')).toContain(line.id);
};

describe('a client’s code format of orders, set by the operator in its root’s place', () => {
  it('names the section, draws the Root tag beside it, leads back to the company and draws the format the root has', async () => {
    // one of the eleven left unset: with all eleven set the tag says nothing and is not drawn
    const { api } = open(ORDERS, {
      override: (spied) =>
        spied.getSettingsShown.mockResolvedValue({
          shown: { ...ALL_SHOWN, flow: false },
          version: null,
        }),
    });

    expect(
      await screen.findByRole('heading', { level: 2, name: words.settings.group.orders.name }),
    ).toBeTruthy();
    expect((await prefix()).value).toBe('DH-');
    expect(digits().value).toBe('3');
    expect(await screen.findByText(words.settings.rootTag)).toBeTruthy();
    expect(
      screen
        .getAllByRole('link', { name: NAME })
        .filter((one) => !one.hasAttribute('aria-current'))
        .map((one) => one.getAttribute('href')),
    ).toEqual([`/operator/clients/${DEMO_CODE}`]);
    expect(api.getClientDocumentSetup).toHaveBeenCalledWith(DEMO_CODE, 'orders');
    // the drivers are the delivery requests' alone
    expect(screen.queryByText(words.drivers.title)).toBeNull();
    // the customers' link is the orders' section
    expect(await screen.findByRole('checkbox', { name: words.track.tick })).toBeTruthy();
  });

  it(
    'saves a prefix over the version read by the operator’s call, and the root’s own read has it',
    SLOW,
    async () => {
      const { api } = open();
      await typed('SO-');

      await user.click(save());

      expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
      expect(api.setClientDocumentSetup).toHaveBeenCalledWith(
        DEMO_CODE,
        'orders',
        { numbering: { prefix: 'SO-', digits: 3 } },
        '',
      );
      expect((await api.getDocumentSetup('orders')).setup.numbering.prefix).toBe('SO-');
      expect(api.setClientDocumentSetup).toHaveBeenCalledTimes(1);
    },
  );

  it('sends nothing for digits that are no code, and says so', SLOW, async () => {
    const { api } = open();
    await prefix();
    await user.clear(digits());
    await user.type(digits(), '0');

    await user.click(save());

    await saidAt(digits, words.setup.digitsBad);
    expect(api.setClientDocumentSetup).not.toHaveBeenCalled();
  });

  it(
    'says the other kind’s prefix is taken, at the prefix, and keeps what was typed',
    SLOW,
    async () => {
      const { api } = open();
      await typed('GH-');

      await user.click(save());

      expect(
        await screen.findByText(
          words.documents.prefixTaken.replace('{{other}}', words.settings.group.deliveries.name),
        ),
      ).toBeTruthy();
      expect(api.setClientDocumentSetup).toHaveBeenCalledTimes(1);
      expect((await prefix()).value).toBe('GH-');
    },
  );

  it(
    'says a save over a newer setup is refused and its reload reads again; while the reload fails the conflict stands',
    SLOW,
    async () => {
      const { api } = open(ORDERS, { cue: 'setClientDocumentSetup:409' });
      await typed('SO-');

      await user.click(save());

      expect((await screen.findByRole('alert')).textContent).toContain(words.setup.conflict);
      expect((await prefix()).value).toBe('SO-');
      api.getClientDocumentSetup.mockRejectedValueOnce(new ApiError(503));
      await user.click(screen.getByRole('button', { name: words.setup.conflictReload }));
      await waitFor(() => expect(api.getClientDocumentSetup).toHaveBeenCalledTimes(2));
      expect(screen.getByText(words.setup.conflict)).toBeTruthy();
      await user.click(screen.getByRole('button', { name: words.setup.conflictReload }));
      await waitFor(() => expect(screen.queryByText(words.setup.conflict)).toBeNull());
      expect(api.getClientDocumentSetup).toHaveBeenCalledTimes(3);
    },
  );

  it(
    'says a failure and a refusal and keeps what was typed, and a 401 opens the prompt',
    SLOW,
    async () => {
      const { api } = open();
      await typed('SO-');

      api.setClientDocumentSetup.mockRejectedValueOnce(new ApiError(503));
      await user.click(save());
      expect((await screen.findByRole('alert')).textContent).toContain(words.setup.saveFailed);
      expect((await prefix()).value).toBe('SO-');

      api.setClientDocumentSetup.mockRejectedValueOnce(new ApiError(403));
      await user.click(save());
      expect((await screen.findByRole('alert')).textContent).toContain(words.setup.saveFailed);

      api.setClientDocumentSetup.mockRejectedValueOnce(new ApiError(401));
      await user.click(save());
      expect(await screen.findByRole('dialog', { name: words.passkey.endedTitle })).toBeTruthy();
    },
  );

  it('is said so, with the way back, for a code that is no client', async () => {
    open('/operator/clients/nobody/order-setup');

    expect(await screen.findByText(words.operator.rootUnknown)).toBeTruthy();
    expect(wayBack(words.operator.back).getAttribute('href')).toBe('/operator/clients');
  });
});

describe('a client’s code format of delivery requests and its drivers’ departments', () => {
  it(
    'names the section, draws the codes and the departments that may drive as ticks, and no person',
    SLOW,
    async () => {
      const { api } = open(DELIVERIES);

      expect(
        await screen.findByRole('heading', {
          level: 2,
          name: words.settings.group.deliveries.name,
        }),
      ).toBeTruthy();
      expect((await prefix()).value).toBe('GH-');
      expect(await screen.findByText(words.drivers.title)).toBeTruthy();
      expect((await screen.findAllByRole('checkbox')).length).toBeGreaterThan(0);
      expect(api.getClientStaffSetup).toHaveBeenCalledWith(DEMO_CODE);
      // the console reads no person of a company: no line of names and no count of others
      expect(screen.queryByText(/^Drivers:/)).toBeNull();
      expect(api.staffCopy).not.toHaveBeenCalled();
    },
  );

  it(
    'saves a department ticked through the staff setup in the root’s place, whole, and says so',
    SLOW,
    async () => {
      const { api } = open(DELIVERIES);
      await prefix();
      const boxes = await screen.findAllByRole('checkbox');
      const start = boxes.map((box) => (box as HTMLInputElement).checked);

      await user.click(boxes[0]);
      await user.click(await screen.findByRole('button', { name: words.settings.save }));

      expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
      const [code, setup] = api.setClientStaffSetup.mock.calls[0];
      expect(code).toBe(DEMO_CODE);
      expect(setup.departments.length).toBe(start.length);
      expect(api.setClientDocumentSetup).not.toHaveBeenCalled();
    },
  );

  it(
    'says a failure of the drivers’ save and a conflict, its reload reading the staff setup again',
    SLOW,
    async () => {
      const { api } = open(DELIVERIES);
      await prefix();
      const boxes = await screen.findAllByRole('checkbox');
      await user.click(boxes[0]);

      api.setClientStaffSetup.mockRejectedValueOnce(new ApiError(503));
      await user.click(await screen.findByRole('button', { name: words.settings.save }));
      expect(await screen.findByText(words.setup.saveFailed)).toBeTruthy();

      api.setClientStaffSetup.mockRejectedValueOnce(new ApiError(403));
      await user.click(screen.getByRole('button', { name: words.settings.save }));
      expect(await screen.findByText(words.setup.saveFailed)).toBeTruthy();

      api.setClientStaffSetup.mockResolvedValueOnce({ kind: 'conflict' });
      await user.click(screen.getByRole('button', { name: words.settings.save }));
      await user.click(await screen.findByRole('button', { name: words.setup.conflictReload }));
      await waitFor(() => expect(api.getClientStaffSetup).toHaveBeenCalledTimes(2));
    },
  );

  it(
    'leaves the drivers out while the staff setup does not read, the codes’ form still drawn',
    SLOW,
    async () => {
      const { api } = open(DELIVERIES, {
        override: (spied) => spied.getClientStaffSetup.mockRejectedValue(new ApiError(503)),
      });

      expect((await prefix()).value).toBe('GH-');
      await waitFor(() => expect(api.getClientStaffSetup).toHaveBeenCalled());
      expect(screen.queryByText(words.drivers.title)).toBeNull();
    },
  );
});
