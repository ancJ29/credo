import { MantineProvider, TextInput } from '@mantine/core';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactNode, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
import { DICTIONARIES } from '../i18n';
import { NO_WORDS_MS, type Recognizer } from '../listen';
import { WindowRoot } from '../useMatches';
import { SpokenInput } from './SpokenInput';

const words = DICTIONARIES.vi;

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** The markup of a box drawn alone, its made ids read the same. */
const markup = (node: ReactNode) => {
  const { container, unmount } = render(
    <MantineProvider>
      <WindowRoot.Provider value={() => document.documentElement}>{node}</WindowRoot.Provider>
    </MantineProvider>,
  );
  const html = container.innerHTML.replace(/mantine-[a-z0-9]{9}/g, 'id');
  unmount();
  return html;
};

const props = { 'aria-label': 'Ghi lý do', placeholder: 'Ghi lý do', maxLength: 200 };
const plain = () => markup(<TextInput {...props} value="Khách vắng" onChange={() => undefined} />);
const spoken = (on: boolean | undefined) =>
  markup(<SpokenInput {...props} spoken={on} value="Khách vắng" onChange={() => undefined} />);

const onPhone = (phone: boolean) =>
  vi.spyOn(window, 'matchMedia').mockImplementation(
    () =>
      ({
        matches: phone,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      }) as unknown as MediaQueryList,
  );

describe('SpokenInput', () => {
  it('is Mantine’s own box where it is not spoken, and where it is not on a phone', () => {
    const media = onPhone(true);
    expect(spoken(undefined)).toBe(plain());
    expect(spoken(false)).toBe(plain());
    expect(spoken(true)).not.toBe(plain());
    media.mockRestore();
    onPhone(false);
    expect(spoken(true)).toBe(plain());
  });
});

/** A recogniser that does nothing until the test says what it heard. */
class Heard implements Recognizer {
  static last: Heard;
  lang = '';
  interimResults = false;
  continuous = true;
  maxAlternatives = 0;
  onstart: Recognizer['onstart'] = null;
  onaudiostart: Recognizer['onaudiostart'] = null;
  onresult: Recognizer['onresult'] = null;
  onerror: Recognizer['onerror'] = null;
  onend: Recognizer['onend'] = null;
  aborted = false;
  constructor() {
    Heard.last = this;
  }
  start() {}
  stop() {}
  abort() {
    this.aborted = true;
  }
}

function Box({ first, said }: { first: string; said: (value: string) => void }) {
  const [value, setValue] = useState(first);
  return (
    <SpokenInput
      aria-label="Ghi lý do"
      placeholder="Ghi lý do"
      spoken
      value={value}
      onChange={(next) => {
        setValue(next);
        said(next);
      }}
    />
  );
}

describe('the words of a box said on a phone', () => {
  const user = userEvent.setup({ delay: null });

  function opened(first = '') {
    atWidth('phone');
    const said = vi.fn();
    draw(<Box first={first} said={said} />, 'vi');
    return said;
  }
  const box = () => screen.getByRole('button', { name: /^Ghi lý do/ });
  const field = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Ghi lý do' });
  const press = (name: string) => user.click(screen.getByRole('button', { name }));
  const secure = () => {
    vi.stubGlobal('isSecureContext', true);
    vi.stubGlobal('webkitSpeechRecognition', Heard);
  };

  it('puts what was said into the box at the use press alone, and leaves it as it was at the close, Escape or the phone’s back', async () => {
    secure();
    const said = opened('Khách vắng');
    for (const shut of [
      () => press(words.speak.close),
      () => user.type(field(), '{Escape}'),
      () => Promise.resolve(act(() => void window.dispatchEvent(new PopStateEvent('popstate')))),
    ]) {
      await user.click(box());
      await press(words.speak.clear);
      expect(field().value).toBe('');
      await shut();
      expect(screen.queryByRole('dialog')).toBeNull();
    }
    expect(said).not.toHaveBeenCalled();

    await user.click(box());
    await press(words.speak.more);
    expect(screen.getByRole('status').textContent).toBe(words.speak.step.opening);
    act(() => Heard.last.onresult?.({ results: [[{ transcript: 'hẹn chiều' }]] }));
    expect(field().value).toBe('Khách vắng hẹn chiều');
    // the phone locks: the words stay, the microphone goes
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    expect(Heard.last.aborted).toBe(true);
    expect(screen.getByRole('status').textContent).toBe(words.speak.review);
    await user.type(field(), '{Enter}mai gọi lại');
    await press(words.speak.use);

    expect(said.mock.calls).toEqual([['Khách vắng hẹn chiều mai gọi lại']]);
    expect(screen.queryByRole('dialog')).toBeNull();

    // an emptied box that held something may be confirmed empty
    await user.click(box());
    await press(words.speak.clear);
    await press(words.speak.use);
    expect(said).toHaveBeenLastCalledWith('');
  });

  it('asks what to do where the microphone is blocked, and the keyboard is the way, told where its microphone is after a silence', async () => {
    secure();
    opened();
    await user.click(box());
    await press(words.speak.mic);
    await press(words.speak.stop);
    expect(Heard.last.aborted).toBe(true);
    await press(words.speak.mic);
    act(() => Heard.last.onerror?.({ error: 'not-allowed' }));
    expect(screen.getByRole('alert').textContent).toContain(words.speak.ask.notAllowed);
    await press(words.speak.again);
    expect(screen.queryByRole('alert')).toBeNull();
    // a touch on the words lets the microphone go
    await user.click(field());
    expect(Heard.last.aborted).toBe(true);
    await press(words.speak.mic);
    act(() => Heard.last.onerror?.({ error: 'network' }));
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await press(words.speak.keyboard);
    expect(document.activeElement).toBe(field());
    expect(screen.getByRole('status').textContent).toBe(words.speak.board);
    act(() => void vi.advanceTimersByTime(NO_WORDS_MS));
    expect(screen.getByRole('status').textContent).toBe(words.speak.noMic);
    await user.type(field(), 'a');
    expect(screen.getByRole('status').textContent).toBe(words.speak.review);
  });

  it('opens with the cursor after the words where the page may not listen, and an iPhone is told of its own keyboard', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('iPhone');
    opened('Khách vắng');
    await user.click(box());
    expect(document.activeElement).toBe(field());
    expect(field().selectionStart).toBe('Khách vắng'.length);
    expect(screen.queryByRole('button', { name: words.speak.more })).toBeNull();
    expect(screen.getByRole('status').textContent).toBe(words.speak.review);

    await press(words.speak.clear);
    expect(screen.getByRole('status').textContent).toBe(words.speak.boardIphone);
    await press(words.speak.close);
  });

  it('keeps the window through a turn of the phone, and puts the microphone aside while the keyboard is up', async () => {
    secure();
    const viewport = Object.assign(new EventTarget(), { height: 400, offsetTop: 0 });
    vi.stubGlobal('visualViewport', viewport);
    opened();
    await user.click(box());
    expect(screen.queryByRole('button', { name: words.speak.mic })).toBeNull();
    act(() => {
      viewport.height = 800;
      viewport.dispatchEvent(new Event('resize'));
    });
    expect(screen.getByRole('button', { name: words.speak.mic })).toBeTruthy();
    act(() => atWidth('wide'));
    expect(screen.getByRole('dialog', { name: 'Ghi lý do' })).toBeTruthy();
    await press(words.speak.close);
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Ghi lý do' }).value).toBe('');
  });
});

describe('a microphone that does not work', () => {
  const user = userEvent.setup({ delay: null });
  const press = (name: string) => user.click(screen.getByRole('button', { name }));
  const status = () => screen.getByRole('status').textContent;

  it('puts the keyboard first once it failed twice, and an iPhone silent for long is told of its own keyboard', async () => {
    vi.stubGlobal('isSecureContext', true);
    vi.stubGlobal('webkitSpeechRecognition', Heard);
    atWidth('phone');
    draw(<Box first="" said={vi.fn()} />, 'en');
    await user.click(screen.getByRole('button', { name: /^Ghi lý do/ }));
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('iPhone');
    await press(DICTIONARIES.en.speak.mic);
    expect(Heard.last.lang).toBe('en-US');
    // the page is still shown: the microphone stays
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    expect(Heard.last.aborted).toBeFalsy();
    act(() => Heard.last.onerror?.({ error: 'network' }));
    await press(DICTIONARIES.en.speak.again);
    act(() => Heard.last.onerror?.({ error: 'network' }));
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await press(DICTIONARIES.en.speak.keyboard);
    act(() => void vi.advanceTimersByTime(NO_WORDS_MS));
    expect(status()).toBe(DICTIONARIES.en.speak.noMicIphone);
  });
});

describe('an empty box where the page may not listen', () => {
  const user = userEvent.setup({ delay: null });

  it('opens on the keyboard, saying where its microphone is', async () => {
    atWidth('phone');
    draw(<Box first="" said={vi.fn()} />, 'vi');
    await user.click(screen.getByRole('button', { name: /^Ghi lý do/ }));
    expect(screen.getByRole('status').textContent).toBe(words.speak.board);
  });
});
