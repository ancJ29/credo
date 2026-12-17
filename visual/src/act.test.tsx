import { act, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { actNow, actSettled } from './act';

function Late() {
  const [n, set] = useState(0);
  useEffect(() => void setTimeout(() => set(1), 5), []);
  return <p>{n}</p>;
}
afterEach(() => vi.useRealTimers());
const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
const wait = () => vi.advanceTimersByTimeAsync(30);
const printed = (spy: { mock: { calls: unknown[][] } }) =>
  spy.mock.calls.filter((c) => String(c[0]).includes('not configured to support act')).length;
const mount = () => {
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  actNow(() => root.render(<Late />));
  return { host, root };
};

it('an act run while the flag is off prints the line; the helper turns the flag on for it and puts it back', async () => {
  vi.useFakeTimers();
  env.IS_REACT_ACT_ENVIRONMENT = true;
  const first = mount();
  env.IS_REACT_ACT_ENVIRONMENT = false;
  const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
  await act(async () => wait());
  expect(printed(spy)).toBe(1);
  expect(first.host.textContent).toBe('1');

  env.IS_REACT_ACT_ENVIRONMENT = true;
  const second = mount();
  env.IS_REACT_ACT_ENVIRONMENT = false;
  expect(second.host.textContent).toBe('0');
  spy.mockClear();
  await actSettled(async () => {
    expect(env.IS_REACT_ACT_ENVIRONMENT).toBe(true);
    await wait();
  });
  expect(second.host.textContent).toBe('1');
  expect(printed(spy)).toBe(0);
  expect(env.IS_REACT_ACT_ENVIRONMENT).toBe(false);
  spy.mockRestore();

  actNow(() => {
    expect(env.IS_REACT_ACT_ENVIRONMENT).toBe(true);
    first.root.unmount();
    second.root.unmount();
  });
  expect(env.IS_REACT_ACT_ENVIRONMENT).toBe(false);
});
