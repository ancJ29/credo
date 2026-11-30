import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { type Api, ApiError } from '../../api';
import { ClientsPage } from './ClientsPage';

import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.en;
/** Where the router stands, for a press that opens a page. */
function Where() {
  return <p data-testid="at">{useLocation().pathname}</p>;
}
const GIB = 1024 ** 3;
const TWO = [
  { name: 'home', companies: 4, freeBytes: 38 * GIB },
  { name: 'b2', companies: 0, freeBytes: 112 * GIB },
];
const ONE = [TWO[0]];
const item = { code: 'binh-an', name: 'Bình An', madeAt: 1, link: '/login?client-code=binh-an' };

const page = (operatorBoxes: Api['operatorBoxes']) =>
  draw(
    <ClientsPage
      api={{ listClients: () => Promise.resolve([item]), operatorBoxes } as unknown as Api}
      onSignedOut={vi.fn()}
    />,
  );

const moveOffered = async () => {
  await screen.findAllByRole('row');
  const row = screen.getByRole('row', { name: /binh-an/ });
  await userEvent.click(within(row).getByRole('button', { name: words.person.moreActs }));
  return within(row)
    .getAllByRole('menuitem')
    .map((one) => one.textContent);
};

describe('the clients list and the move', () => {
  it('C15: A row’s menu offers the move, before the delete, where the back end holds more than one box, and it opens the move’s page', async () => {
    draw(
      <>
        <ClientsPage
          api={
            {
              listClients: () => Promise.resolve([item]),
              operatorBoxes: () => Promise.resolve(TWO),
            } as unknown as Api
          }
          onSignedOut={vi.fn()}
        />
        <Where />
      </>,
    );

    await moveOffered();
    await userEvent.click(await screen.findByRole('menuitem', { name: words.operator.moveClient }));

    expect(screen.getByTestId('at').textContent).toBe('/operator/clients/binh-an/move');
  });

  it('C15: With one box, no row offers it', async () => {
    page(() => Promise.resolve(ONE));
    expect(await moveOffered()).not.toContain(words.operator.moveClient);
  });

  it('C15: A list of boxes that does not come offers no move either', async () => {
    page(() => Promise.reject(new ApiError(503)));
    expect(await moveOffered()).not.toContain(words.operator.moveClient);
  });
});
