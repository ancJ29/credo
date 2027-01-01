import { MantineProvider } from '@mantine/core';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import { describe, expect, it } from 'vitest';
import { draw, drawApp } from '../../../tests/render';
import { Providers } from '../../frame/Providers';
import { pathBefore, useCameFrom } from '../../cameFrom';
import { PageFoot } from './PageFoot';
import { RecordTop } from './RecordTop';

const user = userEvent.setup({ delay: null });

/** The app's frame, which notes what each place of the history drew, over a record whose list is `/orders`. */
function app(list: string) {
  function Frame() {
    useCameFrom();
    const { pathname, search } = useLocation();
    return (
      <>
        <p data-testid="at">{pathname + search}</p>
        <Link to="/orders?seen=1">to the list</Link>
        <Link to="/customers/c1">to a customer</Link>
        <Link to="/orders/o1">to the record</Link>
        {pathname === '/orders/o1' && (
          <RecordTop
            back={{ href: list, label: 'Back to orders', words: 'Orders' }}
            before={pathBefore}
          />
        )}
      </>
    );
  }
  return drawApp(
    <Providers colour="#2f7d6d" language="en" test>
      <Frame />
    </Providers>,
    '/',
    'new',
  );
}

const at = () => screen.getByTestId('at').textContent;
const go = (name: string) => user.click(screen.getByRole('link', { name }));
const back = () => go('Back to orders');

describe('a record’s way back', () => {
  it('takes the browser’s back where the list is the page before, and else goes to the list with its range', async () => {
    app('/orders?range=week');

    await go('to the list');
    await go('to the record');
    await back();
    // the browser's back: the list as it was, not the link's own address
    await waitFor(() => expect(at()).toBe('/orders?seen=1'));

    await go('to a customer');
    await go('to the record');
    await back();
    await waitFor(() => expect(at()).toBe('/orders?range=week'));
  });

  it('goes to the list where nothing is known of what stood before', async () => {
    app('/orders');
    // a place no path was drawn at stands before this one
    window.history.replaceState({ idx: 40 }, '', '/orders/o1');
    window.dispatchEvent(new PopStateEvent('popstate'));

    await screen.findByRole('link', { name: 'Back to orders' });
    await back();

    await waitFor(() => expect(at()).toBe('/orders'));
  });
});

describe('a record’s top row', () => {
  it('leaves the focus on the act that took the place of the one that ended the edit', async () => {
    function Row() {
      const [editing, setEditing] = useState(true);
      return (
        <RecordTop
          editing={editing}
          acts={
            editing ? (
              <button onClick={() => setEditing(false)}>Cancel</button>
            ) : (
              <button>More</button>
            )
          }
        />
      );
    }
    draw(<Row />);

    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'More' }));
  });

  it('gives the focus to the foot’s act where the row holds no press after the edit', async () => {
    function Page() {
      const [editing, setEditing] = useState(true);
      return (
        <div>
          <RecordTop
            editing={editing}
            acts={editing ? <button onClick={() => setEditing(false)}>Cancel</button> : undefined}
          />
          {!editing && <PageFoot pinned main={<button>Edit</button>} />}
        </div>
      );
    }
    draw(<Page />);

    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Edit' }));
  });
});

describe('a record’s top row outside the app’s router (the gallery)', () => {
  it('draws the way back as a plain link to the list', () => {
    render(
      <MantineProvider env="test">
        <RecordTop back={{ href: '/orders', label: 'Back to orders', words: 'Orders' }} />
      </MantineProvider>,
    );

    expect(screen.getByRole('link', { name: 'Back to orders' }).getAttribute('href')).toBe(
      '/orders',
    );
  });
});
