import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { atWidth } from '../../../tests/width';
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

describe('a quiet PersonName', () => {
  it('draws the words alone, with no element of its own, where there is no page', () => {
    const quiet = draw(<p data-testid="quiet">{<PersonName quiet name="An" />}</p>);

    expect(screen.getByTestId('quiet').innerHTML).toBe('An');
    quiet.unmount();
  });

  it('is a link of the weight around it, a press of 44 px by padding where a finger presses, and plain on a PC', () => {
    atWidth('rows');
    const tablet = draw(<PersonName quiet name="An" to="/staff/a" />);
    const press = screen.getByRole('link', { name: 'An' });
    expect(press.getAttribute('href')).toBe('/staff/a');
    expect(press.style.paddingBlock).toBe('calc((var(--credo-press) - 1.15em) / 2)');
    expect(press.style.fontWeight).toBe('');
    tablet.unmount();
    atWidth('wide');
    draw(<PersonName quiet name="An" to="/staff/a" />);
    expect(screen.getByRole('link').style.paddingBlock).toBe('');
  });

  it('draws a sentence with no page as one piece of text, and with a page its name as the link', () => {
    const none = draw(
      <p data-testid="said">
        <NamedIn quiet sentence={`Giao cho ${NAME_MARK} hôm nay`} name="An" />
      </p>,
    );
    expect(screen.getByTestId('said').childNodes).toHaveLength(1);
    expect(screen.getByTestId('said').textContent).toBe('Giao cho An hôm nay');
    none.unmount();
    draw(<NamedIn quiet sentence={`Giao cho ${NAME_MARK} hôm nay`} name="An" to="/staff/a" />);
    expect(screen.getByRole('link', { name: 'An' }).style.fontWeight).toBe('');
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
