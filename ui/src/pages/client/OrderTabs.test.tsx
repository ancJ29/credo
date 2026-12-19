import { DEMO_ORDERS } from '@credo/shared/demo';
import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { openApp } from '../../../tests/open';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const order = DEMO_ORDERS.find((one) => one.state === 'confirmed')!;

beforeEach(hideByWidthNow);

describe('the order page’s tabs', () => {
  it('open on the information whatever tab the address names, and on the one it names where there is one', async () => {
    atWidth('wide');
    openApp(`/orders/${order.id}?tab=nonsense`, { as: 'EMP-0001', language: 'vi' });
    const info = await screen.findByRole('tab', { name: words.orders.tabInfo });
    expect(info.getAttribute('aria-selected')).toBe('true');
    document.body.innerHTML = '';

    openApp(`/orders/${order.id}?tab=lines`, { as: 'EMP-0001', language: 'vi' });
    const lines = await screen.findByRole('tab', { name: words.orders.lines });
    expect(lines.getAttribute('aria-selected')).toBe('true');
  });
});
