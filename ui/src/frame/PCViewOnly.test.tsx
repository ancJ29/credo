import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { Route, Routes } from 'react-router';
import { describe, expect, it } from 'vitest';
import { draw } from '../../tests/render';
import { PCViewOnly } from './PCViewOnly';

function Counter() {
  const [count, setCount] = useState(0);
  return <button onClick={() => setCount(count + 1)}>Pressed {count}</button>;
}

const drawn = () =>
  draw(
    <Routes>
      <Route
        element={
          <PCViewOnly
            title="Import"
            note="Done on a computer."
            back={{ href: '/staff', children: 'Back to staff' }}
          />
        }
      >
        <Route path="/import" element={<Counter />} />
      </Route>
    </Routes>,
    'en',
    '/import',
  );

describe('PCViewOnly', () => {
  // jsdom evaluates no media query, so what shows at a width is held by the classes the stylesheet answers to.
  it('draws the note (the title, the words, the way back) for the widths below `lg` and the page for `lg` and up', () => {
    drawn();
    const note = screen.getByTestId('pc-only-note');
    expect(note.className).toContain('mantine-hidden-from-lg');
    expect(note.textContent).toContain('Import');
    expect(note.textContent).toContain('Done on a computer.');
    expect(screen.getByRole('link', { name: 'Back to staff' }).getAttribute('href')).toBe('/staff');
    // the note stands in a muted panel, the way back is a button
    expect(within(note).getByTestId('note-block')).toBeTruthy();
    expect(screen.getByTestId('pc-only-page').className).toContain('mantine-visible-from-lg');
    expect(screen.getByRole('button', { name: 'Pressed 0' })).toBeTruthy();
  });

  it('keeps the page mounted under the note: its state is the same whichever width the window takes', async () => {
    drawn();
    await userEvent.setup({ delay: null }).click(screen.getByRole('button', { name: 'Pressed 0' }));
    // both are in the document at once; only the stylesheet hides one, so nothing is lost by narrowing
    expect(screen.getByTestId('pc-only-note')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Pressed 1' })).toBeTruthy();
  });
});
