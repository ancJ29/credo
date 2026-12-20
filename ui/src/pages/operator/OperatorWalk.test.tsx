import { DEMO_JOIN_TOKEN } from '@credo/shared/demo';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { openApp } from '../../../tests/open';
import { DICTIONARIES } from '../../i18n';

/**
 * The walk spec's screens 5, 6 and 7, which it shoots right after the sign-in screen and before it
 * makes a client, and the join by the stack's link that the full run does before them, replayed on the fake with the real router: each opens at an address of its own,
 * is checked by whole labels, and is not waited for with anything but an expect.
 */
describe.each(['en', 'vi'] as const)('the operator’s screens 5 to 7, in %s', (language) => {
  const words = DICTIONARIES[language];
  const open = (path: string, cue?: string) => openApp(path, { language, cue, operator: true });

  it('Screen 5 lists the data set’s three clients, newest first, under the five sections', async () => {
    open('/operator/clients');

    expect(await screen.findByRole('heading', { level: 2, name: words.nav.clients })).toBeTruthy();
    expect(await screen.findByText('Bình An')).toBeTruthy();
    const menus = screen.getAllByRole('navigation', { name: words.nav.menu });
    expect(within(menus[0]).getAllByRole('link')).toHaveLength(5);
    expect(screen.queryByText('minh-phat')).toBeNull();
    // the waiting company's table (a heading row and its one row) above the clients' (a heading row and three),
    // each under its own heading
    expect(await screen.findByRole('heading', { name: words.operator.waitingTitle })).toBeTruthy();
    expect(screen.getByRole('heading', { name: words.operator.activeTitle })).toBeTruthy();
    expect(screen.getAllByRole('row')).toHaveLength(1 + 1 + 1 + 3);
  });

  it('Screen 6 is the coming-soon page, reached after the list without a reload', async () => {
    open('/operator/usage');

    expect(await screen.findByRole('heading', { level: 2, name: words.nav.usage })).toBeTruthy();
    expect(screen.getByText(words.operator.soon, { exact: true })).toBeTruthy();
  });

  it('Screen 7 says the list could not be loaded when the list answers 503 once', async () => {
    open('/operator/clients', 'listClients:503');

    expect((await screen.findByRole('alert')).textContent).toBe(words.common.loadFailed);
  });

  it('Screens 11 to 13 show the waiting company, ask before refusing it, and approve it into the list', async () => {
    const first = open('/operator/clients');
    expect(await screen.findByRole('heading', { name: words.operator.waitingTitle })).toBeTruthy();
    expect(await screen.findByText('Sơn Hà Vật Liệu')).toBeTruthy();
    first.unmount();

    const second = open('/operator/clients');
    const waitingRow = async () =>
      within(await screen.findByRole('row', { name: /Sơn Hà Vật Liệu/ }));
    await userEvent.click(
      (await waitingRow()).getByRole('button', { name: words.person.moreActs }),
    );
    await userEvent.click(
      (await waitingRow()).getByRole('menuitem', { name: words.operator.refuse }),
    );
    expect(
      screen.getByText(words.operator.refuseTitle.replace('{{name}}', 'Sơn Hà Vật Liệu')),
    ).toBeTruthy();
    second.unmount();

    open('/operator/clients');
    await userEvent.click(
      (await waitingRow()).getByRole('button', { name: words.operator.approve }),
    );
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: words.operator.approve,
      }),
    );
    // the sheet of what to send her, then "Done" and the line that says it
    const sheet = await screen.findByRole('dialog');
    expect(
      within(sheet).getByText(words.operator.approvedTitle.replace('{{name}}', 'Sơn Hà Vật Liệu')),
    ).toBeTruthy();
    await userEvent.click(within(sheet).getByRole('button', { name: words.parts.done }));
    expect(
      await screen.findByText(words.operator.approved.replace('{{name}}', 'Sơn Hà Vật Liệu')),
    ).toBeTruthy();
    // the approved company is in the list now, its name a press
    expect(await screen.findByRole('button', { name: 'Sơn Hà Vật Liệu' })).toBeTruthy();
  });

  it('Screens 30 to 33, which the full run takes in the company screen 3 made: the owner’s setup, filled, made, and the naming page', async () => {
    const vi = DICTIONARIES.vi;
    const typing = userEvent.setup({ delay: null });
    openApp('/orders', { language, firstSetup: 'open' });

    expect(
      await screen.findByRole('heading', { level: 2, name: vi.firstSetup.title }),
    ).toBeTruthy();
    expect(
      await screen.findAllByRole('textbox', { name: vi.firstSetup.departmentName }),
    ).toHaveLength(3);
    const remove = () => screen.getAllByRole('button', { name: vi.firstSetup.remove })[0];
    await typing.click(remove());
    await typing.click(remove());
    await typing.type(screen.getByRole('textbox', { name: vi.firstSetup.number }), '10');
    await typing.click(screen.getByRole('button', { name: vi.firstSetup.change }));
    const letters = screen.getByRole('textbox', { name: vi.firstSetup.letters });
    await typing.clear(letters);
    await typing.type(letters, 'nv-');
    const digits = screen.getByRole('textbox', { name: vi.setup.numberingDigits });
    await typing.clear(digits);
    await typing.type(digits, '3');
    expect(screen.getByText(vi.firstSetup.exampleYou.replace('{{code}}', 'NV-001'))).toBeTruthy();
    await typing.click(screen.getByRole('button', { name: 'Tạo 10 nhân viên' }));

    expect(await screen.findByText(vi.firstSetup.madeNext)).toBeTruthy();
    await typing.click(screen.getByRole('link', { name: vi.firstSetup.nameThem }));
    const first = await screen.findByRole('textbox', {
      name: vi.staffNames.boxOf.replace('{{code}}', 'NV-002'),
    });
    await typing.type(first, 'Trần Văn Hùng');
    await typing.click(screen.getByRole('button', { name: 'Lưu tên 1 người' }));
    expect(await screen.findByText('Đã lưu tên 1 người.')).toBeTruthy();
  });

  it('The join by the link, which the full run does first, ends on the dashboard with the handle kept on the device', async () => {
    const { device } = openApp(`/operator/join#${DEMO_JOIN_TOKEN}`, { language });
    expect(device.operatorAuthId()).toBeNull();

    await userEvent.click(await screen.findByRole('button', { name: words.passkey.makeButton }));

    expect(await screen.findByRole('heading', { level: 2, name: words.nav.clients })).toBeTruthy();
    expect(device.operatorAuthId()).toBeTruthy();
  });
});
