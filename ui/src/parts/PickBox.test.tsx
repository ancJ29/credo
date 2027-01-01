import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openApp } from '../../tests/open';
import { draw } from '../../tests/render';
import { unhurried } from '../../tests/taps';
import { atWidth } from '../../tests/width';
import { DICTIONARIES } from '../i18n';
import { DrawerPick, PickBox, PicksBox } from './PickBox';
import { type Pickable, RecordPicker } from './RecordPicker';

const user = userEvent.setup({ delay: null });
const words = DICTIONARIES.vi;

const PLACES = ['Đà Lạt', 'Huế', 'Vinh'].map((name) => ({ value: name, label: name }));
/** Past the number of rows that stand with no search. */
const MANY: Pickable[] = Array.from({ length: 60 }, (_, at) => {
  const name = at === 57 ? 'Hưng Thịnh' : `Khách ${at + 1}`;
  return { id: `id-${at}`, name, line: `KH-${at}`, words: [name], phone: '' };
});

/** The box drawn on a phone inside a form, whose submit and Escape tell whether the sheet reached them. */
const inForm = (box: React.ReactNode) => {
  atWidth('phone');
  const submitted = vi.fn((event: React.FormEvent) => event.preventDefault());
  draw(<form onSubmit={submitted}>{box}</form>, 'vi');
  return submitted;
};
const press = (name: RegExp) => user.click(screen.getByRole('button', { name }));

describe('a pick box on a phone', () => {
  it('is pressed, not typed; a row is the whole answer and the focus comes back', async () => {
    const onChange = vi.fn();
    const submitted = inForm(<PickBox label="Nơi" data={PLACES} value="Huế" onChange={onChange} />);
    expect(screen.queryByRole('textbox')).toBeNull();
    await press(/^Nơi Huế$/);
    const sheet = await screen.findByRole('dialog', { name: 'Nơi' });
    expect(within(sheet).queryByRole('searchbox')).toBeNull();
    await waitFor(() => expect(document.activeElement?.getAttribute('aria-checked')).toBe('true'));
    await user.click(within(sheet).getByRole('radio', { name: 'Vinh' }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith('Vinh', PLACES[2]);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Nơi/ }));
    expect(submitted).not.toHaveBeenCalled();
  });

  it('closes on the chosen row and on Escape and changes nothing', async () => {
    const onChange = vi.fn();
    inForm(<PickBox label="Nơi" data={PLACES} value="Huế" onChange={onChange} />);
    await press(/^Nơi/);
    await user.click(screen.getByRole('radio', { name: 'Huế' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    await press(/^Nơi/);
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(onChange).not.toHaveBeenCalled();
  });

  it('titles its sheet by its accessible name where it draws no label', async () => {
    inForm(<PickBox aria-label="Nơi giao" data={PLACES} value="Huế" onChange={vi.fn()} />);
    await press(/^Nơi giao/);
    expect(await screen.findByRole('dialog', { name: 'Nơi giao' })).toBeTruthy();
  });

  it('holds nothing while no tick was made', () => {
    inForm(<PicksBox label="Nơi" data={PLACES} value={[]} onChange={vi.fn()} />);
    expect(screen.getByRole('button', { name: /^Nơi/ }).textContent).toBe('');
  });

  it('sends several ticks at "Xong" alone', async () => {
    const onChange = vi.fn();
    const submitted = inForm(
      <PicksBox label="Nơi" data={PLACES} value={['Huế']} onChange={onChange} />,
    );
    await press(/^Nơi/);
    await user.click(screen.getByRole('checkbox', { name: 'Vinh' }));
    await user.click(screen.getByRole('button', { name: 'Đóng' }));
    expect(onChange).not.toHaveBeenCalled();
    await press(/^Nơi/);
    // a tick taken off and put back is the tick it was
    await user.click(screen.getByRole('checkbox', { name: 'Huế' }));
    await user.click(screen.getByRole('checkbox', { name: 'Huế' }));
    await user.click(screen.getByRole('checkbox', { name: 'Đà Lạt' }));
    expect(onChange).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Xong' }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith(['Huế', 'Đà Lạt']);
    expect(submitted).not.toHaveBeenCalled();
  });
});

describe('a filter drawer’s long list on a phone', () => {
  it('takes the row pressed as its value, and its sheet stands above the keyboard', async () => {
    const onChange = vi.fn();
    const viewport = Object.assign(new EventTarget(), { height: 400, offsetTop: 0 });
    vi.stubGlobal('visualViewport', viewport);
    inForm(
      <>
        <span id="place">Nơi</span>
        <DrawerPick labelledBy="place" title="Nơi" choices={PLACES} value="" onChange={onChange} />
      </>,
    );
    await press(/^Nơi/);
    const sheet = await screen.findByRole('dialog', { name: 'Nơi' });
    const under = window.innerHeight - 400;
    await waitFor(() => expect(sheet.style.bottom).toBe(`${under}px`));
    await user.click(within(sheet).getByRole('radio', { name: 'Vinh' }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith('Vinh');
    vi.unstubAllGlobals();
  });
});

describe('a record picker on a phone', () => {
  it('searches only when asked, finds past the first 50, and adds the typed words', async () => {
    const onChange = vi.fn();
    const onAdd = vi.fn();
    inForm(
      <RecordPicker
        label="Khách hàng"
        placeholder="Chọn"
        records={MANY}
        value=""
        onChange={onChange}
        add={{ bare: 'Thêm khách hàng', onAdd }}
        noMatch="Không có"
      />,
    );
    await press(/^Khách hàng/);
    const search = await screen.findByRole('searchbox');
    await waitFor(() => expect(document.activeElement?.getAttribute('role')).toBe('radio'));
    expect(screen.getAllByRole('radio')).toHaveLength(50);
    await user.click(screen.getByRole('button', { name: 'Xem thêm 10' }));
    expect(screen.getAllByRole('radio')).toHaveLength(60);
    await user.type(search, 'hung thinh');
    expect(screen.getAllByRole('radio')).toHaveLength(1);
    await user.clear(search);
    await user.type(search, 'Lan Anh{Enter}');
    expect(screen.getByText('Không có')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Thêm “Lan Anh”' }));
    expect(onAdd).toHaveBeenCalledExactlyOnceWith('Lan Anh');
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('keeps no act closed for a text the page holds, and opens its search on it', async () => {
    const onText = vi.fn();
    inForm(
      <RecordPicker
        label="Khách hàng"
        placeholder="Chọn"
        records={MANY.slice(0, 3)}
        value=""
        onChange={vi.fn()}
        onText={onText}
        text="Khách 2"
        noMatch="Không có"
      />,
    );
    expect(onText).toHaveBeenCalledWith('');
    await press(/^Khách hàng/);
    expect((await screen.findByRole<HTMLInputElement>('searchbox')).value).toBe('Khách 2');
    expect(screen.getAllByRole('radio')).toHaveLength(1);
  });
});

describe('the order form on a phone', () => {
  beforeEach(unhurried);

  it('leaves the quantity unfocused once a product is chosen: no keyboard by itself', async () => {
    atWidth('phone');
    openApp('/orders/new', { as: 'EMP-0001', language: 'vi' });
    const next = () => user.click(screen.getByRole('button', { name: words.orders.stepNext }));
    const chooseFirst = async (label: string) => {
      await user.click(await screen.findByRole('button', { name: new RegExp(`^${label}`) }));
      await user.click(within(await screen.findByRole('dialog')).getAllByRole('radio')[0]);
    };
    await chooseFirst(words.orders.customer);
    await next();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await chooseFirst(words.orders.product);
    // past the moment the form takes to move the focus on
    await act(() => vi.advanceTimersByTimeAsync(1000));
    vi.useRealTimers();

    expect(screen.getByRole('textbox', { name: new RegExp(`^${words.orders.quantity}`) })).not.toBe(
      document.activeElement,
    );
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: new RegExp(`^${words.orders.product}`) }),
    );
  });
});

describe('a searched box from 768', () => {
  it('finds its choices with no accents and in any word order', async () => {
    atWidth('wide');
    draw(<PickBox label="Nơi" searchable data={[{ value: 'dn', label: 'Kho Đà Nẵng' }]} />, 'vi');
    await user.type(screen.getByRole('combobox', { name: 'Nơi' }), 'nang kho');
    expect(screen.getAllByRole('option').map((one) => one.textContent)).toEqual(['Kho Đà Nẵng']);
  });
});
