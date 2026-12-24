import { ALL_SHOWN, DEFAULT_FLOW, type FlowConfig } from '@credo/shared';
import { DEMO_CODE, DEMO_OWN_STATUSES } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { openApp } from '../../../tests/open';
import { ApiError } from '../../api';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.en;
const edit = words.flow.edit;
const user = userEvent.setup({ delay: null });
const NAME = 'Minh Phát';
const PATH = `/operator/clients/${DEMO_CODE}/flow`;
const open = (options: Parameters<typeof openApp>[1] = {}, path = PATH) =>
  openApp(path, { operator: true, ...options });

describe('a client’s statuses and rules, for the operator', () => {
  it('own-statuses#flow-screen: names the group, says it is saved in the root’s place, and leads back to the company', async () => {
    const { api } = open({
      override: (spied) =>
        spied.getSettingsShown.mockResolvedValue({
          shown: { ...ALL_SHOWN, customers: false },
          version: null,
        }),
    });

    expect(
      await screen.findByRole('heading', { level: 2, name: words.settings.group.flow.name }),
    ).toBeTruthy();
    expect(await screen.findByText(words.settings.rootTag)).toBeTruthy();
    expect(screen.queryByText(/in place of the root/)).toBeNull();
    expect(screen.getByRole('button', { name: words.person.edit })).toBeTruthy();
    expect(
      screen
        .getAllByRole('link', { name: NAME })
        .filter((one) => !one.hasAttribute('aria-current'))
        .map((one) => one.getAttribute('href')),
    ).toEqual([`/operator/clients/${DEMO_CODE}`]);
    expect(screen.queryByRole('button', { name: words.settings.save })).toBeNull();
    expect(api.getFlow).toHaveBeenCalledWith(DEMO_CODE);
  });

  it('own-statuses#flow-screen: reads a company that set nothing as the default, each of today’s statuses with its key', async () => {
    open();

    expect(await screen.findByText(words.flow.default)).toBeTruthy();
    expect(screen.getByRole('list', { name: words.flow.kind.order })).toBeTruthy();
    expect(screen.getAllByText('draft').length).toBeGreaterThan(0);
  });

  it('own-statuses#flow-screen: shows the company’s own statuses with each status’s key beside its word, the file’s', async () => {
    open({ ownStatuses: true });

    const orders = await screen.findByRole('list', { name: words.flow.kind.order });
    expect(screen.queryByText(words.flow.default)).toBeNull();
    expect(within(orders).getAllByText('on-the-way').length).toBeGreaterThan(0);
    expect(within(orders).getAllByText('On its way').length).toBeGreaterThan(0);
    expect(
      within(screen.getByRole('list', { name: words.flow.kind.request })).getAllByText('picked-up')
        .length,
    ).toBeGreaterThan(0);
  });

  it('own-statuses#flow-screen: says why a stored config is refused, in the settings file’s words, above the map as far as it can be drawn', async () => {
    open({
      override: (api) => {
        api.getFlow.mockResolvedValue({
          flow: DEFAULT_FLOW,
          version: 'v1',
          problem: 'unentered at order/fulfilled',
        });
      },
    });

    const message = await screen.findByRole('alert');
    expect(message.textContent).toBe(
      words.settings.file.flow
        .replace('{{why}}', words.settings.file.flowWhy.unentered)
        .replace('{{at}}', 'order/fulfilled'),
    );
    expect(screen.getByRole('list', { name: words.flow.kind.order })).toBeTruthy();
  });

  it('own-statuses#flow-screen: says a reason it has no word for as it is written, and a place that is not named as none', async () => {
    open({
      override: (api) => {
        api.getFlow.mockResolvedValue({ flow: DEFAULT_FLOW, version: 'v1', problem: 'newer' });
      },
    });

    const message = await screen.findByRole('alert');
    expect(message.textContent).toBe(
      words.settings.file.flow.replace('{{why}}', 'newer').replace('{{at}}', ''),
    );
  });

  it('flow-editor#13: adds a status for the company in the root’s place, saved over the version read and the client’s code, and read again with its key', async () => {
    const { api } = open();
    await screen.findByRole('list', { name: words.flow.kind.order });

    await user.click(screen.getByRole('button', { name: words.person.edit }));
    await user.click((await screen.findAllByRole('button', { name: /^Add a step after/ }))[1]);
    await user.type(
      await screen.findByRole('textbox', { name: words.setup.ownNameVi }),
      'Đã soạn hàng',
    );
    await user.click(screen.getByRole('button', { name: words.settings.save }));

    expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
    expect(api.setFlow).toHaveBeenCalledTimes(1);
    const [code, request] = api.setFlow.mock.calls[0];
    expect(code).toBe(DEMO_CODE);
    expect(request.version).toBeNull();
    expect(request.flow.kinds.order.statuses.map(({ key }) => key)).toContain('da-soan-hang');
    const orders = await screen.findByRole('list', { name: words.flow.kind.order });
    expect(within(orders).getAllByText('da-soan-hang').length).toBeGreaterThan(0);
  });

  it('flow-editor#13: keeps what was typed where the save fails, and shows the newer config of a conflict at the reload’s press', async () => {
    open({
      override: (api) => {
        api.setFlow.mockRejectedValueOnce(new ApiError(500, false)).mockResolvedValueOnce({
          kind: 'conflict',
          current: { flow: DEFAULT_FLOW, version: 'v9' },
        });
      },
    });
    await screen.findByRole('list', { name: words.flow.kind.order });
    await user.click(screen.getByRole('button', { name: words.person.edit }));
    await user.click((await screen.findAllByRole('button', { name: /^Add a step after/ }))[1]);
    await user.type(
      await screen.findByRole('textbox', { name: words.setup.ownNameVi }),
      'Đã soạn hàng',
    );

    await user.click(screen.getByRole('button', { name: words.settings.save }));
    expect(await screen.findByText(words.setup.saveFailed)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.settings.save }));
    expect(await screen.findByText(words.setup.conflict)).toBeTruthy();
    expect(
      screen.getByRole<HTMLInputElement>('textbox', { name: words.setup.ownNameVi }).value,
    ).toBe('Đã soạn hàng');

    await user.click(screen.getByRole('button', { name: words.setup.conflictReload }));
    await waitFor(() => expect(screen.queryByText(words.setup.conflict)).toBeNull());
    expect(screen.queryByRole('textbox', { name: words.setup.ownNameVi })).toBeNull();
  });

  it('flow-editor#13: saves over a stored config the check refuses, with its reason said while it is edited', async () => {
    const { api } = open({
      override: (spied) => {
        spied.getFlow.mockResolvedValue({
          flow: DEFAULT_FLOW,
          version: 'v1',
          problem: 'unentered at order/fulfilled',
        });
        spied.setFlow.mockResolvedValue({
          kind: 'saved',
          doc: { flow: DEFAULT_FLOW, version: 'v2' },
        });
      },
    });
    await screen.findByRole('alert');

    await user.click(screen.getByRole('button', { name: words.person.edit }));
    expect(screen.getAllByRole('alert').length).toBeGreaterThan(0);
    await user.click(await screen.findByRole('button', { name: words.settings.save }));

    expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
    expect(api.setFlow.mock.calls[0][1]).toEqual({ flow: DEFAULT_FLOW, version: 'v1' });
  });

  it('flow-editor#13: says in the save bar a bound a stored config is over and a reason the check itself gives of what would be sent', async () => {
    const many: FlowConfig = {
      ...DEFAULT_FLOW,
      kinds: {
        ...DEFAULT_FLOW.kinds,
        order: {
          statuses: Array.from({ length: 21 }, (_, at) => ({
            key: `s-${at}`,
            stage: 'confirmed',
            word: { vi: `Bước ${at}`, en: `Step ${at}` },
          })),
          moves: Array.from({ length: 21 }, (_, at): [string, string] => ['confirmed', `s-${at}`]),
        },
      },
    };
    open({
      override: (spied) => {
        spied.getFlow.mockResolvedValue({ flow: many, version: 'v1', problem: 'shape at x' });
      },
    });
    await screen.findByRole('alert');
    await user.click(screen.getByRole('button', { name: words.person.edit }));
    const bar = await screen.findByTestId('save-bar');
    expect(
      within(bar).getByText(
        edit.over.statuses
          .replace('{{max}}', '20')
          .replace('{{kind}}', words.flow.kind.order)
          .replace('{{count}}', '21'),
      ),
    ).toBeTruthy();
  });

  it('flow-editor#13: says the check’s own reason in the save bar for a stored word the page cannot mend', async () => {
    const odd: FlowConfig = {
      ...DEMO_OWN_STATUSES,
      kinds: {
        ...DEMO_OWN_STATUSES.kinds,
        order: { ...DEMO_OWN_STATUSES.kinds.order, goods: { confirmed: 'sold' } },
      },
    };
    open({
      override: (spied) => {
        spied.getFlow.mockResolvedValue({ flow: odd, version: 'v1', problem: 'goods-word at x' });
      },
    });
    await screen.findByRole('alert');
    await user.click(screen.getByRole('button', { name: words.person.edit }));
    const bar = await screen.findByTestId('save-bar');
    expect(within(bar).getByText(/order\/confirmed=sold/)).toBeTruthy();
  });

  it('own-statuses#flow-screen: says a company that is not in the list is not, with the way back', async () => {
    open({}, '/operator/clients/nothere/flow');

    expect(await screen.findByText(words.operator.rootUnknown)).toBeTruthy();
  });
});
