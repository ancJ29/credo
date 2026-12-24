import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
import { initialsOf, OrderHead } from './OrderHead';

const head = (over: Partial<Parameters<typeof OrderHead>[0]> = {}) => (
  <OrderHead
    number="DH-261219-001"
    status="confirmed"
    statusWord="Mới"
    statusColour="info"
    statusIcon="file-plus"
    facts="19/12/2026 · 1.200.000"
    menu={<button type="button">menu</button>}
    customer={{ name: 'Cửa hàng Hưng Thịnh', to: '/customers/c1', reach: '0901 234 567' }}
    back={{ href: '/orders', children: 'Đơn hàng', parent: 'Đơn hàng' }}
    buttons={<button type="button">press</button>}
    {...over}
  />
);

describe('initialsOf', () => {
  it('takes the first letter of the last two words, in capitals', () => {
    expect(initialsOf('Cửa hàng Hưng Thịnh')).toBe('HT');
    expect(initialsOf('Cửa hàng Minh Anh')).toBe('MA');
    expect(initialsOf('minh')).toBe('M');
    expect(initialsOf('đại lý')).toBe('ĐL');
  });

  it('passes over a word with no letter, and says nothing for a name with none', () => {
    expect(initialsOf('24/7 Phát')).toBe('P');
    expect(initialsOf('  ')).toBe('');
    expect(initialsOf('')).toBe('');
  });

  it('reads the name before its first comma, and the whole name where nothing there holds a letter', () => {
    expect(initialsOf('Anh Tuấn, thầu xây nhà')).toBe('AT');
    expect(initialsOf('Cô Hạnh, sửa nhà')).toBe('CH');
    expect(initialsOf('Nhà thầu Bảo Long')).toBe('BL');
    expect(initialsOf('Chị Lan, chợ Lớn, sạp mới')).toBe('CL');
    expect(initialsOf(', sửa nhà')).toBe('SN');
    expect(initialsOf('24/7, Phát Đạt')).toBe('PĐ');
  });
});

describe('OrderHead', () => {
  it('on a phone draws the number with the menu beside it, the badge and facts, the customer’s card and the buttons, and no way back', () => {
    atWidth('phone');
    draw(head());

    const title = screen.getByRole('heading', { level: 2, name: 'DH-261219-001' });
    expect(within(title.parentElement!).getByRole('button', { name: 'menu' })).toBeTruthy();
    expect(screen.getByText('Mới')).toBeTruthy();
    expect(screen.getByText('19/12/2026 · 1.200.000')).toBeTruthy();
    expect(screen.getByText('HT').getAttribute('aria-hidden')).toBe('true');
    expect(screen.getByRole('link', { name: 'Cửa hàng Hưng Thịnh' }).getAttribute('href')).toBe(
      '/customers/c1',
    );
    expect(screen.getByText('0901 234 567')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'press' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Đơn hàng' })).toBeNull();
    expect(screen.getAllByRole('button', { name: 'menu' })).toHaveLength(1);
  });

  it('on a phone editing a draft keeps the title row: the way back and the stop', () => {
    atWidth('phone');
    draw(head({ stopEdit: <button type="button">Hủy sửa</button> }));

    expect(screen.getByRole('link', { name: 'Đơn hàng' }).getAttribute('href')).toBe('/orders');
    expect(screen.getByRole('button', { name: 'Hủy sửa' })).toBeTruthy();
  });

  it('on a tablet keeps its link back above the head, and the menu at the title', () => {
    atWidth('rows');
    draw(head());

    expect(screen.getByRole('link', { name: 'Đơn hàng' }).getAttribute('href')).toBe('/orders');
    const title = screen.getByRole('heading', { level: 2, name: 'DH-261219-001' });
    expect(within(title.parentElement!).getByRole('button', { name: 'menu' })).toBeTruthy();
  });

  it('on a computer puts the buttons and the menu on the number’s line, and the card under it', () => {
    atWidth('wide');
    draw(head({ tags: <span>nhãn</span> }));

    const title = screen.getByRole('heading', { level: 2, name: 'DH-261219-001' });
    expect(within(title.parentElement!).queryByRole('button', { name: 'menu' })).toBeNull();
    const buttons = screen.getByRole('button', { name: 'press' }).parentElement!;
    expect(within(buttons).getByRole('button', { name: 'menu' })).toBeTruthy();
    expect(screen.getByText('nhãn')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Cửa hàng Hưng Thịnh' })).toBeTruthy();
  });

  it('draws the customer’s name bold alone, with no link and no chevron, where it has no page, and no line for a place it lacks', () => {
    atWidth('wide');
    draw(head({ customer: { name: 'Khách lẻ', reach: '' } }));

    expect(screen.queryByRole('link', { name: 'Khách lẻ' })).toBeNull();
    expect(screen.getByText('Khách lẻ')).toBeTruthy();
    expect(screen.getByText('Khách lẻ').nextElementSibling).toBeNull();
  });
});

describe('OrderHead’s number', () => {
  it('keeps the code inside it on one line, as a piece of its own', () => {
    atWidth('phone');
    draw(head({ number: 'Order DH-261219-001', code: 'DH-261219-001' }));

    const title = screen.getByRole('heading', { level: 2, name: 'Order DH-261219-001' });
    expect(within(title).getByText('DH-261219-001')).not.toBe(title);
  });
});
