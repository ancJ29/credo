import { Select } from '@mantine/core';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { draw } from '../../../tests/render';
import { WIDTHS } from '../../design-system/tokens';
import { ButtonPopover } from './ButtonPopover';

const user = userEvent.setup({ delay: null });
const button = (opened: boolean) => (
  <button type="button" aria-label="Open it" aria-expanded={opened}>
    Open
  </button>
);

describe('ButtonPopover', () => {
  it('draws the button alone, opens what it holds under it at the sizes table’s width, and a press on the button closes it again', async () => {
    draw(
      <ButtonPopover button={button}>
        <p>Held</p>
      </ButtonPopover>,
    );
    expect(screen.queryByText('Held')).toBeNull();

    expect(screen.getByRole('button', { name: 'Open it' }).getAttribute('aria-expanded')).toBe(
      'false',
    );

    await user.click(screen.getByRole('button', { name: 'Open it' }));
    const popover = await screen.findByRole('dialog');
    expect(screen.getByRole('button', { name: 'Open it' }).getAttribute('aria-expanded')).toBe(
      'true',
    );
    expect(popover.textContent).toBe('Held');
    expect(popover.getAttribute('style')).toContain(`${WIDTHS.popover / 16}rem`);
    expect(WIDTHS.popover).toBe(280);

    await user.click(screen.getByRole('button', { name: 'Open it' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('given a function it holds what the function draws, handing it the popover’s close', async () => {
    draw(
      <ButtonPopover button={button}>
        {(close) => (
          <button type="button" onClick={close}>
            Choose
          </button>
        )}
      </ButtonPopover>,
    );

    await user.click(screen.getByRole('button', { name: 'Open it' }));
    (await screen.findByRole('button', { name: 'Choose' })).focus();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Open it' }));
  });

  it('opens as wide as two columns where it is told it is wide, never past the page less its margins, in place of the sizes table’s', async () => {
    draw(
      <ButtonPopover button={button} wide>
        <p>Held</p>
      </ButtonPopover>,
    );
    await user.click(screen.getByRole('button', { name: 'Open it' }));
    const popover = await screen.findByRole('dialog');
    expect(popover.getAttribute('style')).toContain(`min(${WIDTHS.popoverTwo}px, calc(100vw - `);
    expect(popover.getAttribute('style')).not.toContain(`${WIDTHS.popover / 16}rem`);
  });

  it('Escape from the button, a press outside and Escape inside close it, each giving the focus back to the button', async () => {
    draw(
      <>
        <input aria-label="Outside" />
        <ButtonPopover button={button}>
          <input aria-label="Inside" />
        </ButtonPopover>
      </>,
    );
    const opener = screen.getByRole('button', { name: 'Open it' });

    await user.click(opener);
    await screen.findByRole('dialog');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(opener);

    await user.click(opener);
    await screen.findByRole('dialog');
    await user.click(screen.getByLabelText('Outside'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await user.click(opener);
    await user.click(await screen.findByLabelText('Inside'));
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(opener);
  });

  it('a drop-down inside answers its own Escape first: the list closes, the popover stays, and the next Escape closes it', async () => {
    draw(
      <ButtonPopover button={button}>
        <Select aria-label="Position" data={['A', 'B']} comboboxProps={{ withinPortal: false }} />
      </ButtonPopover>,
    );

    await user.click(screen.getByRole('button', { name: 'Open it' }));
    const select = await screen.findByRole('combobox', { name: 'Position' });
    await user.click(select);
    expect(select.getAttribute('aria-expanded')).toBe('true');

    await user.keyboard('{Escape}');
    expect(select.getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByRole('dialog')).toBeTruthy();

    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});
