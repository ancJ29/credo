import { colourValues } from '@credo/shared';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { PHONE_QUERY, SIZES, TONES, TOKENS, TYPE } from '../../design-system/tokens';
import { DICTIONARIES } from '../../i18n';
import { vi as vietnamese } from '../../i18n/vi';
import { ActionButton } from '../atoms/ActionButton';
import { ActionRow } from '../atoms/ActionRow';
import { Dialog } from './Dialog';

const user = userEvent.setup({ delay: null });

const words = DICTIONARIES.en.parts;

const realMatchMedia = window.matchMedia.bind(window);
/** The screen is a phone's width, as the media query answers it. */
const onAPhone = () => {
  window.matchMedia = vi.fn((query: string) => ({
    ...realMatchMedia(query),
    matches: query === PHONE_QUERY,
  }));
};
afterEach(() => {
  window.matchMedia = realMatchMedia;
});

const base = {
  opened: true,
  onClose: vi.fn(),
  title: 'Set password',
  acts: { main: { label: 'Set', onClick: vi.fn() } },
};

describe('Dialog', () => {
  it('opens with its first box focused, never the close button, and keeps the gap of the tokens between title and subject', async () => {
    draw(
      <Dialog {...base} subject="Lan · EMP-0001">
        <input type="checkbox" aria-label="tick" />
        <input aria-label="first" />
        <textarea aria-label="second" />
      </Dialog>,
    );

    const first = await screen.findByRole('textbox', { name: 'first' });
    await waitFor(() => expect(document.activeElement).toBe(first));
    expect(screen.getByText('Lan · EMP-0001').getAttribute('style')).toContain(
      `var(--mantine-spacing-${TOKENS.dialogSubjectGap})`,
    );
    expect(screen.getByText('Lan · EMP-0001').getAttribute('style')).toContain(
      TOKENS.dialogSubjectLine,
    );
  });

  it('a dialog holding only read-only values opens on its main act, never a value, and Tab still reaches the value', async () => {
    draw(
      <Dialog {...base}>
        <textarea aria-label="name" value="EMP-0100" readOnly />
        <textarea aria-label="word" value="secret" readOnly />
      </Dialog>,
    );

    const main = await screen.findByRole('button', { name: 'Set' });
    await waitFor(() => expect(document.activeElement).toBe(main));
    expect(document.activeElement).not.toBe(screen.getByRole('textbox', { name: 'name' }));
    await userEvent.tab({ shift: true });
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'word' }));
  });

  it('a read-only value beside an editable box leaves the first focus on the box', async () => {
    draw(
      <Dialog {...base}>
        <textarea aria-label="name" value="EMP-0100" readOnly />
        <input aria-label="first" />
      </Dialog>,
    );

    const first = await screen.findByRole('textbox', { name: 'first' });
    await waitFor(() => expect(document.activeElement).toBe(first));
  });

  it('without `mainFirst` it opens as it always did: the first box marked and focused, the main act left alone, and the markup is the same as with it set to false', async () => {
    const markup = () =>
      screen
        .getByRole('dialog')
        .outerHTML.replace(/(mantine|:r)[-\w:]*/g, 'id')
        .replace(/\sid="[^"]*"/g, '');
    const first = draw(
      <Dialog {...base}>
        <input aria-label="first" />
      </Dialog>,
    );
    const box = await screen.findByRole('textbox', { name: 'first' });
    await waitFor(() => expect(document.activeElement).toBe(box));
    expect(box.hasAttribute('data-autofocus')).toBe(true);
    expect(screen.getByRole('button', { name: 'Set' }).hasAttribute('data-autofocus')).toBe(false);
    const without = markup();
    first.unmount();

    draw(
      <Dialog {...base} mainFirst={false}>
        <input aria-label="first" />
      </Dialog>,
    );
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'first' })),
    );

    expect(markup()).toBe(without);
  });

  it('given `quiet` it opens with no box marked or focused, and a box takes the focus as usual once pressed', async () => {
    vi.useFakeTimers();
    try {
      draw(
        <Dialog {...base} quiet>
          <input aria-label="first" />
        </Dialog>,
      );
      // past every moment the window takes to settle its focus
      await vi.advanceTimersByTimeAsync(1000);

      const box = screen.getByRole('textbox', { name: 'first' });
      expect(document.activeElement).not.toBe(box);
      expect(box.hasAttribute('data-autofocus')).toBe(false);
      act(() => box.focus());
      expect(document.activeElement).toBe(box);
    } finally {
      vi.useRealTimers();
    }
  });

  it('given `mainFirst` it opens on its main act, boxes filled in, and Tab goes on from there', async () => {
    draw(
      <Dialog {...base} mainFirst>
        <input aria-label="first" defaultValue="An" />
      </Dialog>,
    );

    const main = await screen.findByRole('button', { name: 'Set' });
    await waitFor(() => expect(document.activeElement).toBe(main));
    expect(screen.getByRole('textbox', { name: 'first' }).hasAttribute('data-autofocus')).toBe(
      false,
    );
  });

  it('given `mainFirst` but a main act that cannot be pressed, it opens on the first box as any dialog', async () => {
    draw(
      <Dialog
        {...base}
        acts={{ main: { label: 'Set', onClick: vi.fn(), disabled: true } }}
        mainFirst
      >
        <input aria-label="first" />
      </Dialog>,
    );

    const box = await screen.findByRole('textbox', { name: 'first' });
    await waitFor(() => expect(document.activeElement).toBe(box));
  });

  it('given `mainFirst`, once it has opened on its main act it never goes on to a box: not while the main act waits, not when a box arrives', async () => {
    const acts = (disabled: boolean) => ({ main: { label: 'Set', onClick: vi.fn(), disabled } });
    const { rerender } = draw(
      <Dialog {...base} acts={acts(false)} mainFirst>
        <input aria-label="first" />
      </Dialog>,
    );
    const main = await screen.findByRole('button', { name: 'Set' });
    await waitFor(() => expect(document.activeElement).toBe(main));

    rerender(
      <Dialog {...base} acts={acts(true)} mainFirst>
        <input aria-label="first" />
      </Dialog>,
    );
    rerender(
      <Dialog {...base} acts={acts(true)} mainFirst>
        <input aria-label="first" />
        <input aria-label="second" />
      </Dialog>,
    );

    expect(screen.getByRole('textbox', { name: 'first' }).hasAttribute('data-autofocus')).toBe(
      false,
    );
    expect(screen.getByRole('textbox', { name: 'second' }).hasAttribute('data-autofocus')).toBe(
      false,
    );
    expect(document.activeElement).not.toBe(screen.getByRole('textbox', { name: 'first' }));
    expect(document.activeElement).not.toBe(screen.getByRole('textbox', { name: 'second' }));
  });

  it('given `mainFirst` and a first box marked at the opening, the main act becoming ready later does not take the focus from it', async () => {
    const acts = (disabled: boolean) => ({ main: { label: 'Set', onClick: vi.fn(), disabled } });
    const { rerender } = draw(
      <Dialog {...base} acts={acts(true)} mainFirst>
        <input aria-label="first" />
      </Dialog>,
    );
    const box = await screen.findByRole('textbox', { name: 'first' });
    await waitFor(() => expect(document.activeElement).toBe(box));

    rerender(
      <Dialog {...base} acts={acts(false)} mainFirst>
        <input aria-label="first" />
      </Dialog>,
    );

    expect(document.activeElement).toBe(box);
  });

  it('brings a problem into view when it appears, with a scroll margin for the foot, and not while there is none', () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    try {
      const { rerender } = draw(<Dialog {...base} />);
      expect(scroll).not.toHaveBeenCalled();
      rerender(<Dialog {...base} problem="Code taken" />);

      expect(scroll).toHaveBeenCalledOnce();
      expect(scroll).toHaveBeenCalledWith({ block: 'nearest' });
      expect(scroll.mock.contexts[0]).toBe(screen.getByRole('alert').parentElement);
    } finally {
      Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
    }
  });

  it('draws its title with the subject under it, and what it holds, as a dialog named by both', () => {
    draw(
      <Dialog {...base} subject="Nguyễn Thị Lan · EMP-0001">
        <p>Inside</p>
      </Dialog>,
    );

    const dialog = screen.getByRole('dialog', { name: /Set password/ });
    expect(within(dialog).getByText('Nguyễn Thị Lan · EMP-0001')).toBeDefined();
    expect(within(dialog).getByText('Inside')).toBeDefined();
  });

  it("pins its fixed layer to the screen's left edge, so a page with a side menu's padding does not push the dialog off the right", () => {
    draw(<Dialog {...base} />);

    const inner = screen.getByRole('dialog').parentElement!;
    expect(inner.className).toContain('mantine-Modal-inner');
    expect(inner.style.insetInlineStart).toBe('0px');
  });

  it('draws nothing while closed', () => {
    draw(<Dialog {...base} opened={false} />);

    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('draws no subject line when it has none', () => {
    draw(<Dialog {...base} />);

    expect(screen.getByRole('dialog').querySelector('.mantine-Modal-title')!.textContent).toBe(
      'Set password',
    );
  });

  it('draws the others before the main, which sits last, and each act does its own', async () => {
    const main = vi.fn();
    const cancel = vi.fn();
    draw(
      <Dialog
        {...base}
        acts={{
          main: { label: 'Set', onClick: main },
          others: [{ label: 'Cancel', onClick: cancel }],
        }}
      />,
    );

    const buttons = within(screen.getByRole('dialog')).getAllByRole('button');
    expect(buttons.map((button) => button.textContent)).toEqual(['', 'Cancel', 'Set']);
    expect(buttons[2].getAttribute('data-variant')).toBe('filled');
    await userEvent.click(buttons[1]);
    expect(cancel).toHaveBeenCalledOnce();
    await userEvent.click(buttons[2]);
    expect(main).toHaveBeenCalledOnce();
  });

  it('draws a danger main in the danger tone, and a main otherwise in the main look', () => {
    const { unmount } = draw(<Dialog {...base} acts={{ ...base.acts, danger: true }} />);
    expect(screen.getByRole('button', { name: 'Set' }).getAttribute('style') ?? '').toContain(
      `--mantine-color-${TONES.danger}-`,
    );
    unmount();

    draw(<Dialog {...base} />);
    expect(screen.getByRole('button', { name: 'Set' }).getAttribute('style') ?? '').not.toContain(
      TONES.danger,
    );
  });

  it('status-colors#S14: a main given a colour is filled in it, and a danger main never takes one', () => {
    const coloured = { main: { label: 'Set', onClick: vi.fn(), colour: 'hue-5' as const } };
    const { unmount } = draw(<Dialog {...base} acts={coloured} />);
    const main = screen.getByRole('button', { name: 'Set' });
    expect(main.getAttribute('data-colour')).toBe('hue-5');
    expect(main.getAttribute('data-look')).toBe('filled');
    expect(main.getAttribute('style') ?? '').toContain(
      `--button-bg: ${colourValues('hue-5')!.solid}`,
    );
    unmount();

    draw(<Dialog {...base} acts={{ ...coloured, danger: true }} />);
    const danger = screen.getByRole('button', { name: 'Set' });
    expect(danger.hasAttribute('data-colour')).toBe(false);
    expect(danger.getAttribute('style') ?? '').toContain(`--mantine-color-${TONES.danger}-`);
  });

  it('presses the main when Enter is pressed in a field, and not while the main waits or is under way', async () => {
    const main = vi.fn();
    const field = <input aria-label="Code" />;
    const { rerender } = draw(
      <Dialog {...base} acts={{ main: { label: 'Set', onClick: main } }}>
        {field}
      </Dialog>,
    );
    await user.type(screen.getByLabelText('Code'), 'x{Enter}');
    expect(main).toHaveBeenCalledOnce();

    rerender(
      <Dialog {...base} acts={{ main: { label: 'Set', onClick: main, disabled: true } }}>
        {field}
      </Dialog>,
    );
    await user.type(screen.getByLabelText('Code'), '{Enter}');
    expect(main).toHaveBeenCalledOnce();

    rerender(
      <Dialog {...base} acts={{ main: { label: 'Set', onClick: main, busy: true } }}>
        {field}
      </Dialog>,
    );
    await user.type(screen.getByLabelText('Code'), '{Enter}');
    expect(main).toHaveBeenCalledOnce();
  });

  it('draws its problem as an error inside it, and none while there is none', () => {
    const { rerender } = draw(<Dialog {...base} />);
    expect(screen.queryByRole('alert')).toBeNull();

    rerender(<Dialog {...base} problem="It failed" />);

    expect(within(screen.getByRole('dialog')).getByRole('alert').textContent).toBe('It failed');
  });

  it('draws a confirm’s tile in its tone over the lines of what will happen', () => {
    draw(
      <Dialog
        {...base}
        confirm={{
          tone: 'danger',
          icon: <svg data-icon="power" />,
          lines: ['Signed out at once', 'The record is kept'],
        }}
      />,
    );

    const dialog = screen.getByRole('dialog');
    const tile = dialog.querySelector('.mantine-ThemeIcon-root')!;
    const title = within(dialog).getByRole('heading');
    expect(title.contains(tile)).toBe(true);
    expect(tile.getAttribute('aria-hidden')).toBe('true');
    expect(tile.nextElementSibling!.textContent).toBe('Set password');
    expect(tile.closest('form')).toBeNull();
    expect(tile.querySelector('[data-icon="power"]')).not.toBeNull();
    expect(tile.getAttribute('style') ?? '').toContain(`--mantine-color-${TONES.danger}-`);
    expect(
      within(dialog)
        .getAllByRole('listitem')
        .map((line) => line.textContent),
    ).toEqual(['Signed out at once', 'The record is kept']);
  });

  it('closes by its close button, named in the language shown, and by the escape key', async () => {
    const onClose = vi.fn();
    draw(<Dialog {...base} onClose={onClose} />, 'vi');

    await userEvent.click(screen.getByRole('button', { name: vietnamese.parts.close }));
    expect(onClose).toHaveBeenCalledTimes(1);
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('given `wide`, it is as wide as the token from 768, never over the screen, and on a phone it is the whole screen as any dialog', () => {
    const size = (node: HTMLElement) =>
      node.closest<HTMLElement>('.mantine-Modal-root')!.style.getPropertyValue('--modal-size');
    const plain = draw(<Dialog {...base} />);
    const usual = size(screen.getByRole('dialog'));
    plain.unmount();
    const computer = draw(<Dialog {...base} wide />);

    expect(size(screen.getByRole('dialog'))).toBe(`min(${SIZES.dialogWide}px, calc(100vw - 32px))`);
    expect(usual).not.toContain(`${SIZES.dialogWide}`);
    computer.unmount();
    onAPhone();
    draw(<Dialog {...base} wide />);

    expect(size(screen.getByRole('dialog'))).toBe('');
    expect(
      screen
        .getByRole('dialog')
        .closest('.mantine-Modal-content')!
        .getAttribute('data-full-screen'),
    ).not.toBeNull();
  });

  it('draws where it stands, not in a portal, so a screen’s markup holds it', () => {
    const { container } = draw(<Dialog {...base} />);

    expect(container.contains(screen.getByRole('dialog'))).toBe(true);
  });

  it('is centred and as wide as it is on a computer: buttons the width of their words, the others before the main', () => {
    draw(
      <Dialog {...base} acts={{ ...base.acts, others: [{ label: 'Cancel', onClick: vi.fn() }] }} />,
    );

    expect(
      screen
        .getByRole('dialog')
        .closest('.mantine-Modal-content')!
        .getAttribute('data-full-screen'),
    ).toBeNull();
    expect(screen.getByRole('button', { name: 'Set' }).getAttribute('style') ?? '').toContain(
      'width: fit-content',
    );
  });

  it('given `sheet`, on a phone it is a bottom sheet in place of the whole screen: the title and subject, what it holds, the buttons at full width with the main on top, and a close that closes it; from 768 it stays a centred dialog', async () => {
    const onClose = vi.fn();
    onAPhone();
    const phone = draw(
      <Dialog
        {...base}
        sheet
        onClose={onClose}
        subject="Lan · EMP-0001"
        acts={{ ...base.acts, others: [{ label: 'Cancel', onClick: vi.fn() }] }}
      >
        <p>Held</p>
      </Dialog>,
    );

    const dialog = screen.getByRole('dialog', { name: /Set password/ });
    expect(dialog.closest('.mantine-Drawer-content')).not.toBeNull();
    expect(document.querySelector('.mantine-Modal-content')).toBeNull();
    expect(
      document
        .querySelector<HTMLElement>('.mantine-Drawer-root')!
        .style.getPropertyValue('--drawer-height'),
    ).toBe('auto');
    expect(within(dialog).getByText('Lan · EMP-0001')).toBeDefined();
    expect(within(dialog).getByText('Held')).toBeDefined();
    // the look every bottom sheet has: a grab handle that closes on a pull
    expect(within(dialog).getByTestId('picker-handle')).toBeDefined();
    const buttons = within(dialog)
      .getAllByRole('button')
      .filter((button) => button.textContent !== '');
    expect(buttons.map((button) => button.textContent)).toEqual(['Set', 'Cancel']);
    await userEvent.click(within(dialog).getByRole('button', { name: words.close }));
    expect(onClose).toHaveBeenCalled();
    phone.unmount();

    window.matchMedia = realMatchMedia;
    draw(<Dialog {...base} sheet />);
    expect(screen.getByRole('dialog').closest('.mantine-Modal-content')).not.toBeNull();
  });

  it('fills the screen on a phone, its buttons at full width with the main on top', () => {
    onAPhone();
    draw(
      <Dialog {...base} acts={{ ...base.acts, others: [{ label: 'Cancel', onClick: vi.fn() }] }} />,
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog.closest('.mantine-Modal-content')!.getAttribute('data-full-screen')).toBe('true');
    const buttons = within(dialog)
      .getAllByRole('button')
      .filter((button) => button.textContent !== '');
    expect(buttons.map((button) => button.textContent)).toEqual(['Set', 'Cancel']);
    for (const button of buttons) {
      expect(button.getAttribute('style') ?? '', button.textContent).toContain('width: 100%');
      // Mantine's block mark, which the phone's 48 reads.
      expect(button.hasAttribute('data-block'), button.textContent).toBe(true);
    }
  });

  it('a button in a dialog that stands in an ActionRow keeps its own width on a phone, while the row’s own is full', () => {
    onAPhone();
    draw(
      <ActionRow>
        <ActionButton meaning="other">Row</ActionButton>
        <Dialog {...base}>
          <ActionButton meaning="main">Inside</ActionButton>
        </Dialog>
      </ActionRow>,
    );

    expect(screen.getByRole('button', { name: 'Row' }).getAttribute('style')).toContain(
      'width: 100%',
    );
    expect(screen.getByRole('button', { name: 'Inside' }).getAttribute('style')).toContain(
      'width: fit-content',
    );
  });

  it('draws a full-screen form’s title at the page title’s size on a phone, and a centred dialog’s at the dialog title’s', () => {
    onAPhone();
    const phone = draw(<Dialog {...base} />);
    const screenTitle = within(screen.getByRole('dialog')).getByRole('heading');
    expect(screenTitle.style.fontSize).toBe(TOKENS.dialogTitleScreen.fontSize);
    expect(screenTitle.style.fontWeight).toBe(TOKENS.dialogTitleScreen.fontWeight);
    phone.unmount();

    window.matchMedia = realMatchMedia;
    draw(<Dialog {...base} />);
    expect(within(screen.getByRole('dialog')).getByRole('heading').style.fontSize).toBe(
      TOKENS.dialogTitle.fontSize,
    );
  });

  it('draws a confirm’s sentences at the confirm line’s size in its grey', () => {
    draw(
      <Dialog
        {...base}
        confirm={{ tone: 'danger', icon: <svg />, lines: ['Signed out at once'] }}
      />,
    );
    const list = within(screen.getByRole('dialog')).getByRole('list');
    expect(list.getAttribute('style') ?? '').toContain(TYPE.confirmLine.c);
    expect(list.getAttribute('style') ?? '').toContain(
      `--list-fz: var(--mantine-font-size-${TYPE.confirmLine.size})`,
    );
  });

  it('submits only its own form, never one it is drawn inside', async () => {
    const outer = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
    const onClick = vi.fn();
    draw(
      <form onSubmit={outer}>
        <Dialog {...base} acts={{ main: { label: 'Set', onClick } }} />
      </form>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Set' }));

    expect(onClick).toHaveBeenCalledOnce();
    expect(outer).not.toHaveBeenCalled();
  });
});

describe('Dialog’s title', () => {
  it('keeps the code given as `whole` on one line, as a piece of its own', () => {
    draw(<Dialog opened onClose={() => {}} title="Order DH-261219-001" whole="DH-261219-001" />);

    const title = screen.getByRole('heading', { name: 'Order DH-261219-001' });
    expect(within(title).getByText('DH-261219-001')).not.toBe(title);
  });
});

describe('a main that finishes nothing', () => {
  const main = { label: 'Next', onClick: () => {} };
  const drawn = (more: object) => {
    draw(<Dialog opened onClose={() => {}} title="Count" acts={{ main: { ...main, ...more } }} />);
    const press = screen.getByRole('button', { name: 'Next' });
    const look = press.getAttribute('data-variant');
    document.body.innerHTML = '';
    return look;
  };

  it('is drawn outlined where asked, and as ever where the setting is left out', () => {
    expect(drawn({})).toBe(drawn({ outlined: false }));
    expect(drawn({ outlined: true })).not.toBe(drawn({}));
  });

  it.each(['a phone', 'a computer'])(
    'on %s a held foot takes no second tap where a press was; one not held takes it',
    async (at) => {
      if (at === 'a phone') onAPhone();
      for (const held of [true, false]) {
        const back = vi.fn();
        const main = vi.fn();
        const drawn = draw(
          <Dialog
            {...base}
            acts={{
              held,
              main: { label: 'Set', onClick: main },
              others: [{ label: 'Back', onClick: back, quiet: true }],
            }}
          />,
        );
        const other = await screen.findByRole('button', { name: 'Back' });
        expect(other.getAttribute('data-meaning')).toBe('quiet');
        fireEvent.click(other, { detail: 1 });
        fireEvent.click(screen.getByRole('button', { name: 'Set' }), { detail: 1 });
        expect(back).toHaveBeenCalledOnce();
        expect(main).toHaveBeenCalledTimes(held ? 0 : 1);
        // a tap far from the press ends the hold, before the next is drawn
        fireEvent.click(document.body, { detail: 1, clientX: 500 });
        drawn.unmount();
      }
    },
  );
});
