import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { StepPress } from './StepPress';

describe('StepPress', () => {
  it('is a button named by its label that calls what it is given once', () => {
    const onClick = vi.fn();
    render(
      <StepPress label="Before" onClick={onClick}>
        <i>icon</i>
      </StepPress>,
    );

    const press = screen.getByRole('button', { name: 'Before' });
    expect(press.getAttribute('type')).toBe('button');
    fireEvent.click(press);
    expect(onClick).toHaveBeenCalledOnce();
  });
});
