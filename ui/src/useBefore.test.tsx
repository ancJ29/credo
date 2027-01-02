import { cleanup, render, screen } from '@testing-library/react';
import { useEffect, useLayoutEffect } from 'react';
import { BrowserRouter } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { useMade } from './useBefore';

afterEach(cleanup);

const made = { what: 'saved', v: '1' };

function Order() {
  return <p>{useMade()?.what}</p>;
}

/** The browser standing on the entry before, as it does between a way back and the router hearing of it. */
function GoneBack() {
  useLayoutEffect(() => window.history.replaceState({ idx: 0, key: 'a' }, '', '/orders'), []);
  return null;
}

/** What the entry holds as the page's first passive effects run: a way back can come before them. */
function Seen({ held }: { held: unknown[] }) {
  useEffect(() => void held.push((window.history.state as { usr: unknown }).usr), [held]);
  return null;
}

const onTheOrder = () =>
  window.history.replaceState({ idx: 1, key: 'b', usr: { made } }, '', '/orders/O1');

describe('what a new order’s page hands on', () => {
  it('is said and taken from its entry as the page is drawn', async () => {
    onTheOrder();
    const held: unknown[] = [];
    render(
      <BrowserRouter>
        <Seen held={held} />
        <Order />
      </BrowserRouter>,
    );
    expect(await screen.findByText('saved')).toBeDefined();
    expect(window.location.pathname).toBe('/orders/O1');
    expect((window.history.state as { usr: unknown }).usr).toEqual({});
    expect(held).toEqual([{}]);
  });

  it('never rewrites an entry the person has already gone back to', async () => {
    onTheOrder();
    render(
      <BrowserRouter>
        <GoneBack />
        <Order />
      </BrowserRouter>,
    );
    await screen.findByText('saved');
    expect(window.location.pathname).toBe('/orders');
    expect(window.history.state).toEqual({ idx: 0, key: 'a' });
  });
});
