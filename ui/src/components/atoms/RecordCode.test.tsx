import userEvent from '@testing-library/user-event';
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { atWidth } from '../../../tests/width';
import { RecordCode } from './RecordCode';

function code(to?: string) {
  draw(<RecordCode code="DH-00012" to={to} />);
}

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
    expect(press.minHeight).toBe('var(--credo-press)');
    expect(press.marginBlock).toBe('calc(-1 * calc((var(--credo-press) - 24px) / 2))');
    tablet.unmount();
    atWidth('wide');
    draw(<RecordCode code="DH-00016" to="/orders/16" />);
    expect(screen.getByRole('link').style.minHeight).toBe('');
  });

  it('is a link to the record’s page where it has an address', () => {
    code('/orders/1');
    expect(screen.getByRole('link', { name: 'DH-00012' }).getAttribute('href')).toBe('/orders/1');
  });

  it('is the code alone, no link, where it has none', () => {
    code();
    expect(screen.getByText('DH-00012')).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('is no link on a phone, where the row it sits in is the press, and stays in the green', () => {
    atWidth('phone');
    draw(<RecordCode code="DH-00016" to="/orders/16" />);
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText('DH-00016').style.color).toContain('brand');
  });

  it('calls what a press on the link adds', async () => {
    const opened = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
    draw(<RecordCode code="DH-00016" to="/orders/16" onClick={opened} />);
    await userEvent.click(screen.getByRole('link', { name: 'DH-00016' }));
    expect(opened).toHaveBeenCalledTimes(1);
  });
});

describe('RecordCode where no row is the press', () => {
  it('is a link on a phone too, a press of 44 px where a finger presses', () => {
    atWidth('phone');
    draw(<RecordCode code="DH-00016" to="/orders/16" onPhone />);
    const link = screen.getByRole('link', { name: 'DH-00016' });
    expect(link.getAttribute('href')).toBe('/orders/16');
    expect(link.style.minHeight).toBe('var(--credo-press)');
  });
});
