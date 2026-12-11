import { act, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { pointer } from '../../../tests/pointer';
import { atWidth } from '../../../tests/width';
import { keepTextSize } from '../../textScale';
import { draw } from '../../../tests/render';
import { Placeholder } from './Placeholder';
import { ListRow, type RowAct } from './ListRow';
import { DICTIONARIES } from '../../i18n';

const actsFor = (name: string) => DICTIONARIES.en.parts.rowActs.replace('{{name}}', name);
const actsPrefix = new RegExp(`^${DICTIONARIES.en.parts.rowActs.split('{{')[0]}`);

const acts: RowAct[] = [
  { label: 'QR code', icon: <svg data-icon="qr" />, onClick: vi.fn() },
  { label: 'Call', icon: <svg data-icon="call" />, href: 'tel:0903111001' },
];

/** The row as a screen holds it: swiped open or not. */
function Held({
  over = {},
  onOpen = vi.fn(),
  onSwiped,
}: {
  over?: Partial<Parameters<typeof ListRow>[0]>;
  onOpen?: () => void;
  onSwiped?: (open: boolean) => void;
}) {
  const [swiped, setSwiped] = useState(false);
  return (
    <ListRow
      name="Nguyễn Thị Lan"
      line="Quản lý"
      acts={acts}
      {...over}
      swiped={swiped}
      onSwiped={(open) => {
        setSwiped(open);
        onSwiped?.(open);
      }}
      onOpen={onOpen}
    />
  );
}

const slideOf = () => screen.getByRole('button', { name: 'Nguyễn Thị Lan' }).parentElement!;

describe('ListRow', () => {
  it('is one button named by the name alone, its line the description, and a press opens the record', async () => {
    const onOpen = vi.fn();
    draw(<Held onOpen={onOpen} over={{ lead: <i data-testid="lead" /> }} />);

    const row = screen.getByRole('button', { name: 'Nguyễn Thị Lan' });
    expect(row.getAttribute('aria-labelledby')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Nguyễn Thị Lan', description: 'Quản lý' })).toBe(
      row,
    );
    expect(row.querySelector('[data-testid="lead"]')).not.toBeNull();
    await userEvent.click(row);
    expect(onOpen).toHaveBeenCalledOnce();
  });

  it('shows a placeholder in italic where its line is empty, a tag after the line, and neither where it has no line, placeholder or tag', () => {
    const view = draw(
      <Held
        over={{
          line: '',
          placeholder: <Placeholder inline>No position</Placeholder>,
          tag: <b>Trial</b>,
          acts: [],
        }}
      />,
    );
    const words = screen.getByText('No position');
    expect(words.style.fontStyle).toBe('italic');
    expect(
      screen.getByRole('button', { name: 'Nguyễn Thị Lan', description: 'No position' }),
    ).toBeDefined();
    expect(screen.getByText('Trial')).toBeDefined();
    view.unmount();

    const bare = draw(<Held over={{ line: undefined, acts: [] }} />);
    const row = screen.getByRole('button', { name: 'Nguyễn Thị Lan' });
    expect(row.getAttribute('aria-describedby')).toBeNull();
    expect(row.querySelector('[class*="line"]')).toBeNull();
    bare.unmount();

    draw(<Held over={{ line: undefined, tag: <b>Trial</b>, acts: [] }} />);
    expect(screen.getByText('Trial')).toBeDefined();
    expect(
      screen.getByRole('button', { name: 'Nguyễn Thị Lan' }).getAttribute('aria-describedby'),
    ).toBeNull();
  });

  it('draws a divider inset to the words, none above a group’s first row', () => {
    const view = draw(<Held />);
    expect(view.container.querySelector('[class*="divider"]')).not.toBeNull();
    view.unmount();
    const first = draw(<Held over={{ first: true }} />);
    expect(first.container.querySelector('[class*="divider"]')).toBeNull();
  });

  it('draws each act behind the row, the first on the brand’s colour, a call as a link, and the acts follow the row in the tab order', () => {
    const view = draw(<Held />);

    const buttons = view.container.querySelectorAll('button, a');
    expect([...buttons].map((one) => one.textContent)).toEqual([
      'Nguyễn Thị LanQuản lý',
      'QR code',
      'Call',
    ]);
    expect(screen.getByRole('link', { name: 'Call' }).getAttribute('href')).toBe('tel:0903111001');
    expect(screen.getByRole('button', { name: 'QR code' }).className).toContain('main');
    expect(screen.getByRole('link', { name: 'Call' }).className).toContain('other');
  });

  it('opens on a left drag past half the acts, keeps the finger’s travel, and the click after it does not open the record', () => {
    const onOpen = vi.fn();
    const onSwiped = vi.fn();
    draw(<Held onOpen={onOpen} onSwiped={onSwiped} />);

    pointer(slideOf(), 'pointerdown', { x: 300, y: 20 });
    pointer(slideOf(), 'pointermove', { x: 280, y: 22 });
    expect(slideOf().style.transform).toBe('translateX(-20px)');
    pointer(slideOf(), 'pointermove', { x: 100, y: 22 });
    // never past the acts’ own width
    expect(slideOf().style.transform).toBe('translateX(-160px)');
    pointer(slideOf(), 'pointerup', { x: 100, y: 22 });
    expect(onSwiped).toHaveBeenCalledExactlyOnceWith(true);
    expect(slideOf().style.transform).toBe('translateX(-160px)');
    fireEvent.click(screen.getByRole('button', { name: 'Nguyễn Thị Lan' }));
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('a drag to the right from the open row slides it back with the finger, shut once past half the acts', () => {
    const onSwiped = vi.fn();
    draw(<Held onSwiped={onSwiped} />);
    pointer(slideOf(), 'pointerdown', { x: 300, y: 20 });
    pointer(slideOf(), 'pointermove', { x: 100, y: 20 });
    pointer(slideOf(), 'pointerup');
    expect(slideOf().style.transform).toBe('translateX(-160px)');

    pointer(slideOf(), 'pointerdown', { x: 100, y: 20 });
    pointer(slideOf(), 'pointermove', { x: 160, y: 20 });
    expect(slideOf().style.transform).toBe('translateX(-100px)');
    pointer(slideOf(), 'pointerup');
    // less than half the acts' width back: it stays open
    expect(onSwiped).toHaveBeenLastCalledWith(true);
    pointer(slideOf(), 'pointerdown', { x: 100, y: 20 });
    pointer(slideOf(), 'pointermove', { x: 200, y: 20 });
    expect(slideOf().style.transform).toBe('translateX(-60px)');
    pointer(slideOf(), 'pointerup');
    expect(onSwiped).toHaveBeenLastCalledWith(false);
    expect(slideOf().style.transform).toBe('translateX(0px)');
  });

  it('goes back shut on a short left drag, and a drag to the right never pulls it past its place', () => {
    const onSwiped = vi.fn();
    draw(<Held onSwiped={onSwiped} />);

    pointer(slideOf(), 'pointerdown', { x: 300, y: 20 });
    pointer(slideOf(), 'pointermove', { x: 270, y: 20 });
    pointer(slideOf(), 'pointerup');
    expect(onSwiped).toHaveBeenLastCalledWith(false);
    pointer(slideOf(), 'pointerdown', { x: 100, y: 20 });
    pointer(slideOf(), 'pointermove', { x: 200, y: 20 });
    expect(slideOf().style.transform).toBe('translateX(0px)');
    pointer(slideOf(), 'pointercancel');
    expect(slideOf().style.transform).toBe('translateX(0px)');
  });

  it('does not swipe on a mostly down drag, nor on a tap, nor before the slop, and a press still opens it', async () => {
    const onOpen = vi.fn();
    const onSwiped = vi.fn();
    draw(<Held onOpen={onOpen} onSwiped={onSwiped} />);

    pointer(slideOf(), 'pointermove', { x: 0, y: 0 });
    pointer(slideOf(), 'pointerdown', { x: 300, y: 20 });
    pointer(slideOf(), 'pointermove', { x: 297, y: 22 });
    pointer(slideOf(), 'pointermove', { x: 280, y: 80 });
    pointer(slideOf(), 'pointermove', { x: 100, y: 90 });
    pointer(slideOf(), 'pointerup');
    pointer(slideOf(), 'pointerdown', { x: 10, y: 10 });
    pointer(slideOf(), 'pointerup');
    expect(onSwiped).not.toHaveBeenCalled();
    expect(slideOf().style.transform).toBe('translateX(0px)');
    await userEvent.click(screen.getByRole('button', { name: 'Nguyễn Thị Lan' }));
    expect(onOpen).toHaveBeenCalledOnce();
  });

  it('takes no drag where it has no acts', () => {
    const onSwiped = vi.fn();
    draw(<Held over={{ acts: [] }} onSwiped={onSwiped} />);

    pointer(slideOf(), 'pointerdown', { x: 300, y: 20 });
    pointer(slideOf(), 'pointermove', { x: 100, y: 20 });
    pointer(slideOf(), 'pointerup');
    expect(onSwiped).not.toHaveBeenCalled();
  });

  it('a press on the open row closes it and opens nothing, and an act pressed acts and closes it', async () => {
    const onOpen = vi.fn();
    const onSwiped = vi.fn();
    const qr = vi.fn();
    draw(
      <Held
        onOpen={onOpen}
        onSwiped={onSwiped}
        over={{ acts: [{ ...acts[0], onClick: qr }, acts[1]] }}
      />,
    );
    pointer(slideOf(), 'pointerdown', { x: 300, y: 20 });
    pointer(slideOf(), 'pointermove', { x: 100, y: 20 });
    pointer(slideOf(), 'pointerup');
    onSwiped.mockClear();

    await userEvent.click(screen.getByRole('button', { name: 'Nguyễn Thị Lan' }));
    expect(onSwiped).toHaveBeenCalledExactlyOnceWith(false);
    expect(onOpen).not.toHaveBeenCalled();
    expect(slideOf().style.transform).toBe('translateX(0px)');

    await userEvent.click(screen.getByRole('button', { name: 'QR code' }));
    expect(qr).toHaveBeenCalledOnce();
    await userEvent.click(screen.getByRole('link', { name: 'Call' }));
    expect(onSwiped).toHaveBeenLastCalledWith(false);
  });

  it('does not slide the row open where an act is given the focus by a tap or after a dialog, and says the act’s width once, to the stylesheet', () => {
    const onSwiped = vi.fn();
    draw(<Held onSwiped={onSwiped} />);

    act(() => screen.getByRole('button', { name: 'QR code' }).focus());

    expect(screen.getByRole('button', { name: 'QR code' })).toBe(document.activeElement);
    expect(onSwiped).not.toHaveBeenCalled();
    expect(slideOf().style.transform).toBe('translateX(0px)');
    expect(slideOf().parentElement!.style.getPropertyValue('--act-width')).toBe('80px');
  });

  it('a phone at Rất lớn draws each act wider by the scale and slides the row as far as the acts are wide', () => {
    atWidth('phone');
    keepTextSize('larger');
    draw(<Held onSwiped={vi.fn()} />);
    expect(slideOf().parentElement!.style.getPropertyValue('--act-width')).toBe('104px');
    keepTextSize('normal');
  });

  it('an act without an action only closes the row, and the row slides open while an act holds the focus', async () => {
    const onSwiped = vi.fn();
    draw(
      <Held onSwiped={onSwiped} over={{ acts: [{ label: 'Plain', icon: <svg /> }, acts[1]] }} />,
    );

    await userEvent.tab();
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Plain' })).toBe(document.activeElement);
    expect(onSwiped).toHaveBeenLastCalledWith(true);
    expect(slideOf().style.transform).toBe('translateX(-160px)');
    await userEvent.click(screen.getByRole('button', { name: 'Plain' }));
    expect(onSwiped).toHaveBeenLastCalledWith(false);
    await userEvent.tab();
    expect(screen.getByRole('link', { name: 'Call' })).toBe(document.activeElement);
    expect(onSwiped).toHaveBeenLastCalledWith(true);
  });

  it('ends in an action icon named for the person that calls `onMenu`, beside the row’s press and never inside it; none given, none drawn', async () => {
    const onMenu = vi.fn();
    const onOpen = vi.fn();
    const view = draw(<Held onOpen={onOpen} over={{ onMenu }} />);

    const dots = screen.getByRole('button', { name: actsFor('Nguyễn Thị Lan') });
    expect(dots.getAttribute('aria-haspopup')).toBe('dialog');
    expect(screen.getByRole('button', { name: 'Nguyễn Thị Lan' }).contains(dots)).toBe(false);
    await userEvent.click(dots);
    expect(onMenu).toHaveBeenCalledOnce();
    expect(onOpen).not.toHaveBeenCalled();
    view.unmount();

    draw(<Held />);
    expect(screen.queryByRole('button', { name: actsPrefix })).toBeNull();
  });

  it('draws the name grey for a locked record, and plain for any other', () => {
    const view = draw(<Held over={{ dim: true }} />);
    expect(screen.getByText('Nguyễn Thị Lan').className).toContain('dim');
    view.unmount();
    draw(<Held />);
    expect(screen.getByText('Nguyễn Thị Lan').className).not.toContain('dim');
  });

  it('draws calm only where it is asked: the calm class on its root, and none otherwise', () => {
    const calm = draw(<Held over={{ look: 'calm' }} />);
    expect(slideOf().parentElement!.getAttribute('data-look')).toBe('calm');
    calm.unmount();
    draw(<Held />);
    expect(slideOf().parentElement!.hasAttribute('data-look')).toBe(false);
  });

  it('calm: with no "⋯" the row is the slide’s last child, so it ends 16 from the edge; with one, the "⋯" is', () => {
    const none = draw(<Held over={{ look: 'calm' }} />);
    const row = screen.getByRole('button', { name: 'Nguyễn Thị Lan' });
    expect(row.parentElement!.lastElementChild).toBe(row);
    none.unmount();
    draw(<Held over={{ look: 'calm', onMenu: vi.fn() }} />);
    const menu = screen.getByRole('button', { name: actsFor('Nguyễn Thị Lan') });
    expect(menu.parentElement!.lastElementChild).toBe(menu);
  });

  it('calm: the action icon is drawn at the field size (smaller than the button size), as the 48 px press wants', () => {
    const calm = draw(<Held over={{ look: 'calm', onMenu: vi.fn() }} />);
    const small = screen
      .getByRole('button', { name: actsFor('Nguyễn Thị Lan') })
      .querySelector('svg')!
      .getAttribute('width');
    calm.unmount();
    draw(<Held over={{ onMenu: vi.fn() }} />);
    const large = screen
      .getByRole('button', { name: actsFor('Nguyễn Thị Lan') })
      .querySelector('svg')!
      .getAttribute('width');
    expect(Number(small)).toBeLessThan(Number(large));
  });
});
