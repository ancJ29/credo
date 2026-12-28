import type { OrderCustomer } from '@credo/shared';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
import { DICTIONARIES } from '../i18n';
import { CallAndMap } from './CallAndMap';

const words = DICTIONARIES.en.myDeliveries;
const customer: OrderCustomer = {
  id: 'c1',
  code: 'KH-1',
  name: 'An',
  extra: { phone: '0901 234 567' },
};

describe('a customer reached by phone alone', () => {
  it('is offered the call on a phone, and nothing on a computer that does not ring', () => {
    atWidth('phone');
    const first = draw(<CallAndMap customer={customer} callOnPhoneAlone />);
    expect(screen.getByRole('link', { name: words.call })).toBeTruthy();
    first.unmount();

    atWidth('wide');
    draw(<CallAndMap customer={customer} callOnPhoneAlone />);
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.queryByText(DICTIONARIES.en.contact.none)).toBeNull();
  });
});
