import { ULID } from '@credo/shared';
import { DEMO_CODE, DEMO_MADE_TAG } from '@credo/shared/demo';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { pressCompanyCard } from '../../../tests/clientMenu';
import { wayBack } from '../../../tests/wayBack';
import { openApp } from '../../../tests/open';
import { ApiError } from '../../api';
import { DICTIONARIES } from '../../i18n';
import { newVersion } from '../../ids';
import { SAVED_SHOWN_MS } from '../../settingsGroups';

const words = DICTIONARIES.en;
const PATH = `/operator/clients/${DEMO_CODE}/staff`;
const open = (options: Parameters<typeof openApp>[1] = {}) =>
  openApp(PATH, { operator: true, ...options });

const box = async (name: string | RegExp) =>
  await screen.findByRole<HTMLInputElement>('checkbox', { name });
const photo = () => box(new RegExp(`^${words.setup.fieldPhoto}`));
const personal = () => box(new RegExp(`^${words.setup.fieldPersonal}`));
const address = () => box(words.setup.fieldAddress);
const save = () => screen.getByRole('button', { name: words.settings.save });
const bar = () => screen.queryByTestId('save-bar');

const NOW = (over: object, version: string = DEMO_MADE_TAG) => ({
  switches: {
    avatar: false,
    personalPhone: false,
    shortName: false,
    idCard: false,
    licence: false,
    birthDate: false,
    startDate: false,
    address: false,
    ...over,
  },
  version,
});

describe('what credo switches on for a company’s people', () => {
  afterEach(() => vi.useRealTimers());

  it('names its fields, not "information", with one way back above the title to Staff and the line on how it saves', async () => {
    open();
    await photo();

    expect(words.operator.staffSwitches).toBe('Staff record fields');
    expect(
      screen
        .getAllByRole('link', { name: words.settings.group.staff.name })
        .filter((one) => !one.hasAttribute('aria-current'))
        .map((one) => one.getAttribute('href')),
    ).toEqual([`/operator/clients/${DEMO_CODE}/staff-setup`]);
    expect(screen.queryByRole('link', { name: words.parts.cancel })).toBeNull();
    expect(bar()).toBeNull();
  });

  it('titles its ticks by the word their row stands under on the staff page, and has no link to the custom fields (they are a section of that page)', async () => {
    const vi_ = DICTIONARIES.vi;
    open({ language: 'vi' });
    await screen.findByRole('checkbox', { name: new RegExp(`^${vi_.setup.fieldPhoto}`) });

    const section = screen
      .getByRole('heading', { level: 3, name: vi_.setup.extraTitle })
      .closest('section');
    expect(section?.dataset.split).toBe('true');
    expect(section?.querySelectorAll('input[type="checkbox"]').length).toBeGreaterThan(0);
    expect(screen.queryByRole('link', { name: vi_.setup.ownTitle })).toBeNull();
    expect(bar()).toBeNull();
  });

  it('shows the root’s save bar naming each tick that differs, Undo takes it away, and the mark stays four seconds after a save', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    open();
    await userEvent.click(await photo());
    await userEvent.click(await address());

    expect(
      within(bar()!).getByText(
        words.settings.dirtyMany
          .replace('{{count}}', '2')
          .replace('{{group}}', words.operator.staffSwitches)
          .replace('{{fields}}', `${words.setup.fieldPhoto}, ${words.setup.fieldAddress}`),
      ),
    ).toBeTruthy();
    await userEvent.click(within(bar()!).getByRole('button', { name: words.settings.undo }));
    expect(bar()).toBeNull();
    expect((await photo()).checked).toBe(true);

    await userEvent.click(await photo());
    await userEvent.click(save());
    expect((await screen.findByRole('status')).textContent).toBe(words.settings.savedMark);
    expect(bar()).toBeNull();
    act(() => void vi.advanceTimersByTime(SAVED_SHOWN_MS + 100));
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
  });

  it('Opens from the Staff row of the company’s page, then the row inside it, to a page titled by that row and leading back to Staff', async () => {
    openApp('/operator/clients', { operator: true });
    await pressCompanyCard(DEMO_CODE, words.settings.group.staff.name);
    await userEvent.click(
      await screen.findByRole('link', { name: new RegExp(`^${words.operator.staffSwitches}`) }),
    );

    expect(
      await screen.findByRole('heading', { level: 2, name: words.operator.staffSwitches }),
    ).toBeTruthy();
    expect(
      screen
        .getAllByRole('link', { name: words.settings.group.staff.name })
        .filter((one) => !one.hasAttribute('aria-current'))
        .map((one) => one.getAttribute('href')),
    ).toEqual([`/operator/clients/${DEMO_CODE}/staff-setup`]);
  });

  it('Each tick is as the company has it: the group ticked when every personal item is, a dash when some are, empty when none', async () => {
    // the demo company has them all on, as its setup left them
    open();
    expect((await photo()).checked).toBe(true);
    expect((await personal()).checked).toBe(true);
    expect((await personal()).indeterminate).toBe(false);
    expect((await address()).checked).toBe(true);
  });

  it('shows a dash for some personal items and an empty group for none', async () => {
    const some = open({
      override: (api) => api.getStaffSwitches.mockResolvedValue(NOW({ address: true })),
    });
    expect((await personal()).indeterminate).toBe(true);
    expect((await photo()).checked).toBe(false);
    some.unmount();

    open({ override: (api) => api.getStaffSwitches.mockResolvedValue(NOW({})) });
    expect((await personal()).checked).toBe(false);
    expect((await personal()).indeterminate).toBe(false);
  });

  it('A save sends the ticks with the version read, says saved, and the next save carries the new version', async () => {
    const { api } = open();
    await userEvent.click(await photo());
    await userEvent.click(await box(words.setup.fieldPersonalPhone));
    await userEvent.click(await address());
    await userEvent.click(save());

    expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
    expect(api.setStaffSwitches).toHaveBeenCalledWith(DEMO_CODE, {
      switches: {
        avatar: false,
        personalPhone: false,
        shortName: true,
        idCard: true,
        licence: true,
        birthDate: true,
        startDate: true,
        address: false,
      },
      version: DEMO_MADE_TAG,
    });
    expect((await photo()).checked).toBe(false);

    await userEvent.click(await photo());
    await userEvent.click(save());
    await waitFor(() => expect(api.setStaffSwitches).toHaveBeenCalledTimes(2));
    expect(api.setStaffSwitches.mock.calls[1]?.[1].version).toMatch(ULID);
    expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
  });

  it('draws the short name first, then the photo and the second phone, the personal items in the mock’s order with the note of who sees them, and saves each tick', async () => {
    const { api } = open({
      override: (held) => held.getStaffSwitches.mockResolvedValue(NOW({})),
    });
    await box(words.setup.fieldShortName);
    // the short name, the photo, the second phone, the group and its five items
    const all = screen.getAllByRole('checkbox');
    expect(all).toHaveLength(9);
    expect(all[0]).toBe(await box(words.setup.fieldShortName));

    for (const word of [
      words.setup.fieldShortName,
      words.setup.fieldIdCard,
      words.setup.fieldLicence,
    ]) {
      expect((await box(word)).checked).toBe(false);
      await userEvent.click(await box(word));
    }
    await userEvent.click(save());

    expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
    expect(api.setStaffSwitches.mock.calls[0]?.[1].switches).toMatchObject({
      shortName: true,
      idCard: true,
      licence: true,
      avatar: false,
    });
  });

  it('Pressing the group ticks every personal item, or clears them all when all were ticked', async () => {
    open({ override: (api) => api.getStaffSwitches.mockResolvedValue(NOW({ address: true })) });
    await userEvent.click(await personal());
    expect((await address()).checked).toBe(true);
    expect((await box(words.setup.fieldBirthDate)).checked).toBe(true);
    await userEvent.click(await personal());
    expect((await address()).checked).toBe(false);
  });

  it('A save over a newer one keeps what was ticked and says so; their version is shown on a press', async () => {
    open({
      override: (api) =>
        api.setStaffSwitches.mockResolvedValue({
          kind: 'conflict',
          current: NOW({ address: true }, newVersion()),
        }),
    });
    await userEvent.click(await address());
    await userEvent.click(save());

    expect(await screen.findByText(words.operator.switchesConflict)).toBeTruthy();
    expect((await photo()).checked).toBe(true);
    expect((await address()).checked).toBe(false);

    await userEvent.click(screen.getByRole('button', { name: words.operator.ticksReload }));
    expect((await photo()).checked).toBe(false);
    expect((await address()).checked).toBe(true);
    expect(screen.queryByText(words.operator.switchesConflict)).toBeNull();
    expect(bar()).toBeNull();
  });

  it('A save over a newer one, then "Hoàn tác": the ticks are theirs, as when their version is pressed', async () => {
    open({
      override: (api) =>
        api.setStaffSwitches.mockResolvedValue({
          kind: 'conflict',
          current: NOW({ address: true }, newVersion()),
        }),
    });
    await userEvent.click(await address());
    await userEvent.click(save());
    expect(await screen.findByText(words.operator.switchesConflict)).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: words.settings.undo }));

    expect((await photo()).checked).toBe(false);
    expect((await address()).checked).toBe(true);
    expect(screen.queryByText(words.operator.switchesConflict)).toBeNull();
    expect(bar()).toBeNull();
  });

  it('A failed save keeps the ticks, and says it did not save', async () => {
    open({ cue: 'setStaffSwitches:503' });
    await userEvent.click(await photo());
    await userEvent.click(save());

    expect(await screen.findByText(words.operator.switchesFailed)).toBeTruthy();
    expect((await photo()).checked).toBe(false);
  });

  it('A 401 on the save opens the prompt over the page, the ticks kept', async () => {
    const { api } = open({
      override: (spied) => spied.setStaffSwitches.mockRejectedValue(new ApiError(401)),
    });
    await userEvent.click(await photo());
    await userEvent.click(save());

    expect(await screen.findByRole('dialog', { name: words.passkey.endedTitle })).toBeTruthy();
    expect(api.setStaffSwitches).toHaveBeenCalledOnce();
    expect((await photo()).checked).toBe(false);
  });

  it('An unknown code is not found, with the way back', async () => {
    openApp('/operator/clients/nobody/staff', { operator: true });

    expect(await screen.findByText(words.operator.rootUnknown)).toBeTruthy();
    expect(wayBack(words.operator.back).getAttribute('href')).toBe('/operator/clients');
  });
});
