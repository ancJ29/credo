import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { atWidth } from '../../../tests/width';
import { draw } from '../../../tests/render';
import { TONES } from '../../design-system/tokens';
import { en as english } from '../../i18n/en';
import { vi as vietnamese } from '../../i18n/vi';
import { Sheet } from './Sheet';

const base = {
  opened: true,
  onClose: vi.fn(),
  title: 'Trần Văn Hùng',
  line: 'EMP-0002 · Văn phòng · Nhân viên',
  acts: [],
  sections: [],
  foot: { main: { label: 'Open full profile', onClick: vi.fn() } },
};

describe('Sheet', () => {
  afterEach(() => vi.useRealTimers());

  it('draws a section’s flag beside its title, and a title with none as it always did', () => {
    const goods = { title: 'Goods', body: 'ba áo' };
    const { rerender } = draw(<Sheet {...base} sections={[goods]} />);
    const plain = screen.getByRole('heading', { name: 'Goods' }).parentElement!;
    expect(plain.firstElementChild!.tagName).toBe('H3');

    rerender(<Sheet {...base} sections={[{ ...goods, flag: <span>new</span> }]} />);

    const heading = screen.getByRole('heading', { name: 'Goods' });
    expect(heading.parentElement!.textContent).toBe('Goodsnew');
  });

  it('draws its head (the lead, the title, the tags and the line under them), its acts, its sections of fields and its foot, as a dialog named by its title, where it stands and not in a portal', () => {
    const press = vi.fn();
    const { container } = draw(
      <Sheet
        {...base}
        lead={<span data-testid="lead">HT</span>}
        tags={<span>HÙNG T.</span>}
        acts={[
          { label: 'Edit', icon: <svg data-icon="pencil" />, onClick: press },
          { label: 'Call', icon: <svg />, href: 'tel:0903111002' },
        ]}
        sections={[
          {
            title: 'Contact',
            fields: [
              { label: 'Phone', value: '0903 111 002' },
              { label: 'Second phone' },
              {
                label: 'Licence ends',
                value: '05/2029',
                mark: { text: '78 days left', meaning: 'warning' },
              },
            ],
          },
          { title: 'Sign-in', fields: [{ label: 'Code', value: 'EMP-0002' }] },
        ]}
      />,
    );

    const sheet = screen.getByRole('dialog', { name: 'Trần Văn Hùng' });
    expect(container.contains(sheet)).toBe(true);
    const inside = within(sheet);
    expect(inside.getByTestId('lead')).toBeDefined();
    expect(inside.getByText('HÙNG T.')).toBeDefined();
    expect(inside.getByText('EMP-0002 · Văn phòng · Nhân viên')).toBeDefined();
    expect(
      inside.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
    ).toEqual(['Contact', 'Sign-in']);
    expect(inside.getByText('0903 111 002')).toBeDefined();
    // a field with no value is not drawn
    expect(inside.queryByText('Second phone')).toBeNull();
    expect(inside.queryByText('—')).toBeNull();
    expect(inside.getByText('78 days left')).toBeDefined();
    fireEvent.click(inside.getByRole('button', { name: 'Edit' }));
    expect(press).toHaveBeenCalledOnce();
    expect(inside.getByRole('link', { name: 'Call' }).getAttribute('href')).toBe('tel:0903111002');
    expect(
      inside.getByRole('button', { name: 'Open full profile' }).getAttribute('data-variant'),
    ).toBe('filled');
  });

  it('draws no tags, line or lead when it is given none, and no start at its foot', () => {
    draw(<Sheet {...base} line={undefined} />);

    const sheet = within(screen.getByRole('dialog'));
    expect(sheet.queryByText('EMP-0002 · Văn phòng · Nhân viên')).toBeNull();
    expect(sheet.getAllByRole('button').map((button) => button.textContent)).toEqual([
      '',
      'Open full profile',
    ]);
  });

  it('puts the foot’s start at the start, in the danger tone and never filled when it is a danger, and the main at the end', () => {
    const start = vi.fn();
    const main = vi.fn();
    draw(
      <Sheet
        {...base}
        foot={{
          main: { label: 'Open full profile', onClick: main },
          start: { label: 'Mark as left…', onClick: start, danger: true },
        }}
      />,
    );

    const foot = within(screen.getByRole('dialog'));
    const buttons = foot.getAllByRole('button').slice(-2);
    expect(buttons.map((button) => button.textContent)).toEqual([
      'Mark as left…',
      'Open full profile',
    ]);
    const danger = buttons[0];
    expect(danger.getAttribute('data-variant')).toBe('subtle');
    expect(danger.getAttribute('style') ?? '').toContain(`--mantine-color-${TONES.danger}-`);
    fireEvent.click(danger);
    expect(start).toHaveBeenCalledOnce();
    fireEvent.click(buttons[1]);
    expect(main).toHaveBeenCalledOnce();
  });

  it('draws a start that is no danger in the plain tone', () => {
    draw(
      <Sheet
        {...base}
        foot={{
          main: { label: 'Open full profile', onClick: vi.fn() },
          start: { label: 'Bring back…', onClick: vi.fn() },
        }}
      />,
    );

    const back = screen.getByRole('button', { name: 'Bring back…' });
    expect(back.getAttribute('style') ?? '').not.toContain(TONES.danger);
  });

  it('opens from the right from 768 and from the bottom on a phone, its close button named in the language', () => {
    const { unmount } = draw(<Sheet {...base} />, 'vi');
    const root = document.querySelector('.mantine-Drawer-root')!;
    expect(root.getAttribute('style') ?? '').toContain('--drawer-justify: flex-end');
    expect(screen.getByRole('button', { name: vietnamese.parts.close })).toBeDefined();
    unmount();

    atWidth('phone');
    draw(<Sheet {...base} />);
    expect(
      document.querySelector('.mantine-Drawer-root')!.getAttribute('style') ?? '',
    ).not.toContain('--drawer-justify: flex-end');
  });

  it('closes by its close button', () => {
    const close = vi.fn();
    draw(<Sheet {...base} onClose={close} />);

    fireEvent.click(screen.getByRole('button', { name: english.parts.close }));

    expect(close).toHaveBeenCalledOnce();
  });

  it('is pinned to the screen’s edge and never wider than the screen, so at 768 it does not hang off', () => {
    draw(<Sheet {...base} />);

    expect(document.querySelector('.mantine-Drawer-inner')!.getAttribute('style') ?? '').toContain(
      'inset-inline-start: 0',
    );
    expect(document.querySelector('.mantine-Drawer-root')!.getAttribute('style') ?? '').toContain(
      'min(max(480px, 30vw), 100%)',
    );
  });

  it('says its own width on the panel from 768, so a panel that holds little is as wide as one that holds much, and on a phone says none', () => {
    const { unmount } = draw(<Sheet {...base} />);
    expect(
      document.querySelector('.mantine-Drawer-content')!.getAttribute('style') ?? '',
    ).toContain('width: min(max(480px, 30vw), 100%)');
    unmount();

    atWidth('phone');
    draw(<Sheet {...base} />);
    expect(
      document.querySelector('.mantine-Drawer-content')!.getAttribute('style') ?? '',
    ).not.toContain('width:');
  });

  it('draws a section’s body of text in place of fields, keeping its line breaks, and leaves out a field with no value, a body with nothing and a section left with nothing', () => {
    draw(
      <Sheet
        {...base}
        sections={[
          {
            title: 'Contact',
            fields: [{ label: 'Phone', value: '0903 111 002' }, { label: 'Second' }],
          },
          { title: 'Address', body: '12 Lê Lợi\nQuận 1' },
          { title: 'Note', body: '' },
          { title: 'Empty', fields: [{ label: 'Nothing', value: '' }] },
          { title: 'Bare' },
        ]}
      />,
    );

    const sheet = within(screen.getByRole('dialog'));
    expect(
      sheet.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
    ).toEqual(['Contact', 'Address']);
    expect(sheet.getByText('Phone')).toBeDefined();
    expect(sheet.queryByText('Second')).toBeNull();
    expect(sheet.getByText(/12 Lê Lợi/).textContent).toBe('12 Lê Lợi\nQuận 1');
  });

  it.each([
    ['phone', 'md'],
    ['wide', 'sm'],
  ] as const)(
    'draws a section’s plain words at the size a field’s value has beside them (%s)',
    (width, size) => {
      atWidth(width);
      draw(
        <Sheet
          {...base}
          sections={[
            { title: 'Contact', fields: [{ label: 'Phone', value: '0903 111 002' }] },
            { title: 'Address', body: '12 Lê Lợi' },
          ]}
        />,
      );

      const sheet = within(screen.getByRole('dialog'));
      expect(sheet.getByText('0903 111 002').getAttribute('data-size')).toBe(size);
      expect(sheet.getByText('12 Lê Lợi').getAttribute('data-size')).toBe(size);
    },
  );

  it('draws a body that is not plain words as it is given, never inside a paragraph', () => {
    draw(
      <Sheet
        {...base}
        sections={[
          {
            title: 'Goods',
            body: (
              <ul data-testid="goods">
                <li>Rice</li>
              </ul>
            ),
          },
        ]}
      />,
    );

    const goods = screen.getByTestId('goods');
    expect(goods.closest('p')).toBeNull();
  });

  it('draws no row of acts where it is given none', () => {
    const { container } = draw(<Sheet {...base} acts={[]} />);

    expect(container.querySelector('[class*="acts"]')).toBeNull();
    const act = vi.fn();
    draw(<Sheet {...base} acts={[{ label: 'Edit', icon: <svg />, onClick: act }]} />);
    expect(screen.getAllByRole('button', { name: 'Edit' })).toHaveLength(1);
  });

  it('gives the focus back to what held it when a keyboard opened it and Escape or the cross closes it, but not when the foot leads away', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 1 });
    const user = userEvent.setup({ delay: null });
    const away = vi.fn();
    function Page() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button onClick={() => setOpen(true)}>Name</button>
          {open && (
            <Sheet
              {...base}
              onClose={() => setOpen(false)}
              foot={{
                main: {
                  label: 'Open full profile',
                  onClick: () => {
                    away();
                    setOpen(false);
                  },
                },
              }}
            />
          )}
        </>
      );
    }
    draw(<Page />);
    const name = screen.getByRole('button', { name: 'Name' });

    await user.tab();
    expect(document.activeElement).toBe(name);
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('dialog')).toBeDefined();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(name));

    await user.keyboard('{Enter}');
    await user.click(await screen.findByRole('button', { name: english.parts.close }));
    await waitFor(() => expect(document.activeElement).toBe(name));

    await user.keyboard('{Enter}');
    await user.click(await screen.findByRole('button', { name: 'Open full profile' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await vi.advanceTimersByTimeAsync(20);
    expect(away).toHaveBeenCalledOnce();
    expect(document.activeElement).not.toBe(name);
  });

  it('opened from a closed draw with nothing focused, it has nothing to give back: closing it leaves the focus where it falls', async () => {
    const user = userEvent.setup({ delay: null });
    const close = vi.fn();
    const { rerender } = draw(<Sheet {...base} opened={false} onClose={close} />);
    expect(screen.queryByRole('dialog')).toBeNull();

    rerender(<Sheet {...base} opened onClose={close} />);
    await screen.findByRole('dialog');
    await user.keyboard('{Escape}');

    expect(close).toHaveBeenCalledOnce();
  });
});

describe('Sheet’s title', () => {
  it('keeps the code given as `whole` on one line, as a piece of its own', () => {
    draw(<Sheet {...base} title="Order DH-261219-001" whole="DH-261219-001" />);

    const title = screen.getByRole('heading', { name: 'Order DH-261219-001' });
    expect(within(title).getByText('DH-261219-001')).not.toBe(title);
  });
});

describe('a Sheet section of words with a link among them', () => {
  it('is drawn in the text style, as plain words are', () => {
    draw(
      <Sheet
        {...base}
        sections={[
          { title: 'Plain', body: 'said' },
          { title: 'Linked', body: <a href="/x">linked</a>, words: true },
        ]}
      />,
    );
    expect(screen.getByText('said').tagName).toBe('P');
    expect(screen.getByRole('link', { name: 'linked' }).parentElement!.tagName).toBe('P');
  });
});
