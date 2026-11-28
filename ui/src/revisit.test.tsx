import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { openApp } from '../tests/open';
import { DICTIONARIES } from './i18n';

const words = DICTIONARIES.en;
const user = userEvent.setup({ delay: null });
const menu = () => within(screen.getAllByRole('navigation', { name: words.nav.menu })[0]);

describe('a screen visited again', () => {
  it('Staff, a person and back: the list is drawn at once from its last read, with no spinner, while it is read again', async () => {
    const drawn = openApp('/staff');
    await screen.findAllByText('Nguyễn Thị Lan');
    await user.click(screen.getAllByRole('link', { name: 'Nguyễn Thị Lan' })[0]);
    await screen.findByRole('heading', { level: 3, name: words.person.basic });
    // The second read of the list never ends, so only the first read can have drawn it.
    drawn.api.listEmployees.mockImplementation(() => new Promise(() => undefined));

    await user.click(menu().getByRole('link', { name: words.nav.staff }));

    expect(screen.getAllByRole('link', { name: 'Nguyễn Thị Lan' }).length).toBeGreaterThan(0);
    expect(screen.queryByLabelText(words.common.loading)).toBeNull();
    expect(drawn.api.listEmployees).toHaveBeenCalledTimes(2);
  });
});
