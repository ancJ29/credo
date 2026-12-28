import { MantineProvider } from '@mantine/core';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { MouseEvent } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { themeOf } from '../../design-system/appTheme';
import { atWidth } from '../../../tests/width';
import { BackLink } from './BackLink';

describe('BackLink', () => {
  it('goes where its caller says, its arrow before its words, in brand-7', () => {
    render(
      <MantineProvider theme={themeOf('#2f7d6d')} env="test">
        <BackLink href="/login">Back to sign in</BackLink>
      </MantineProvider>,
    );

    const link = screen.getByRole('link', { name: 'Back to sign in' });
    expect(link.getAttribute('href')).toBe('/login');
    expect(link.firstElementChild?.tagName.toLowerCase()).toBe('svg');
    expect(link.lastChild?.textContent).toBe('Back to sign in');
    expect(link.style.color).toBe('var(--credo-brand-text)');
  });

  it('inside the app it moves within the app, with no page load', async () => {
    render(
      <MantineProvider theme={themeOf('#2f7d6d')} env="test">
        <MemoryRouter initialEntries={['/here']}>
          <Routes>
            <Route path="/here" element={<BackLink href="/there">Back</BackLink>} />
            <Route path="/there" element={<p>There</p>} />
          </Routes>
        </MemoryRouter>
      </MantineProvider>,
    );

    await userEvent.click(screen.getByRole('link', { name: 'Back' }));

    expect(await screen.findByText('There')).toBeTruthy();
  });

  it('tells the click to its caller, which may stop the move, inside the app or outside it', async () => {
    const stop = vi.fn((event: MouseEvent) => event.preventDefault());
    render(
      <MantineProvider theme={themeOf('#2f7d6d')} env="test">
        <MemoryRouter initialEntries={['/here']}>
          <Routes>
            <Route
              path="/here"
              element={
                <BackLink href="/there" onClick={stop}>
                  Back
                </BackLink>
              }
            />
            <Route path="/there" element={<p>There</p>} />
          </Routes>
        </MemoryRouter>
      </MantineProvider>,
    );

    await userEvent.click(screen.getByRole('link', { name: 'Back' }));

    expect(stop).toHaveBeenCalledOnce();
    expect(screen.queryByText('There')).toBeNull();
  });

  it('outside the app, the same: the click is told', async () => {
    const told = vi.fn((event: MouseEvent) => event.preventDefault());
    render(
      <MantineProvider theme={themeOf('#2f7d6d')} env="test">
        <BackLink href="/login" onClick={told}>
          Back
        </BackLink>
      </MantineProvider>,
    );

    await userEvent.click(screen.getByRole('link', { name: 'Back' }));

    expect(told).toHaveBeenCalledOnce();
  });

  it('given a label, a reader hears it as the name beside the words; given tall, it is 44 px to press', () => {
    render(
      <MantineProvider theme={themeOf('#2f7d6d')} env="test">
        <BackLink href="/staff" label="Back to the staff list" tall>
          Staff
        </BackLink>
      </MantineProvider>,
    );

    const link = screen.getByRole('link', { name: 'Back to the staff list' });
    expect(link.textContent).toBe('Staff');
    expect(link.style.minHeight).toBe('var(--credo-press)');
    expect(link.style.maxWidth).toBe('100%');
    expect(link.style.flexShrink).toBe('0');
    expect(link.style.whiteSpace).toBe('');
  });

  it('is 44 px to press on a tablet and a phone, and its own height at a computer', () => {
    const drawn = () =>
      render(
        <MantineProvider theme={themeOf('#2f7d6d')} env="test">
          <BackLink href="/staff">Back to the list</BackLink>
        </MantineProvider>,
      );
    drawn();
    expect(screen.getByRole('link').style.minHeight).toBe('');
    cleanup();

    atWidth('rows');
    drawn();

    expect(screen.getByRole('link').style.minHeight).toBe('var(--credo-press)');
  });
});
