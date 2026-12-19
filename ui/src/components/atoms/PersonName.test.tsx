import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { NAME_MARK, NamedIn, PersonName } from './PersonName';

const user = userEvent.setup({ delay: null });

describe('PersonName', () => {
  it('is a link to the page where it is given one, and says the click to the caller', async () => {
    const onClick = vi.fn();
    draw(<PersonName name="Minh Phát" to="/customers/c1" onClick={onClick} />);

    const link = screen.getByRole('link', { name: 'Minh Phát' });
    expect(link.getAttribute('href')).toBe('/customers/c1');
    await user.click(link);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('is the name alone, bold and with no link, where there is no page to go to', () => {
    draw(<PersonName name="Khách lẻ" />);

    expect(screen.getByText('Khách lẻ')).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
  });
});

describe('NamedIn', () => {
  it('draws the name where the sentence marks it, as a link, with the words either side', () => {
    const { container } = draw(
      <NamedIn sentence={`Giao cho ${NAME_MARK} hôm nay`} name="An" to="/staff/a" />,
    );

    expect(screen.getByRole('link', { name: 'An' }).getAttribute('href')).toBe('/staff/a');
    expect(container.textContent).toContain('Giao cho An hôm nay');
  });

  it('draws only the first mark as the name, and keeps a later one as it was written', () => {
    const { container } = draw(<NamedIn sentence={`${NAME_MARK} và ${NAME_MARK}`} name="An" />);

    expect(screen.queryByRole('link')).toBeNull();
    expect(container.textContent).toContain(`An và ${NAME_MARK}`);
  });

  it('puts the name after a sentence with no mark', () => {
    const { container } = draw(<NamedIn sentence="Đã giao " name="An" />);

    expect(container.textContent).toContain('Đã giao An');
  });
});
