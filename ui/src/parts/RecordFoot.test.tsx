import { DEMO_CUSTOMERS, DEMO_DELIVERIES, DEMO_TODAY } from '@credo/shared/demo';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { openApp, type Spied } from '../../tests/open';
import { unhurried } from '../../tests/taps';
import { SLOW } from '../../tests/wait';
import { atWidth } from '../../tests/width';
import { type Api, ApiError } from '../api';
import { DICTIONARIES } from '../i18n';

const words = DICTIONARIES.en;
const user = userEvent.setup({ delay: null });
beforeEach(unhurried);

const LAN = 'EMP-0001';
const waiting = DEMO_DELIVERIES.find((one) => one.state === 'waiting' && one.day === DEMO_TODAY)!;
const foot = () => within(screen.getByTestId('page-foot'));
const top = () => within(screen.getByTestId('record-top'));

/** The company lets a customer follow their orders by a link. */
const follows = (spied: Spied, original: Api) =>
  spied.getConfig.mockImplementation(async () => {
    const held = await original.getConfig();
    return { ...held, config: { ...held.config, customerTracking: { on: true } } };
  });

describe('a customer’s page on a phone', () => {
  it('holds "Edit" at its foot and the link to follow in "⋯"; edited, no foot', async () => {
    atWidth('phone');
    openApp(`/customers/${DEMO_CUSTOMERS[0].id}`, { override: follows });
    await screen.findByTestId('page-foot', undefined, SLOW);

    await user.click(top().getByRole('button', { name: words.person.moreActs }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: words.track.send }),
    );
    expect(await screen.findByRole('dialog', { name: new RegExp(words.track.title) })).toBeTruthy();
    cleanup();

    openApp(`/customers/${DEMO_CUSTOMERS[0].id}`, { override: follows });
    await screen.findByTestId('page-foot', undefined, SLOW);
    await user.click(foot().getByRole('button', { name: words.person.edit }));

    expect(screen.queryByTestId('page-foot')).toBeNull();
    expect(top().getByRole('button', { name: words.person.stopEdit })).toBeTruthy();
    expect(top().queryByRole('link')).toBeNull();
  });
});

describe('a delivery note’s page on a phone, by a company with its own steps', () => {
  const open = (override?: (spied: Spied, original: Api) => void) => {
    atWidth('phone');
    return openApp(`/deliveries/${waiting.id}`, {
      as: LAN,
      ownStatuses: true,
      ...(override ? { override } : {}),
    });
  };

  it('moves the note by the press at its foot, which is not in the page', async () => {
    const { api } = open();
    await screen.findByTestId('page-foot', undefined, SLOW);

    await user.click(foot().getByRole('button', { name: 'Picked up' }));

    await waitFor(() => expect(api.moveDeliveryStatus).toHaveBeenCalledOnce());
    expect(await screen.findByText('On its way')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: words.orders.requestActs })).toHaveLength(1);
  });

  it('says over the press what it was refused with', async () => {
    open((spied) => spied.moveDeliveryStatus.mockRejectedValue(new ApiError(503)));
    await screen.findByTestId('page-foot', undefined, SLOW);

    await user.click(foot().getByRole('button', { name: 'Picked up' }));

    expect(await foot().findByText(words.orders.statusMoveFailed)).toBeTruthy();
  });
});
