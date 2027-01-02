import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openApp } from '../tests/open';
import { drawApp } from '../tests/render';
import { FormMessage } from './components/molecules/FormMessage';
import { Providers } from './frame/Providers';
import { DICTIONARIES } from './i18n';
import { useOpensAtTop } from './opensAtTop';

const user = userEvent.setup({ delay: null });

/** The app's frame over a list, a record and a page that says what a save came to. */
function Frame() {
  useOpensAtTop();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const [opened] = useState(pathname);
  return (
    <>
      <p data-testid="at">{pathname + search}</p>
      <p>{opened}</p>
      <Link to="/orders/o1">the record</Link>
      <Link to="/orders/o1?tab=memos">its tab</Link>
      <Link to="/orders/o1?tab=history">its history</Link>
      <Link to="/orders/o1?range=week">its filter</Link>
      <Link to="/orders/o2" replace>
        saved
      </Link>
      <Link to="/said">a message</Link>
      <button onClick={() => void navigate(-1)}>back</button>
      <button onClick={() => void navigate(1)}>forward</button>
      {pathname === '/said' && (
        <FormMessage kind="success" reveal>
          Done
        </FormMessage>
      )}
    </>
  );
}

const app = () =>
  drawApp(
    <Providers colour="#2f7d6d" language="en" test>
      <Frame />
    </Providers>,
    '/orders',
    'new',
  );
const press = (name: string) =>
  user.click(screen.queryByRole('link', { name }) ?? screen.getByRole('button', { name }));

describe('a page opened by a press', () => {
  const scrolled = vi.fn();
  beforeEach(() => {
    scrolled.mockClear();
    vi.spyOn(window, 'scrollTo').mockImplementation(scrolled);
  });
  afterEach(() => vi.restoreAllMocks());

  it('opens at its top, pushed or put in place of the one before; the app’s first page is left alone', async () => {
    app();
    expect(scrolled).not.toHaveBeenCalled();

    await press('the record');
    expect(scrolled.mock.calls).toEqual([[0, 0]]);

    await press('saved');
    expect(scrolled.mock.calls).toEqual([
      [0, 0],
      [0, 0],
    ]);
  });

  it('keeps the browser’s scroll on back and forward, and does not move for a tab, a filter or the history', async () => {
    app();
    await press('the record');
    scrolled.mockClear();

    for (const name of ['its tab', 'its history', 'its filter']) await press(name);
    expect(scrolled).not.toHaveBeenCalled();
    await press('saved');
    scrolled.mockClear();
    await press('back');
    await vi.waitFor(() => expect(screen.getByTestId('at').textContent).toContain('/orders/o1'));
    await press('forward');
    await vi.waitFor(() => expect(screen.getByTestId('at').textContent).toBe('/orders/o2'));

    expect(scrolled).not.toHaveBeenCalled();
  });

  it('is the frame’s, for every page of the app', async () => {
    openApp('/', { as: 'EMP-0001' });
    const [orders] = await screen.findAllByRole('link', { name: DICTIONARIES.en.nav.orders });
    scrolled.mockClear();

    await user.click(orders);

    await vi.waitFor(() => expect(scrolled).toHaveBeenCalledWith(0, 0));
  });

  it('lets a page that reveals a message bring it into view after', async () => {
    const revealed = vi.spyOn(Element.prototype, 'scrollIntoView');
    app();

    await press('a message');

    expect(scrolled).toHaveBeenCalledOnce();
    expect(revealed).toHaveBeenCalled();
    expect(scrolled.mock.invocationCallOrder[0]).toBeLessThan(revealed.mock.invocationCallOrder[0]);
  });
});
