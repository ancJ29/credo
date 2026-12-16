import { DEFAULT_FLOW } from '@credo/shared';
import { DEMO_CODE } from '@credo/shared/demo';
import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { openApp } from '../../../tests/open';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.en;
const NAME = 'Minh Phát';
const PATH = `/operator/clients/${DEMO_CODE}/flow`;
const open = (options: Parameters<typeof openApp>[1] = {}, path = PATH) =>
  openApp(path, { operator: true, ...options });

describe('a client’s statuses and rules, for the operator', () => {
  it('own-statuses#flow-screen: names the group, says it is read only and where it is changed, and leads back to the company', async () => {
    const { api } = open();

    expect(
      await screen.findByRole('heading', { level: 2, name: words.settings.group.flow.name }),
    ).toBeTruthy();
    expect(screen.getByText(words.flow.readOnlyConsole)).toBeTruthy();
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
    expect(screen.getByRole('table', { name: words.flow.kind.order })).toBeTruthy();
    expect(screen.getAllByText('draft').length).toBeGreaterThan(0);
  });

  it('own-statuses#flow-screen: shows the company’s own statuses with each status’s key beside its word, the file’s', async () => {
    open({ ownStatuses: true });

    const orders = await screen.findByRole('table', { name: words.flow.kind.order });
    expect(screen.queryByText(words.flow.default)).toBeNull();
    expect(within(orders).getAllByText('on-the-way').length).toBeGreaterThan(0);
    expect(within(orders).getAllByText('On its way').length).toBeGreaterThan(0);
    expect(
      within(screen.getByRole('table', { name: words.flow.kind.request })).getAllByText('picked-up')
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
    expect(screen.getByRole('table', { name: words.flow.kind.order })).toBeTruthy();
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

  it('own-statuses#flow-screen: says a company that is not in the list is not, with the way back', async () => {
    open({}, '/operator/clients/nothere/flow');

    expect(await screen.findByText(words.operator.rootUnknown)).toBeTruthy();
  });
});
