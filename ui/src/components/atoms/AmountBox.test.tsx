import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../../tests/render';
import { AmountBox } from './AmountBox';

describe('AmountBox', () => {
  it('draws its label and its sum', () => {
    draw(<AmountBox label="To collect" amount="945.000 ₫" />);
    expect(screen.getByText('To collect')).not.toBeNull();
    expect(screen.getByText('945.000 ₫')).not.toBeNull();
  });
});
