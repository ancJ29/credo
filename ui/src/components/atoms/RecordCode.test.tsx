import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../../tests/render';
import { atWidth } from '../../../tests/width';
import { RecordCode } from './RecordCode';

describe('RecordCode', () => {
  it('draws the code alone where there is no page, and as a link where there is one', () => {
    const none = draw(<RecordCode code="DH-00016" />);
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText('DH-00016')).toBeTruthy();
    none.unmount();
    draw(<RecordCode code="DH-00016" to="/orders/16" />);
    expect(screen.getByRole('link', { name: 'DH-00016' }).getAttribute('href')).toBe('/orders/16');
  });

  it('is a press of 44 px on a tablet, its extra height taken back by a margin so the words stay where they are, and plain on a PC', () => {
    atWidth('rows');
    const tablet = draw(<RecordCode code="DH-00016" to="/orders/16" />);
    const press = screen.getByRole('link').style;
    expect(press.minHeight).toBe('44px');
    expect(press.marginBlock).toBe('-10px');
    tablet.unmount();
    atWidth('wide');
    draw(<RecordCode code="DH-00016" to="/orders/16" />);
    expect(screen.getByRole('link').style.minHeight).toBe('');
  });

  it('is no link on a phone, where the row it sits in is the press, and stays in the green', () => {
    atWidth('phone');
    draw(<RecordCode code="DH-00016" to="/orders/16" />);
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText('DH-00016').style.color).toContain('brand');
  });
});
