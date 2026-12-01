import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../../tests/render';
import { ActList } from './ActList';

describe('ActList', () => {
  it('draws each act as a heading over its sentence and lines, with a line between one act and the next, none above the first', () => {
    const { container } = draw(
      <ActList
        acts={[
          { id: 'a', title: 'Saved', changed: 'Changed: Phone', children: <span>An · 09:30</span> },
          { id: 'b', title: 'Added a passkey', children: <span>An · 08:00</span> },
          { id: 'c', title: 'Archived', changed: '', children: <span>An · 07:00</span> },
        ]}
      />,
    );

    expect(screen.getAllByRole('heading', { level: 4 }).map((one) => one.textContent)).toEqual([
      'Saved',
      'Added a passkey',
      'Archived',
    ]);
    expect(screen.getByText('Changed: Phone')).toBeTruthy();
    expect(within(container).getAllByRole('separator')).toHaveLength(2);
    expect(screen.getByText('An · 08:00')).toBeTruthy();
  });
});
