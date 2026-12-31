import { DEMO_SERVICES, DEMO_TODAY } from '@credo/shared/demo';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { focusManager } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openApp, person } from '../tests/open';
import { drawApp } from '../tests/render';
import { SLOW } from '../tests/wait';
import { App } from './App';
import { CHECK_EVERY_MS, type KeyValue } from './copies';
import { DICTIONARIES } from './i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });

/** Two tabs of one browser: they share the session and what the device stores, each through a store of its own. */
function twoTabs(as?: string) {
  const held = new Map<string, string>();
  const store = (): KeyValue => ({
    get: (key) => Promise.resolve(held.get(key)),
    set: (key, value) => Promise.resolve(void held.set(key, value)),
    del: (key) => Promise.resolve(void held.delete(key)),
    keys: () => Promise.resolve([...held.keys()]),
  });
  const first = openApp('/orders', { as, language: 'vi', plain: true, heldStore: store() });
  const second = drawApp(
    <App
      api={first.api}
      device={first.device}
      passkeys={first.passkeys}
      build={DEMO_SERVICES.build}
      today={() => DEMO_TODAY}
      heldStore={store()}
      test
    />,
    '/orders/new',
  );
  const note = () =>
    within(second.container).findByRole<HTMLTextAreaElement>(
      'textbox',
      { name: words.orders.note },
      SLOW,
    );
  return {
    ...first,
    second,
    note,
    kept: () => [...held].filter(([key]) => key.startsWith('typed|')),
  };
}

/** The person comes back to the tab a minute and more later: the app asks who they are now. */
const comeBack = () => {
  vi.setSystemTime(Date.now() + CHECK_EVERY_MS + 1000);
  act(() => focusManager.setFocused(false));
  act(() => focusManager.setFocused(true));
};

describe('another tab signs in while this one is open', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
  });
  afterEach(() => {
    vi.useRealTimers();
    focusManager.setFocused(undefined);
  });

  it('another person: nothing of the first is written after their sign-out, drawn for the next or offered to them', async () => {
    const tabs = twoTabs('EMP-0001');
    await user.type(await tabs.note(), 'gọi trước');
    await waitFor(() => expect(tabs.kept()).toHaveLength(1), SLOW);

    const firstTab = within(tabs.container);
    await user.click(await firstTab.findByRole('button', { name: person('EMP-0001').name }, SLOW));
    await user.click(await screen.findByRole('menuitem', { name: words.user.signOut }));
    await waitFor(() => expect(tabs.kept()).toHaveLength(0));
    // the next person signs in there
    tabs.device.setAuthId('fake.session');

    await user.type(await tabs.note(), ' nhé');
    expect(tabs.kept()).toHaveLength(0);

    comeBack();
    await waitFor(async () => expect((await tabs.note()).value).toBe(''), SLOW);
    expect(tabs.kept()).toHaveLength(0);
  });

  it('the same person again: what they type goes on being kept', async () => {
    const tabs = twoTabs();
    await user.type(await tabs.note(), 'gọi trước');
    await waitFor(() => expect(tabs.kept()).toHaveLength(1), SLOW);

    tabs.device.setAuthId('fake.session-again');
    comeBack();
    await waitFor(async () => {
      await user.type(await tabs.note(), '.');
      expect(tabs.kept()[0][1]).toContain('.');
    }, SLOW);
  });
});
