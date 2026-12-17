import { madeOn } from '@credo/shared';
import { DEMO_DELIVERIES, DEMO_PRODUCTS, DEMO_TODAY } from '@credo/shared/demo';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link } from 'react-router';
import { describe, expect, it } from 'vitest';
import { openApp } from '../../../tests/open';
import { atWidth } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';

const user = userEvent.setup({ delay: null });
const words = DICTIONARIES.vi;
const stock = words.lists.stock;
/** The driver's waiting delivery of today, its order, and the first of its lines whose product keeps stock. */
const mine = DEMO_DELIVERIES.find(
  (one) => one.day === DEMO_TODAY && one.state === 'waiting' && one.driver.code === 'EMP-0005',
)!;
const line = mine.lines.find((one) =>
  DEMO_PRODUCTS.some((product) => product.id === one.productId && product.stocked),
)!;
const product = DEMO_PRODUCTS.find(({ id }) => id === line.productId)!;
const figures = () => screen.getAllByTestId('stock-figure').map((one) => one.textContent);

describe('a product’s figures follow its orders, company B', () => {
  it('own-stock#story: counts 10, then the order is prepared and the driver takes it, and the product reads what is left with its lines naming the order', async () => {
    atWidth('phone');
    const drawn = openApp(`/products/${product.id}`, {
      language: 'vi',
      ownStatuses: 'prepared',
      beside: (
        <>
          <Link to="/customers">away</Link>
          <Link to={`/products/${product.id}`}>back</Link>
        </>
      ),
    });
    await screen.findByRole('heading', { level: 2, name: product.name });
    await user.click(
      screen.getByRole('button', { name: new RegExp(`^${words.lists.products.stock}`) }),
    );
    await screen.findAllByTestId('stock-figure');
    await user.click(screen.getByRole('button', { name: stock.count }));
    await user.type(
      screen.getByRole('textbox', { name: stock.counted.replace('{{unit}}', product.unit) }),
      '10',
    );
    await user.click(screen.getByRole('button', { name: stock.save }));
    const unit = product.unit;
    await waitFor(() => expect(figures()).toEqual([`10 ${unit}`, `0 ${unit}`]));

    // the office prepares the order, the driver takes it (the delivery itself is pressed by the driver's phone, walked at the stack)
    const versions = async () => {
      const orders = await drawn.api.ordersCopy(mine.order.day, '');
      const deliveries = await drawn.api.deliveriesCopy(madeOn(mine.id)!, '');
      if (!orders.changed || !deliveries.changed) throw new Error('the copies are sent');
      return {
        order: orders.data.records.find((one) => one.record.id === mine.order.id)!.v,
        delivery: deliveries.data.records.find((one) => one.record.id === mine.id)!.v,
      };
    };
    const prepared = await drawn.api.moveOrderStatus(mine.order.id, {
      version: (await versions()).order,
      status: 'prepared',
    });
    expect(prepared).toMatchObject({ kind: 'done' });
    const taken = await drawn.api.moveDeliveryStatus(mine.id, {
      version: (await versions()).delivery,
      status: 'picked-up',
    });
    expect(taken).toMatchObject({ kind: 'done' });

    await user.click(screen.getByRole('link', { name: 'away' }));
    await user.click(await screen.findByRole('link', { name: 'back' }));
    await screen.findByRole('heading', { level: 2, name: product.name });
    await user.click(
      screen.getByRole('button', { name: new RegExp(`^${words.lists.products.stock}`) }),
    );
    const left = 10 - line.quantity;
    await waitFor(() => expect(figures()).toEqual([`${left} ${unit}`, `0 ${unit}`]));
    const lines = screen.getAllByTestId('stock-line').map((one) => one.textContent ?? '');
    // the count, the order set aside, the order taken out: each names the order
    expect(lines).toHaveLength(3);
    expect(lines.filter((one) => one.includes(mine.order.number))).toHaveLength(2);
  });
});
