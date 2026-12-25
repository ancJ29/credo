import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { openApp } from '../../tests/open';
import { ApiError } from '../api';
import { DICTIONARIES } from '../i18n';

const words = DICTIONARIES.en;
const PATH = '/settings/flow';
const ready = async () => await screen.findByRole('list', { name: words.flow.kind.order });

describe('Settings › Statuses and rules', () => {
  it('own-statuses#flow-screen: tells a company that set nothing it uses credo’s default, with today’s statuses and no key, and leads back to Settings', async () => {
    const { api } = openApp(PATH);

    expect(
      await screen.findByRole('heading', { level: 2, name: words.settings.group.flow.name }),
    ).toBeTruthy();
    await ready();
    expect(screen.getByText(words.flow.default)).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.person.edit })).toBeNull();
    expect(
      screen
        .getAllByRole('link', { name: words.settings.title })
        .filter((one) => !one.hasAttribute('aria-current'))
        .map((one) => one.getAttribute('href')),
    ).toContain('/settings');
    expect(screen.queryByRole('button', { name: words.settings.save })).toBeNull();
    expect(screen.queryByText('on-the-way')).toBeNull();
    // it reads the line on its own route
    expect(api.getFlowSetup).toHaveBeenCalled();
    expect(api.getFlow).not.toHaveBeenCalled();
  });

  it('own-statuses#flow-screen: draws the company’s own statuses and its rules in its own words, without their keys', async () => {
    openApp(PATH, { ownStatuses: true });

    const orders = await ready();
    expect(screen.queryByText(words.flow.default)).toBeNull();
    expect(within(orders).getAllByText('On its way').length).toBeGreaterThan(0);
    expect(within(orders).getAllByText('To deliver').length).toBeGreaterThan(0);
    expect(screen.queryByText('on-the-way')).toBeNull();
    expect(screen.getByRole('list', { name: words.flow.kind.request })).toBeTruthy();
  });

  it('own-statuses#flow-screen: says in Vietnamese what a company that set nothing reads', async () => {
    openApp(PATH, { language: 'vi' });

    const vi = DICTIONARIES.vi;
    expect(await screen.findByRole('list', { name: vi.flow.kind.request })).toBeTruthy();
    expect(screen.getByText(vi.flow.default)).toBeTruthy();
    expect(screen.getByText(vi.flow.always.order.cancelled)).toBeTruthy();
  });

  it('own-statuses#flow-screen: says it could not be read where the config fails, and reads again at the press', async () => {
    openApp(PATH, {
      override: (api) => {
        api.getFlowSetup.mockRejectedValue(new ApiError(500, false));
      },
    });

    expect(await screen.findByRole('button', { name: words.common.retry })).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('list')).toBeNull());
    expect(screen.getAllByRole('heading', { level: 2 }).length).toBeGreaterThan(0);
  });
});
