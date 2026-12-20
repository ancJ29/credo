// @vitest-environment-options {"url": "https://www.credo.test/sign-up"}
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { openApp } from '../../tests/open';
import { DICTIONARIES } from '../i18n';

const left = vi.hoisted(() => vi.fn());
vi.mock('../leave', () => ({ leave: left }));

const user = userEvent.setup({ delay: null });
const words = DICTIONARIES.en;

describe('the sign-up page, where the company’s address is of another origin', () => {
  it('leaves the page for the company’s own address, which is of the other origin', async () => {
    openApp('/sign-up', { out: true });
    await user.type(await screen.findByLabelText(/Company name/), 'Vật liệu Hưng Thịnh');
    await user.type(screen.getByLabelText(/Your full name/), 'Hoa');
    await user.type(screen.getByLabelText(/Your phone number/), '0901 234 567');

    await userEvent.click(screen.getByRole('button', { name: words.signUp.submit }));

    await vi.waitFor(() => expect(left).toHaveBeenCalledOnce());
    const address = String(left.mock.calls[0]?.[0]);
    expect(address).toBe('https://vat-lieu-hung-thinh.credo.test/login');
    expect(screen.queryByRole('heading', { name: words.signUp.waitingTitle })).toBeNull();
  });
});
