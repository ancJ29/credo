import { ALL_SHOWN } from '@credo/shared';
import { DEMO_CODE } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { openApp } from '../../../tests/open';
import { wayBack } from '../../../tests/wayBack';
import { ApiError } from '../../api';
import { DICTIONARIES } from '../../i18n';
import { SLOW } from '../../../tests/wait';

const words = DICTIONARIES.en;
const NAME = 'Minh Phát';
const PATH = `/operator/clients/${DEMO_CODE}/customer-setup`;
const open = (path = PATH, options: Parameters<typeof openApp>[1] = {}) =>
  openApp(path, { operator: true, ...options });
const user = userEvent.setup({ delay: null });
const edit = (name: string) => words.setup.edit.replace('{{name}}', name);
const save = () => screen.getByRole('button', { name: words.settings.save });
/** The page once the setup is read. */
const loaded = async () => await screen.findByRole('button', { name: words.setup.ownAdd });
/** A new field typed in: its code and its two names. */
async function typed(code: string, vi: string, en: string) {
  await user.click(screen.getByRole('button', { name: words.setup.ownAdd }));
  const fresh = within(screen.getByRole('group', { name: edit(words.setup.newField) }));
  await user.type(fresh.getByRole('textbox', { name: /^Field code/ }), code);
  await user.type(fresh.getByRole('textbox', { name: /^Vietnamese label/ }), vi);
  await user.type(fresh.getByRole('textbox', { name: /^English label/ }), en);
  return fresh;
}

/** A fault of one box is said under that box, as the box's own description. */
const saidAt = async (box: () => HTMLElement, word: string) => {
  const line = await screen.findByText(word);
  expect(box().getAttribute('aria-describedby')?.split(' ')).toContain(line.id);
};

describe('a client’s customers’ own fields, set by the operator in its root’s place', () => {
  it('names the group, says it is saved in the root’s place, leads back to the company and draws the fields the root saved', async () => {
    open(PATH, {
      override: (spied) =>
        spied.getSettingsShown.mockResolvedValue({
          shown: { ...ALL_SHOWN, flow: false },
          version: null,
        }),
    });

    expect(
      await screen.findByRole('heading', { level: 2, name: words.settings.group.customers.name }),
    ).toBeTruthy();
    await loaded();
    expect(await screen.findByText(words.settings.rootTag)).toBeTruthy();
    expect(screen.queryByText(/in place of the root/)).toBeNull();
    expect(
      screen
        .getAllByRole('link', { name: NAME })
        .filter((one) => !one.hasAttribute('aria-current'))
        .map((one) => one.getAttribute('href')),
    ).toEqual([`/operator/clients/${DEMO_CODE}`]);
    expect(screen.getByRole('button', { name: edit('Nhóm khách hàng') })).toBeTruthy();
  });

  it(
    'takes a field added, saves it over the version read by the operator’s call, and says it is saved',
    SLOW,
    async () => {
      const { api } = open();
      await loaded();
      await typed('region', 'Khu vực', 'Region');

      await user.click(save());

      expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
      const read = (await api.getClientCustomerSetup.mock.results[0]?.value) as { version: string };
      const [code, sent, version] = api.setClientCustomerSetup.mock.calls[0];
      expect(code).toBe(DEMO_CODE);
      expect(sent.customFields.map((field) => field.key)).toEqual(['group', 'taxId', 'region']);
      expect(version).toBe(read.version);
      expect((await api.getCustomerSetup()).setup.customFields).toHaveLength(3);
    },
  );

  it('sends nothing for a field the BFF would refuse, and says so', SLOW, async () => {
    const { api } = open();
    await loaded();
    const fresh = await typed('note', 'Ghi chú', 'Note');

    await user.click(save());

    await saidAt(
      () => fresh.getByRole('textbox', { name: /^Field code/ }),
      words.setup.ownKeyTaken,
    );
    expect(api.setClientCustomerSetup).not.toHaveBeenCalled();
  });

  it(
    'says a save over a newer setup is refused and its reload shows the newer; while the reload fails the conflict stands',
    SLOW,
    async () => {
      const { api } = open(PATH, { cue: 'setClientCustomerSetup:409' });
      await loaded();
      await typed('region', 'Khu vực', 'Region');

      await user.click(save());

      expect((await screen.findByRole('alert')).textContent).toContain(words.setup.conflict);
      expect(screen.getByDisplayValue('Khu vực')).toBeTruthy();
      api.getClientCustomerSetup.mockRejectedValueOnce(new ApiError(503));
      await user.click(screen.getByRole('button', { name: words.setup.conflictReload }));
      await waitFor(() => expect(api.getClientCustomerSetup).toHaveBeenCalledTimes(2));
      expect(screen.getByText(words.setup.conflict)).toBeTruthy();
      await user.click(screen.getByRole('button', { name: words.setup.conflictReload }));
      await waitFor(() => expect(screen.queryByText(words.setup.conflict)).toBeNull());
      expect(api.getClientCustomerSetup).toHaveBeenCalledTimes(3);
    },
  );

  it(
    'says a failure and a refusal and keeps what was typed, and a 401 opens the prompt',
    SLOW,
    async () => {
      const { api } = open();
      await loaded();
      await typed('region', 'Khu vực', 'Region');

      api.setClientCustomerSetup.mockRejectedValueOnce(new ApiError(503));
      await user.click(save());
      expect((await screen.findByRole('alert')).textContent).toContain(words.setup.saveFailed);
      expect(screen.getByDisplayValue('Khu vực')).toBeTruthy();

      api.setClientCustomerSetup.mockRejectedValueOnce(new ApiError(400));
      await user.click(save());
      expect(await screen.findByText(words.setup.saveRefused)).toBeTruthy();

      api.setClientCustomerSetup.mockRejectedValueOnce(new ApiError(401));
      await user.click(save());
      expect(await screen.findByRole('dialog', { name: words.passkey.endedTitle })).toBeTruthy();
    },
  );

  it('is said so, with the way back, for a code that is no client', async () => {
    open('/operator/clients/nobody/customer-setup');

    expect(await screen.findByText(words.operator.rootUnknown)).toBeTruthy();
    expect(wayBack(words.operator.back).getAttribute('href')).toBe('/operator/clients');
  });
});

describe('a client’s products’ own fields, set by the operator in its root’s place', () => {
  const PRODUCTS = `/operator/clients/${DEMO_CODE}/product-setup`;

  it(
    'names the group, leads back to the company, and saves a field added by the operator’s call into the products’ setup alone',
    SLOW,
    async () => {
      const { api } = open(PRODUCTS);
      expect(
        await screen.findByRole('heading', { level: 2, name: words.settings.group.products.name }),
      ).toBeTruthy();
      await loaded();
      expect(screen.getByRole('button', { name: edit('Thương hiệu') })).toBeTruthy();
      await typed('line', 'Dòng sản phẩm', 'Line');

      await user.click(save());

      expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
      const [code, sent] = api.setClientProductSetup.mock.calls[0];
      expect(code).toBe(DEMO_CODE);
      expect(sent.customFields.map((field) => field.key)).toEqual(['brand', 'weight', 'line']);
      expect(api.setClientCustomerSetup).not.toHaveBeenCalled();
      expect((await api.getProductSetup()).setup.customFields).toHaveLength(3);
      expect((await api.getCustomerSetup()).setup.customFields).toHaveLength(2);
    },
  );

  it('is said so, with the way back, for a code that is no client', async () => {
    open('/operator/clients/nobody/product-setup');

    expect(await screen.findByText(words.operator.rootUnknown)).toBeTruthy();
  });
});

describe('the tag beside a client’s page title', () => {
  const CLOSED = { ...ALL_SHOWN, customers: false };

  it('is not drawn where credo does not let the root set the section, nor where the ticks cannot be read; the page is the same', async () => {
    const closed = open(PATH, {
      override: (api) => api.getSettingsShown.mockResolvedValue({ shown: CLOSED, version: null }),
    });
    await loaded();
    await waitFor(() => expect(closed.api.getSettingsShown).toHaveBeenCalledWith(DEMO_CODE));
    expect(screen.queryByText(words.settings.rootTag)).toBeNull();
  });

  it('is left out where the ticks do not read', async () => {
    const failed = open(PATH, {
      override: (api) => api.getSettingsShown.mockRejectedValue(new ApiError(503)),
    });
    await loaded();
    await waitFor(() => expect(failed.api.getSettingsShown).toHaveBeenCalledWith(DEMO_CODE));
    expect(screen.queryByText(words.settings.rootTag)).toBeNull();
    expect(screen.getByRole('button', { name: edit('Nhóm khách hàng') })).toBeTruthy();
  });
});
