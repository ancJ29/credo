import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { openApp } from '../tests/open';
import { DICTIONARIES } from './i18n';

const words = DICTIONARIES.en;
const user = userEvent.setup({ delay: null });
const menu = () => within(screen.getAllByRole('navigation', { name: words.nav.menu })[0]);

describe('a screen visited again', () => {
  it('Staff, a person and back: the list is drawn at once from its last check, with no spinner and no new check inside the minute', async () => {
    const drawn = openApp('/staff');
    await screen.findAllByText('Nguyễn Thị Lan');
    await user.click(screen.getAllByRole('link', { name: 'Nguyễn Thị Lan' })[0]);
    await screen.findByRole('heading', { level: 3, name: words.person.basic });
    await user.click(menu().getByRole('link', { name: words.nav.staff }));

    expect(screen.getAllByRole('link', { name: 'Nguyễn Thị Lan' }).length).toBeGreaterThan(0);
    expect(screen.queryByLabelText(words.common.loading)).toBeNull();
    expect(drawn.api.staffCopy).toHaveBeenCalledTimes(1);
  });
});
