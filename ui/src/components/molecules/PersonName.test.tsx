import { screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { draw } from '../../../tests/render';
import { PersonName } from './PersonName';

function Where() {
  const { pathname, state } = useLocation();
  return <p data-testid="where">{`${pathname} ${JSON.stringify(state)}`}</p>;
}

const name = (props: Partial<Parameters<typeof PersonName>[0]> = {}) =>
  draw(
    <MemoryRouter>
      <PersonName name="Nguyễn Thị Lan" to="/staff/1" {...props} />
      <Where />
    </MemoryRouter>,
  );

describe('PersonName', () => {
  it('draws the name as a link to the page it is given, carrying the state it is given', async () => {
    name({ linkState: { list: '?q=a' } });
    await userEvent.click(screen.getByRole('link', { name: 'Nguyễn Thị Lan' }));
    expect(screen.getByTestId('where').textContent).toBe('/staff/1 {"list":"?q=a"}');
  });

  it('draws the short name beside the name, and the avatar before it, when it has them', () => {
    const { container } = name({ shortName: 'Lan', avatar: { letters: 'L' } });
    expect(screen.getByText('Lan')).toBeDefined();
    expect(container.querySelector('[aria-hidden="true"]')?.textContent).toBe('L');
  });

  it('draws neither the short name nor the avatar when it has none', () => {
    const { container } = name();
    expect(screen.queryByText('Lan')).toBeNull();
    expect(container.querySelector('[aria-hidden="true"]')).toBeNull();
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });
});
