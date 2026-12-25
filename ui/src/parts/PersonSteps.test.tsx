import { DEFAULT_LINE, type PressList, type Presses } from '@credo/shared';
import { DEMO_EMPLOYEES, DEMO_STAFF_SETUP } from '@credo/shared/demo';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { byRoot, changeCopy, openApp, type Spied } from '../../tests/open';
import { atWidth, hideByWidthNow } from '../../tests/width';
import { type Api, ApiError } from '../api';
import type { DeviceStore } from '../device';
import { DICTIONARIES } from '../i18n';

const words = DICTIONARIES.vi;
const who = words.flow.who;
const user = userEvent.setup({ delay: null });
const [KHO] = DEMO_STAFF_SETUP.departments;
const inKho = DEMO_EMPLOYEES.find((one) => !one.archived && one.department?.id === KHO.id)!;
const list = (named: Partial<PressList> = {}): PressList => ({
  departments: [],
  people: [],
  without: [],
  ...named,
});
const limited = (presses: Presses) => (_spied: Spied, original: Api, device: DeviceStore) =>
  void byRoot(device, () => original.savePresses({ presses, version: null }));
const rights = async () =>
  await user.click(await screen.findByRole('tab', { name: words.person.tab.permissions }));
const stepsLine = (steps: string) => who.steps.replace('{{steps}}', steps);

beforeEach(hideByWidthNow);

describe('one place, never two: a person and a department where a step is limited', () => {
  it('says on a person’s rights the steps that name them, by their buttons, with the way there', async () => {
    atWidth('wide');
    openApp(`/staff/${inKho.id}`, {
      language: 'vi',
      override: limited({
        'order/draft': list({ departments: [KHO.id] }),
        'order/cancelled': list({ departments: [KHO.id], without: [inKho.id] }),
        'request/waiting': list({ people: [inKho.id] }),
      }),
    });
    await rights();

    expect(
      await screen.findByText(
        stepsLine(`${words.flow.button.order.reopen}, ${words.orders.confirm}`),
      ),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: who.setAt }).getAttribute('href')).toBe(
      '/settings/flow',
    );
  });

  it('says a driver’s own step for a person who may deliver and nothing more', async () => {
    atWidth('wide');
    openApp(`/staff/${inKho.id}`, {
      language: 'vi',
      override: (spied, original, device) => {
        limited({ 'request/left': list({ people: [inKho.id] }) })(spied, original, device);
        changeCopy(spied, original, ({ setup, people }) => ({
          setup,
          people: people.map((doc) => ({
            ...doc,
            employee: {
              ...doc.employee,
              permissions: { 'deliveries.canView': false, 'deliveries.canDeliver': true },
            },
          })),
        }));
      },
    });
    await rights();

    expect(await screen.findByText(stepsLine(DEFAULT_LINE.left!.note.act!.vi))).toBeTruthy();
  });

  it('says a dash for a person no list names', async () => {
    atWidth('wide');
    openApp(`/staff/${inKho.id}`, {
      language: 'vi',
      override: limited({ 'order/draft': list() }),
    });
    await rights();

    expect(await screen.findByText(stepsLine('—'))).toBeTruthy();
  });

  it('reads a person in no department and no position by their own name on a list', async () => {
    atWidth('wide');
    openApp(`/staff/${inKho.id}`, {
      language: 'vi',
      override: (spied, original, device) => {
        limited({ 'order/draft': list({ people: [inKho.id] }) })(spied, original, device);
        changeCopy(spied, original, ({ setup, people }) => ({
          setup,
          people: people.map((doc) => ({
            ...doc,
            employee: {
              ...doc.employee,
              department: null,
              position: null,
              permissions: { 'orders.canView': true },
            },
          })),
        }));
      },
    });
    await rights();

    expect(await screen.findByText(stepsLine(words.flow.button.order.reopen))).toBeTruthy();
  });

  it('says nothing where no step is limited, and asks for no list', async () => {
    atWidth('wide');
    const { api } = openApp(`/staff/${inKho.id}`, { language: 'vi' });
    await rights();

    expect(await screen.findByRole('group', { name: words.person.permissions })).toBeTruthy();
    expect(screen.queryByRole('link', { name: who.setAt })).toBeNull();
    expect(api.getPresses).not.toHaveBeenCalled();
  });

  it('says nothing, and reads nobody again, where the lists are refused', async () => {
    atWidth('wide');
    const { api } = openApp(`/staff/${inKho.id}`, {
      language: 'vi',
      override: (spied, original, device) => {
        limited({ 'order/draft': list() })(spied, original, device);
        spied.getPresses.mockRejectedValue(new ApiError(403));
      },
    });
    await rights();

    await waitFor(() => expect(api.getPresses).toHaveBeenCalled());
    expect(screen.queryByRole('link', { name: who.setAt })).toBeNull();
    expect(screen.getByRole('group', { name: words.person.permissions })).toBeTruthy();
  });

  it('says on a department’s rights that a step with people chosen follows the step', async () => {
    atWidth('wide');
    openApp('/settings/staff', { language: 'vi', override: limited({ 'order/draft': list() }) });
    await user.click(
      await screen.findByRole('button', { name: words.setup.edit.replace('{{name}}', KHO.name) }),
    );

    expect(await screen.findByText(who.byStep)).toBeTruthy();
  });

  it('says nothing of it on a company that limits no step', async () => {
    atWidth('wide');
    openApp('/settings/staff', { language: 'vi' });
    await user.click(
      await screen.findByRole('button', { name: words.setup.edit.replace('{{name}}', KHO.name) }),
    );

    expect(await screen.findByText(words.setup.permsDepartment)).toBeTruthy();
    expect(screen.queryByText(who.byStep)).toBeNull();
  });
});
