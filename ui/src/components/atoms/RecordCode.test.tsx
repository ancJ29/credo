import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../../tests/render';
import { RecordCode } from './RecordCode';

function code(to?: string) {
  draw(<RecordCode code="DH-00012" to={to} />);
}

describe('RecordCode', () => {
  it('is a link to the record’s page where it has an address', () => {
    code('/orders/1');
    expect(screen.getByRole('link', { name: 'DH-00012' }).getAttribute('href')).toBe('/orders/1');
  });

  it('is the code alone, no link, where it has none', () => {
    code();
    expect(screen.getByText('DH-00012')).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
  });
});
