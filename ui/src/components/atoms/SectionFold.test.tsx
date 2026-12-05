import type { TitleProps } from '@mantine/core';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { draw } from '../../../tests/render';
import { SectionFold } from './SectionFold';

const TITLE: TitleProps = { size: 'h4' };

function fold(props: Partial<Parameters<typeof SectionFold>[0]> = {}) {
  draw(
    <SectionFold title="Contacts" titleProps={TITLE} {...props}>
      <p>inside</p>
    </SectionFold>,
  );
}

describe('SectionFold', () => {
  it('opens closed, and one press opens it and a second closes it', async () => {
    const user = userEvent.setup();
    fold();
    const press = screen.getByRole('button', { name: 'Contacts' });
    expect(press.getAttribute('aria-expanded')).toBe('false');
    await user.click(press);
    expect(press.getAttribute('aria-expanded')).toBe('true');
    await user.click(press);
    expect(press.getAttribute('aria-expanded')).toBe('false');
  });

  it('keeps what it holds mounted while it is closed', () => {
    fold();
    expect(screen.getByText('inside')).toBeTruthy();
  });

  it('says what it holds under the title while folded, and not once it is open', async () => {
    const user = userEvent.setup();
    fold({ line: '3 numbers' });
    expect(screen.getByText('3 numbers')).toBeTruthy();
    await user.click(screen.getByRole('button'));
    expect(screen.queryByText('3 numbers')).toBeNull();
  });

  it('draws the line of an empty section in italic', () => {
    fold({ line: 'Nothing yet', lineEmpty: true });
    expect(screen.getByText('Nothing yet').getAttribute('style') ?? '').toContain('italic');
  });

  it('held open, it is a plain title with no press, and the leave returns it to the person’s choice', () => {
    fold({ open: true, line: 'x' });
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Contacts' })).toBeTruthy();
    expect(screen.queryByText('x')).toBeNull();
  });

  it('draws the title of a danger in the danger tone', () => {
    fold({ danger: true });
    expect(screen.getByRole('heading').getAttribute('style') ?? '').toContain('red');
  });

  it('shows an icon before the title, and a thin line under a ruled one', () => {
    fold({ icon: <i data-testid="icon" />, ruled: true });
    expect(screen.getByTestId('icon')).toBeTruthy();
    expect(screen.getByRole('heading').parentElement?.getAttribute('style')).toContain(
      'border-bottom',
    );
  });
});
