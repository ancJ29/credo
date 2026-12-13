import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../../tests/render';
import { atWidth } from '../../../tests/width';
import { PhoneText } from './PhoneText';

describe('PhoneText', () => {
  it('shows the number as 0912-345-678, a stored older form too', () => {
    draw(<PhoneText phone="0903 111 001" />);

    expect(screen.getByText('0903-111-001')).toBeDefined();
  });

  it('puts a call button beside it: a tel link of the digits, named Call and the number', () => {
    draw(<PhoneText phone="+84 912 345 678" />);

    const call = screen.getByRole('link', { name: 'Call 0912-345-678' });
    expect(call.getAttribute('href')).toBe('tel:0912345678');
  });

  it('draws a dash and no button for no number', () => {
    draw(<PhoneText phone="" />);

    expect(screen.getByText('—')).toBeDefined();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('reads at the phone value size on a phone, as every other value, and at the small size on a PC', () => {
    atWidth('phone');
    const phone = draw(<PhoneText phone="0903111001" />);
    expect(screen.getByText('0903-111-001').style.getPropertyValue('--text-fz')).toBe(
      'var(--mantine-font-size-md)',
    );
    phone.unmount();
    atWidth('wide');
    draw(<PhoneText phone="0903111001" />);
    expect(screen.getByText('0903-111-001').style.getPropertyValue('--text-fz')).toBe(
      'var(--mantine-font-size-sm)',
    );
  });
});
