import type { EmployeeDoc, UserView } from '@credo/shared';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { type Api, ApiError } from '../api';
import { DICTIONARIES } from '../i18n';
import type { PageProps } from '../page';
import { sceneParts } from '../scene';
import { AddPersonDialog } from './AddPersonDialog';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const root: UserView = { name: 'root', root: true, permissions: {} };

function Probe() {
  return <output aria-label="address">{useLocation().pathname}</output>;
}
const address = () => screen.getByLabelText('address').textContent;
const nameBox = () => screen.findByRole<HTMLInputElement>('textbox', { name: /^Họ và tên/ });
const press = async (name: string) => await user.click(await screen.findByRole('button', { name }));

/** The window over a page that waits for the person (`over`), or the staff list's own (`over: false`), on the fake. */
function open({
  over = true,
  start,
  invitesOff = false,
  override,
}: {
  over?: boolean;
  start?: string;
  /** A company that holds no layer for everybody: no message is offered, the sign-in name and password are shown. */
  invitesOff?: boolean;
  override?: (api: Api, original: Api) => void;
} = {}) {
  const { api, shrink } = sceneParts(
    invitesOff ? { language: 'vi' } : { language: 'vi', empty: true, noStaff: true },
  );
  const original = { ...api };
  override?.(api, original);
  const page = {
    api,
    user: root,
    onSignedOut: vi.fn(),
    onForbidden: vi.fn(),
    company: 'Vật liệu Hoa Phát Đạt',
    today: () => '2026-12-13',
    shrink,
  } as unknown as PageProps;
  const onAdded = vi.fn<(doc: EmployeeDoc, already: boolean) => void>();
  const onClose = vi.fn();
  draw(
    <>
      <AddPersonDialog
        page={page}
        start={start}
        over={over ? { back: words.orders.toOrder, onAdded } : undefined}
        onClose={onClose}
      />
      <Probe />
    </>,
    'vi',
    '/orders/new',
  );
  return { api, onAdded, onClose };
}

/** The first answer is lost after the add landed. */
const lost = (api: Api, original: Api) => {
  vi.spyOn(api, 'addEmployee').mockImplementationOnce(async (request) => {
    await original.addEmployee(request);
    throw new ApiError(null);
  });
};

describe('AddPersonDialog over a page that waits for the person', () => {
  it('starts the name box with the words typed, and empty without them', async () => {
    open({ start: 'Hùng' });
    expect((await nameBox()).value).toBe('Hùng');
  });

  it('hands the person over as added, shows the message with "Về đơn hàng" as its next act, and never navigates', async () => {
    const { onAdded, onClose } = open();
    await user.type(await nameBox(), 'Hùng');
    await press(words.addPerson.submit);

    expect(await screen.findByRole('dialog', { name: /Đã thêm Hùng/ })).toBeTruthy();
    expect(onAdded).toHaveBeenCalledTimes(1);
    expect(onAdded.mock.calls[0][0].employee.name).toBe('Hùng');
    expect(onAdded.mock.calls[0][1]).toBe(false);
    expect(screen.queryByRole('button', { name: words.addPerson.another })).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    await press(words.orders.toOrder);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(address()).toBe('/orders/new');
  });

  it('where the invitations are off shows the sign-in name and password with "Về đơn hàng" alone', async () => {
    const { onAdded, onClose } = open({ invitesOff: true });
    await user.type(await nameBox(), 'Hùng');
    await press(words.addPerson.submit);

    expect(await screen.findByText(words.addPerson.madeIntro)).toBeTruthy();
    expect(onAdded).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: words.addPerson.open })).toBeNull();
    expect(screen.queryByRole('button', { name: words.addPerson.another })).toBeNull();
    await press(words.orders.toOrder);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(address()).toBe('/orders/new');
  });

  it('a lost answer pressed again hands over one person, and the message has no password fold', async () => {
    const { api, onAdded } = open({ override: lost });
    await user.type(await nameBox(), 'Hùng');
    await press(words.addPerson.submit);
    expect(await screen.findByText(words.addPerson.failed)).toBeTruthy();
    expect(onAdded).not.toHaveBeenCalled();

    await press(words.addPerson.submit);

    expect(await screen.findByRole('dialog', { name: /Đã thêm Hùng/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: new RegExp(words.invite.byPassword) })).toBeNull();
    expect(onAdded).toHaveBeenCalledTimes(1);
    expect(onAdded.mock.calls[0][1]).toBe(false);
    const sent = (api.addEmployee as ReturnType<typeof vi.fn>).mock.calls.map(
      (call) => (call[0] as { id: string }).id,
    );
    expect(sent[1]).toBe(sent[0]);
  });

  it('pressed again with another name it hands over the person as saved, and says it was saved before', async () => {
    const { onAdded } = open({ override: lost });
    await user.type(await nameBox(), 'Hùng');
    await press(words.addPerson.submit);
    await screen.findByText(words.addPerson.failed);
    await user.clear(await nameBox());
    await user.type(await nameBox(), 'Hưng');

    await press(words.addPerson.submit);

    expect(await screen.findByRole('dialog', { name: /Đã thêm Hùng/ })).toBeTruthy();
    expect(onAdded).toHaveBeenCalledTimes(1);
    expect(onAdded.mock.calls[0][0].employee.name).toBe('Hùng');
    expect(onAdded.mock.calls[0][1]).toBe(true);
    expect(address()).toBe('/orders/new');
  });

  it('where the invitations are off and there is no password to show, a lost answer pressed again closes by itself with the person handed over', async () => {
    const { onAdded, onClose } = open({ invitesOff: true, override: lost });
    await user.type(await nameBox(), 'Hùng');
    await press(words.addPerson.submit);
    await screen.findByText(words.addPerson.failed);

    await press(words.addPerson.submit);

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(onAdded).toHaveBeenCalledTimes(1);
    expect(address()).toBe('/orders/new');
  });

  it('with another name and no password to show, closes by itself over the person as saved', async () => {
    const { onAdded, onClose } = open({ invitesOff: true, override: lost });
    await user.type(await nameBox(), 'Hùng');
    await press(words.addPerson.submit);
    await screen.findByText(words.addPerson.failed);
    await user.clear(await nameBox());
    await user.type(await nameBox(), 'Hưng');

    await press(words.addPerson.submit);

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(onAdded.mock.calls[0][1]).toBe(true);
  });

  it('says a refused add in its own line, hands nobody over and keeps what was typed', async () => {
    const { onAdded, onClose } = open({
      override: (api) => {
        vi.spyOn(api, 'addEmployee').mockResolvedValue({ kind: 'taken' });
      },
    });
    await user.type(await nameBox(), 'Hùng');
    await press(words.addPerson.submit);

    expect(await screen.findByText(words.addPerson.taken)).toBeTruthy();
    expect((await nameBox()).value).toBe('Hùng');
    expect(onAdded).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes by its own "Hủy"', async () => {
    const { onClose } = open();
    await nameBox();
    await press(words.parts.cancel);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('AddPersonDialog without `over` or `start`', () => {
  it('is the staff list’s window: an empty name box, "Thêm người khác" beside the message, and the person’s page where the answer has none to show', async () => {
    open({ over: false });
    expect((await nameBox()).value).toBe('');
    await user.type(await nameBox(), 'Hùng');
    await press(words.addPerson.submit);

    expect(await screen.findByRole('dialog', { name: /Đã thêm Hùng/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: words.invite.byPassword })).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.orders.toOrder })).toBeNull();
    await press(words.addPerson.another);
    expect((await nameBox()).value).toBe('');
  });

  it('where the invitations are off, shows "Mở hồ sơ" and "Thêm người khác"', async () => {
    open({ over: false, invitesOff: true });
    await user.type(await nameBox(), 'Hùng');
    await press(words.addPerson.submit);

    expect(await screen.findByRole('button', { name: words.addPerson.open })).toBeTruthy();
    expect(screen.getByRole('button', { name: words.addPerson.another })).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.orders.toOrder })).toBeNull();
  });

  it('a lost answer pressed again opens the person’s page, as today', async () => {
    open({ over: false, override: lost });
    await user.type(await nameBox(), 'Hùng');
    await press(words.addPerson.submit);
    await screen.findByText(words.addPerson.failed);

    await press(words.addPerson.submit);

    await waitFor(() => expect(address()).toMatch(/^\/staff\//));
  });
});
