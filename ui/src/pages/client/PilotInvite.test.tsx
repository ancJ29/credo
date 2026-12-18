import { parseQr } from '@credo/shared';
import { DEMO_CODE, DEMO_EMPLOYEES, DEMO_SERVICES, DEMO_TODAY } from '@credo/shared/demo';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { openApp } from '../../../tests/open';
import { atWidth } from '../../../tests/width';
import { App } from '../../App';
import { ApiError } from '../../api';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const starting = (word: string) => new RegExp(`^${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);

// The warehouse member of the data set, whose one-time code the fake holds: a link as an invitation carries it.
const WHO = DEMO_EMPLOYEES.find((person) => person.code === 'EMP-0004')!;
const LINK = `/login?invite=${WHO.id}.fake-qr-secret-0001&client-code=${DEMO_CODE}`;
const enter = () => screen.findByRole('button', { name: words.inviteSignIn.enter });
const title = (company: string) => words.inviteSignIn.title.replace('{{company}}', company);

/** What the router says about the address, for a test to read. */
function Where() {
  const { pathname, search } = useLocation();
  return <output aria-label="address">{`${pathname}${search}`}</output>;
}
const address = () => screen.getByLabelText('address').textContent;

const open = (path: string, options: Parameters<typeof openApp>[1] = {}) =>
  openApp(path, { out: true, language: 'vi', beside: <Where />, ...options });

describe('the page an invitation’s link opens', () => {
  it('opened and not pressed, it asks the server for nothing and shows the company and the one button', async () => {
    atWidth('phone');
    const { api } = open(LINK);

    expect(await enter()).toBeTruthy();
    expect(screen.getByText(title('Minh Phát'))).toBeTruthy();
    expect(screen.getByText(words.inviteSignIn.text)).toBeTruthy();
    expect(api.signInQr).not.toHaveBeenCalled();
    // it names no person
    expect(screen.queryByText(new RegExp(WHO.name))).toBeNull();
  });

  it('pressed, it signs the person in with the link’s person and secret, and the address is cleared', async () => {
    atWidth('phone');
    const { api, device } = open(LINK);

    await user.click(await enter());

    await waitFor(() => expect(device.authId()).not.toBeNull());
    expect(api.signInQr).toHaveBeenCalledTimes(1);
    expect(api.signInQr).toHaveBeenCalledWith(WHO.id, 'fake-qr-secret-0001');
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: words.inviteSignIn.enter })).toBeNull(),
    );
    await waitFor(() => expect(address()).not.toContain('invite'));
  });

  it('a phone already signed in goes straight to the app, spends nothing and clears the address', async () => {
    atWidth('phone');
    const { api } = open(LINK, { out: false });

    await waitFor(() => expect(address()).not.toContain('invite'));
    expect(screen.queryByRole('button', { name: words.inviteSignIn.enter })).toBeNull();
    expect(api.signInQr).not.toHaveBeenCalled();
  });

  it('a link already spent, old or replaced says it no longer works, and leads to the password sign-in', async () => {
    atWidth('phone');
    const { api } = open(LINK, {
      override: (spied) => spied.signInQr.mockRejectedValue(new ApiError(401)),
    });

    await user.click(await enter());

    expect(await screen.findByText(words.inviteSignIn.refusedTitle)).toBeTruthy();
    expect(screen.getByText(words.inviteSignIn.refusedText)).toBeTruthy();
    expect(api.signInQr).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: words.qrSignIn.password }));
    expect(await screen.findByLabelText(starting(words.auth.username))).toBeTruthy();
  });

  it('a link that does not read is refused at once, with no call', async () => {
    atWidth('phone');
    const { api } = open(`/login?invite=not-a-link&client-code=${DEMO_CODE}`);

    expect(await screen.findByText(words.inviteSignIn.refusedTitle)).toBeTruthy();
    expect(api.signInQr).not.toHaveBeenCalled();
  });

  it('with the service down it says so, and a retry brings the invitation back to be pressed again', async () => {
    atWidth('phone');
    const { api, device } = open(LINK, {
      override: (spied, original) =>
        spied.signInQr
          .mockRejectedValueOnce(new ApiError(null))
          .mockImplementation((id, secret) => original.signInQr(id, secret)),
    });

    await user.click(await enter());
    expect(await screen.findByText(words.common.unavailable)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.common.retry }));

    await user.click(await enter());
    await waitFor(() => expect(device.authId()).not.toBeNull());
    expect(api.signInQr).toHaveBeenCalledTimes(2);
  });
});

describe('the owner adds Tuấn and sends him one message, on a phone', () => {
  it('added, the message, its link opened on another device, the home page, then spent', async () => {
    atWidth('phone');
    const { api, device } = openApp('/staff/new', { empty: true, noStaff: true, language: 'vi' });

    // 1. the owner adds Tuấn by his name
    await user.type(await screen.findByLabelText(starting(words.addPerson.name)), 'Tuấn');
    await user.click(screen.getByRole('button', { name: words.addPerson.submit }));

    // 2. the window with the message, in place of today's answer
    const message = await screen.findByRole<HTMLTextAreaElement>('textbox', {
      name: words.invite.message,
    });
    expect(screen.getByRole('dialog', { name: starting('Đã thêm Tuấn') })).toBeTruthy();
    expect(message.value).toContain('Minh Phát');
    // no word about a department, in the window or in the message
    expect(screen.queryByText(/phòng ban/i)).toBeNull();
    expect(message.value).not.toMatch(/phòng ban/i);
    expect(screen.getByRole('button', { name: words.invite.copy })).toBeTruthy();
    expect(screen.getByRole('button', { name: new RegExp(words.invite.byPassword) })).toBeTruthy();
    const link = new URL(message.value.split('\n').at(-1)!);
    expect(parseQr(link.searchParams.get('invite'))).not.toBeNull();
    expect(link.search.endsWith(`client-code=${DEMO_CODE}`)).toBe(true);

    // 3. his phone: the owner's device is left, and the link is opened where nobody is signed in
    cleanup();
    device.clearAuthId();
    const second = () =>
      render(
        <MemoryRouter initialEntries={[`${link.pathname}${link.search}`]}>
          <App
            api={api}
            device={device}
            passkeys={{} as never}
            build={DEMO_SERVICES.build}
            today={() => DEMO_TODAY}
            shrink={() => Promise.resolve('')}
            test
          />
        </MemoryRouter>,
      );
    second();
    expect(await screen.findByText(title('Minh Phát'))).toBeTruthy();
    expect(api.signInQr).not.toHaveBeenCalled();

    // 4. he presses, and stands on the home page
    await user.click(await enter());
    expect(await screen.findByRole('heading', { level: 2, name: words.nav.home })).toBeTruthy();
    expect(screen.queryByText(/phòng ban/i)).toBeNull();
    expect(api.signInQr).toHaveBeenCalledTimes(1);

    // 5. the same link on a third phone is spent
    cleanup();
    device.clearAuthId();
    second();
    await user.click(await enter());
    expect(await screen.findByText(words.inviteSignIn.refusedTitle)).toBeTruthy();
    expect(vi.mocked(api.signInQr)).toHaveBeenCalledTimes(2);
  });

  it('adds another from the same window, and each person has a link of their own', async () => {
    atWidth('phone');
    const { api } = openApp('/staff/new', { empty: true, noStaff: true, language: 'vi' });
    const name = async () => await screen.findByLabelText(starting(words.addPerson.name));
    const linkOf = async () =>
      (await screen.findByRole<HTMLTextAreaElement>('textbox', { name: words.invite.message }))
        .value;

    await user.type(await name(), 'Tuấn');
    await user.click(screen.getByRole('button', { name: words.addPerson.submit }));
    const first = await linkOf();
    await user.click(await screen.findByRole('button', { name: words.addPerson.another }));
    await user.type(await name(), 'Bình');
    await user.click(screen.getByRole('button', { name: words.addPerson.submit }));

    await screen.findByRole('dialog', { name: starting('Đã thêm Bình') });
    await waitFor(async () => expect(await linkOf()).not.toBe(first));
    expect(api.issueInvite).toHaveBeenCalledTimes(2);
  });
});
