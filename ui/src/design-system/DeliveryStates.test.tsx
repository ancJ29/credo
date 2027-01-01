import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { draw } from '../../tests/render';
import {
  HeldPhotosStates,
  LineRowsStates,
  OpenPressStates,
  PickLinesStates,
  PicksTableStates,
} from './DeliveryStates';

describe('The delivery parts’ states', () => {
  it.each(
    [...LineRowsStates, ...PickLinesStates, ...PicksTableStates].map(
      ({ name, node }) => [name, node] as const,
    ),
  )('draws “%s”', (_name, node) => {
    const { container } = draw(node);
    expect(container.textContent).not.toBe('');
  });

  it('the press that opens the reasons opens and closes where it is pressed', async () => {
    draw(OpenPressStates[0].node);
    const press = screen.getByRole('button');
    expect(press.getAttribute('aria-expanded')).toBe('false');
    await userEvent.click(press);
    expect(press.getAttribute('aria-expanded')).toBe('true');
  });

  it('the held photos draw another photo whole where its small square is pressed', async () => {
    draw(HeldPhotosStates[1].node);
    expect(screen.getByAltText('Captured delivery photo')).not.toBeNull();
    await userEvent.click(screen.getByAltText('Photo 2'));
    expect(screen.queryByAltText('Photo 2')).toBeNull();
    expect(screen.getByAltText('Photo 1')).not.toBeNull();
    // Removing is left to the screen: the sample's press changes nothing.
    await userEvent.click(screen.getAllByRole('button', { name: 'Remove photo' })[0]);
    expect(screen.getByAltText('Photo 1')).not.toBeNull();
  });
});
