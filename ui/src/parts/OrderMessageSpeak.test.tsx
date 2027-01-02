// What the customer sent, said on a phone: the company's `speakMessage` puts the window's microphone on the box.
import { Textarea } from '@mantine/core';
import { MESSAGE_MAX } from '@credo/shared';
import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
import { DICTIONARIES } from '../i18n';
import type { Recognizer } from '../listen';
import type { PageProps } from '../page';
import { MessageBox } from './OrderMessageBoxes';
import { SpokenArea } from './SpokenInput';
import { useOrderMessage } from './useOrderMessage';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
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
  constructor() {
    Heard.last = this;
  }
  start() {}
  stop() {}
  abort() {}
}

function Held({ first, speaks }: { first: string; speaks: boolean | undefined }) {
  const page = { byMessage: true, speaksMessage: speaks } as PageProps;
  const state = useOrderMessage(page, null, { message: first, photos: [] });
  return <MessageBox state={state} labelled />;
}

const opened = (width: 'phone' | 'wide', speaks: boolean | undefined, first = '') => {
  atWidth(width);
  draw(<Held first={first} speaks={speaks} />, 'vi');
};
const box = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: words.orders.message });
const microphone = () => screen.queryByRole('button', { name: words.speak.mic });
const press = (name: string) => user.click(screen.getByRole('button', { name }));

describe('the box of what the customer sent, on a phone of a company that ticked speaking', () => {
  const secure = () => {
    vi.stubGlobal('isSecureContext', true);
    vi.stubGlobal('webkitSpeechRecognition', Heard);
  };

  it('opens the window at its microphone alone, and adds the words said to its own, the line breaks kept', async () => {
    secure();
    opened('phone', true, 'Áo đen\nM 20');
    await user.click(box());
    expect(screen.queryByRole('dialog')).toBeNull();

    await user.click(microphone()!);
    const window = () => within(screen.getByRole('dialog', { name: words.orders.message }));
    await press(words.speak.more);
    act(() => Heard.last.onresult?.({ results: [[{ transcript: 'thêm L 30' }]] }));
    act(() => Heard.last.onend?.());
    await user.type(window().getByRole('textbox'), '{Enter}giao chiều ');
    await press(words.speak.use);

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(box().value).toBe('Áo đen\nM 20 thêm L 30\ngiao chiều');
    await waitFor(() => expect(document.activeElement).toBe(microphone()));
  });

  it('drops a refused paste’s sentence once words are said', async () => {
    secure();
    opened('phone', true, 'Áo');
    const refused = Object.assign(new Error('no'), { name: 'NotAllowedError' });
    vi.spyOn(navigator.clipboard, 'read').mockRejectedValue(refused);
    await press(words.orders.paste);
    expect(await screen.findByText(words.orders.pasteDeniedKeys)).toBeTruthy();

    await user.click(microphone()!);
    await press(words.speak.more);
    act(() => Heard.last.onresult?.({ results: [[{ transcript: 'thêm L 30' }]] }));
    act(() => Heard.last.onend?.());
    await press(words.speak.use);

    expect(box().value).toBe('Áo thêm L 30');
    expect(screen.queryByText(words.orders.pasteDeniedKeys)).toBeNull();
  });

  it('never takes the words past what a message holds', async () => {
    secure();
    opened('phone', true, 'a'.repeat(MESSAGE_MAX - 3));
    await user.click(microphone()!);
    await press(words.speak.more);
    act(() => Heard.last.onresult?.({ results: [[{ transcript: 'thêm nữa' }]] }));
    act(() => Heard.last.onend?.());
    await press(words.speak.use);

    expect(box().value).toBe(`${'a'.repeat(MESSAGE_MAX - 3)} th`);
  });

  it('has no microphone where the company did not tick it, nor from 768 where it did', () => {
    for (const [width, speaks] of [
      ['phone', undefined],
      ['phone', false],
      ['wide', true],
    ] as const) {
      opened(width, speaks);
      expect(microphone()).toBeNull();
      cleanup();
    }
  });

  it('draws the box as it was where there is no microphone', () => {
    atWidth('phone');
    const html = (node: Parameters<typeof draw>[0]) => {
      const { container, unmount } = draw(node, 'vi');
      const made = container.innerHTML.replace(/mantine-[a-z0-9]{9}/g, 'id');
      unmount();
      return made;
    };
    expect(
      html(
        <SpokenArea name="n" value="x" maxLength={9} onChange={() => undefined}>
          {(end) => <Textarea aria-label="n" value="x" readOnly rightSection={end} />}
        </SpokenArea>,
      ),
    ).toBe(html(<Textarea aria-label="n" value="x" readOnly />));
  });
});
