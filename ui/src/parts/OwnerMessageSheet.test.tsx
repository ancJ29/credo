import { act, createEvent, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
import { DICTIONARIES } from '../i18n';
import { type OwnerMessage, OwnerMessageSheet } from './OwnerMessageSheet';

const words = DICTIONARIES.en;
const made: OwnerMessage = {
  kind: 'made',
  company: 'Minh Phát',
  code: 'minh-phat',
  ownerName: 'Nguyễn Thị Hoa',
  link: 'https://minh-phat.example.test/login',
  phone: '0903123456',
  rootName: 'root',
  password: 'q7Hn4VdM2xKp9sRw',
};

const shown = (owner: Partial<OwnerMessage> = {}) => {
  const onDone = vi.fn();
  const onAnother = vi.fn();
  const drawn = draw(
    <OwnerMessageSheet message={{ ...made, ...owner }} onDone={onDone} onAnother={onAnother} />,
  );
  return { onDone, onAnother, ...drawn };
};
const box = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: words.invite.message });
/** Set up once for the file: it brings the clipboard the sheet writes to. */
const user = userEvent.setup({ delay: null });
const press = (name: string) => user.click(screen.getByRole('button', { name }));
/** Whether a reload or a closed tab would be asked about now. */
const reloadAsks = () => {
  const event = createEvent('beforeunload', window, {}, { EventType: 'Event' });
  const prevented = vi.fn();
  Object.defineProperty(event, 'preventDefault', { value: prevented });
  fireEvent(window, event);
  return prevented.mock.calls.length > 0;
};
const asked = () => screen.queryByRole('dialog', { name: new RegExp(words.operator.leaveTitle) });

const share = vi.fn<(data: ShareData) => Promise<void>>();
const onAPhone = () => {
  atWidth('phone');
  Object.defineProperty(navigator, 'share', { configurable: true, value: share });
};

afterEach(() => {
  share.mockReset();
  Reflect.deleteProperty(navigator, 'share');
  Reflect.deleteProperty(document, 'execCommand');
  vi.restoreAllMocks();
});

describe('the message for a company’s owner', () => {
  it('holds the company, the link, the phone and the password in one message under the company’s code', () => {
    shown();

    expect(screen.getByRole('dialog', { name: 'Created Minh Phát minh-phat' })).toBeTruthy();
    expect(screen.getByText('minh-phat')).toBeTruthy();
    expect(box().value).toBe(
      [
        'Hello Nguyễn Thị Hoa, Minh Phát is open on Credo.',
        'Link: https://minh-phat.example.test/login',
        'Phone number: 0903-123-456',
        'Password: q7Hn4VdM2xKp9sRw',
      ].join('\n'),
    );
    expect(box().readOnly).toBe(true);
  });

  it('a new password’s message greets nobody, and an account with no real phone signs in by its name', () => {
    shown({ kind: 'again', phone: null });

    expect(box().value).toBe(
      [
        words.operator.messageAgain.replace('{{company}}', 'Minh Phát'),
        'Link: https://minh-phat.example.test/login',
        'Username: root',
        'Password: q7Hn4VdM2xKp9sRw',
      ].join('\n'),
    );
    expect(
      screen.getByRole('dialog', { name: `${words.operator.rootMadeTitle} minh-phat` }),
    ).toBeTruthy();
  });

  it('while the password is uncopied, leaving asks first: back keeps the message, “leave anyway” goes the way pressed, and a reload asks too', async () => {
    const { onDone, onAnother } = shown();
    expect(reloadAsks()).toBe(true);

    await user.keyboard('{Escape}');
    expect(asked()).toBeNull();
    await press(words.parts.done);
    expect(asked()).toBeTruthy();
    expect(onDone).not.toHaveBeenCalled();

    await press(words.operator.leaveBack);
    expect(asked()).toBeNull();
    expect(box().value).toContain(made.password);

    // the question is held: Escape does not answer it
    await press(words.parts.done);
    await user.keyboard('{Escape}');
    expect(asked()).toBeTruthy();
    await press(words.operator.leaveBack);

    await press(words.operator.another);
    await press(words.operator.leaveAnyway);
    expect(onAnother).toHaveBeenCalledOnce();
    expect(onDone).not.toHaveBeenCalled();
  });

  it('copied by the press, it leaves at once and a reload asks nothing', async () => {
    const { onDone } = shown();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();

    await act(() =>
      Promise.resolve(fireEvent.click(screen.getByRole('button', { name: words.invite.copy }))),
    );

    expect(writeText).toHaveBeenCalledExactlyOnceWith(box().value);
    expect(screen.getByRole('button', { name: words.operator.copied })).toBeTruthy();
    expect(reloadAsks()).toBe(false);
    await press(words.parts.done);
    expect(onDone).toHaveBeenCalledOnce();
  });

  it('copied by the person’s own hand counts as copied', async () => {
    const { onDone } = shown();

    fireEvent.copy(box());

    expect(reloadAsks()).toBe(false);
    await press(words.parts.done);
    expect(onDone).toHaveBeenCalledOnce();
  });

  it('where the clipboard refuses, the message is selected, said, and still counts as uncopied', async () => {
    const { onDone } = shown();
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'));
    Object.defineProperty(document, 'execCommand', { configurable: true, value: () => false });

    await press(words.invite.copy);

    expect((await screen.findByRole('alert')).textContent).toBe(words.operator.messageRefused);
    expect(box().selectionEnd).toBe(box().value.length);
    await press(words.parts.done);
    expect(asked()).toBeTruthy();
    expect(onDone).not.toHaveBeenCalled();
  });

  it('a phone sends the whole message as text, and a sheet closed by the person says nothing', async () => {
    onAPhone();
    share.mockRejectedValueOnce(new DOMException('closed', 'AbortError'));
    share.mockRejectedValueOnce(new Error('no'));
    share.mockResolvedValue();
    const { onDone } = shown();
    const send = () => press(words.invite.send);

    await send();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(reloadAsks()).toBe(true);
    await send();
    expect((await screen.findByRole('alert')).textContent).toBe(words.invite.sendFailed);
    expect(reloadAsks()).toBe(true);
    await send();
    expect(share).toHaveBeenLastCalledWith({ text: box().value });
    await waitFor(() => expect(reloadAsks()).toBe(false));
    await press(words.parts.done);
    expect(onDone).toHaveBeenCalledOnce();
  });

  it('with no password, Escape closes it, nothing is asked and no password line is said', async () => {
    const { onDone } = shown({ kind: 'approved', password: null });

    expect(box().value).not.toContain(words.operator.messagePassword.split('{{')[0]);
    expect(
      within(screen.getByRole('dialog')).getByText('Send this to Nguyễn Thị Hoa.'),
    ).toBeTruthy();
    expect(reloadAsks()).toBe(false);
    await user.keyboard('{Escape}');
    expect(onDone).toHaveBeenCalledOnce();
  });
});
