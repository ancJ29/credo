import { DEFAULT_LINE } from '@credo/shared';
import { demoKindOf } from '@credo/shared/demo-kinds';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
import { DICTIONARIES } from '../i18n';
import { FlowView } from './FlowView';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const SPORTSWEAR = demoKindOf('sportswear')!.flow!.line;
const HARDWARE = demoKindOf('hardware')!.flow!.line;

afterEach(() => atWidth('wide'));

/** One head's list of steps. */
const pathOf = (kind: 'order' | 'request') =>
  screen.getByRole('list', { name: words.flow.kind[kind] });
/** The names of a list's steps, as their badges say them. */
const namesOf = (kind: 'order' | 'request') =>
  within(pathOf(kind))
    .getAllByRole('listitem')
    .map((one) => one.querySelector('[data-status]')!.textContent);
const stepOf = (kind: 'order' | 'request', name: string) =>
  within(
    within(pathOf(kind))
      .getAllByRole('listitem')
      .find((one) => one.querySelector('[data-status]')?.textContent === name)!,
  );
const onOrder = (name: string) => words.flow.line.onOrder.replace('{{name}}', name);

describe('the page of a company’s line', () => {
  it('reads as the shop’s day: the order’s steps, then the delivery’s, numbered through, the cancel last', () => {
    draw(<FlowView line={SPORTSWEAR} />, 'vi');

    expect(namesOf('order')).toEqual([
      'Nháp',
      'Chờ kiểm hàng',
      'Chờ hàng',
      'Có hàng, chưa kiểm',
      'Thiếu hàng',
      'Chờ đóng gói',
      'Sẵn sàng giao',
    ]);
    // the side steps alone are drawn a step in from the path
    expect(
      within(pathOf('order'))
        .getAllByRole('listitem')
        .map((one) => one.hasAttribute('data-aside')),
    ).toEqual([false, false, true, false, true, false, false]);
    expect(namesOf('request')).toEqual(['Chờ lấy hàng', 'Đang giao', 'Đã giao', 'Đã hủy']);
    const numbers = within(pathOf('request'))
      .getAllByRole('listitem')
      .map((one) => one.firstElementChild!.textContent);
    expect(numbers).toEqual(['8', '9', '10', '×']);
    expect(screen.queryByText(words.flow.default)).toBeNull();
  });

  it('draws each step’s button by the company’s words', () => {
    draw(<FlowView line={SPORTSWEAR} />, 'vi');

    expect(stepOf('order', 'Chờ kiểm hàng').getByText('Xác nhận')).toBeTruthy();
    expect(stepOf('order', 'Sẵn sàng giao').getByText('Đã đóng gói xong')).toBeTruthy();
    expect(stepOf('request', 'Chờ lấy hàng').getByText('Giao')).toBeTruthy();
    expect(stepOf('request', 'Đang giao').getByText('Đã lấy hàng')).toBeTruthy();
    // no words of the company's: credo's own
    expect(stepOf('order', 'Nháp').getByText(words.flow.button.order.reopen)).toBeTruthy();
    expect(stepOf('request', 'Đã hủy').getByText('Hủy đơn')).toBeTruthy();
  });

  it('says the order’s name only where it reads another than the delivery’s, and that it keeps its step while the note waits', () => {
    draw(
      <FlowView
        line={{
          ...DEFAULT_LINE,
          given: { note: { word: { vi: 'Chờ lấy hàng', en: 'To pick up' } } },
          left: { note: SPORTSWEAR.left!.note, order: SPORTSWEAR.left!.order! },
          delivered: {
            note: { word: { vi: 'Đã giao', en: 'Delivered' } },
            order: { word: { vi: 'Hoàn tất', en: 'Done' } },
          },
          cancelled: {},
        }}
      />,
      'vi',
    );

    expect(stepOf('request', 'Đã giao').getByText(onOrder('Hoàn tất'))).toBeTruthy();
    expect(stepOf('request', 'Đang giao').queryByText(onOrder('Đang giao'))).toBeNull();
    expect(stepOf('request', 'Chờ lấy hàng').getByText(words.flow.line.keeps)).toBeTruthy();
    expect(stepOf('request', 'Đã hủy').getByText(words.flow.line.cancelled)).toBeTruthy();
  });

  it('marks where the goods are held and leave at those two steps, and none where no stock is kept', () => {
    const view = draw(<FlowView line={HARDWARE} />, 'vi');
    expect(screen.getAllByText(words.flow.goods.held)).toHaveLength(1);
    expect(screen.getAllByText(words.flow.goods.out)).toHaveLength(1);

    view.unmount();
    draw(<FlowView line={HARDWARE} stockKept={false} />, 'vi');
    expect(screen.queryByText(words.flow.goods.held)).toBeNull();
    expect(screen.queryByText(words.flow.goods.out)).toBeNull();
  });

  it('says at which step the goods are counted and that the count brings orders to the two after it, and nothing where nothing is counted', () => {
    const line = words.flow.line.counted.replace('{{word}}', words.orders.count);
    const view = draw(<FlowView line={SPORTSWEAR} />, 'vi');

    expect(stepOf('order', 'Có hàng, chưa kiểm').getByText(words.orders.count)).toBeTruthy();
    expect(screen.getAllByText(words.orders.count)).toHaveLength(1);
    expect(stepOf('order', 'Thiếu hàng').getByText(line)).toBeTruthy();
    expect(stepOf('order', 'Chờ đóng gói').getByText(line)).toBeTruthy();
    expect(screen.getAllByText(line)).toHaveLength(2);

    view.unmount();
    const { count: _count, ...uncounted } = SPORTSWEAR;
    draw(<FlowView line={uncounted} />, 'vi');
    expect(screen.queryByText(words.orders.count)).toBeNull();
    expect(screen.queryByText(line)).toBeNull();
  });

  it('tells a company that set nothing it uses credo’s default, with no key and no press', () => {
    draw(<FlowView line={DEFAULT_LINE} />, 'vi');

    expect(screen.getByText(words.flow.default)).toBeTruthy();
    expect(screen.queryByText('accepted')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('shows each key beside its word for who writes the file', () => {
    draw(<FlowView line={DEFAULT_LINE} keys />, 'vi');

    expect(screen.getByText('accepted')).toBeTruthy();
    expect(screen.getByText('delivered')).toBeTruthy();
  });

  it('opens a step’s sheet by the press at the end of its row, on a phone too', async () => {
    atWidth('phone');
    const onEdit = vi.fn();
    draw(<FlowView line={SPORTSWEAR} onEdit={onEdit} />, 'vi');

    await user.click(
      screen.getByRole('button', {
        name: words.flow.sheet.edit.replace('{{name}}', 'Đang giao'),
      }),
    );

    expect(onEdit).toHaveBeenCalledExactlyOnceWith({
      kind: 'request',
      key: 'left',
      order: 'left',
    });
  });

  it('draws the page’s own line under each step, naming the button where two presses stand at it', () => {
    const under = vi.fn((kind: string, step: { key: string }, named: boolean) => (
      <p>{`${kind}/${step.key}${named ? ' named' : ''}`}</p>
    ));
    draw(<FlowView line={SPORTSWEAR} under={under} />, 'vi');

    expect(screen.getByText('order/prepared')).toBeTruthy();
    expect(screen.getByText('request/left')).toBeTruthy();
    expect(screen.getByText('request/delivered named')).toBeTruthy();
    expect(screen.getByText('order/fulfilled named')).toBeTruthy();
    expect(screen.getByText('request/cancelled named')).toBeTruthy();
    expect(screen.getByText('order/cancelled named')).toBeTruthy();
  });

  it('says “Chuyển sang” and the step where the company named no button for it', () => {
    draw(
      <FlowView
        line={{
          steps: [{ key: 'packed', word: { vi: 'Đã đóng gói', en: 'Packed' } }],
          left: { note: { word: { vi: 'Đang đi', en: 'On its way' } } },
        }}
      />,
      'vi',
    );

    const next = (status: string) => words.orders.nextTo.replace('{{status}}', status);
    expect(stepOf('order', 'Đã đóng gói').getByText(next('Đã đóng gói'))).toBeTruthy();
    expect(stepOf('request', 'Đang đi').getByText(next('Đang đi'))).toBeTruthy();
    expect(
      stepOf('order', words.orders.state.confirmed).getByText(words.orders.confirmAlone),
    ).toBeTruthy();
  });
});
