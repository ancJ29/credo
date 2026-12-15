import { act, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { actNow, actSettled } from './act';

function Late() {
  const [n, set] = useState(0);
  useEffect(() => void setTimeout(() => set(1), 5), []);
  return <p>{n}</p>;
}
const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
const wait = () => new Promise<void>((r) => setTimeout(r, 30));
const printed = (spy: { mock: { calls: unknown[][] } }) =>
  spy.mock.calls.filter((c) => String(c[0]).includes('not configured to support act')).length;

it('an act run while the flag is off prints the line; the helper turns the flag on for it and puts it back', async () => {
  const root = createRoot(document.body.appendChild(document.createElement('div')));
  actNow(() => root.render(<Late />));
  env.IS_REACT_ACT_ENVIRONMENT = false;
  const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

  await act(async () => wait());
  expect(printed(spy)).toBe(1);

  root.render(<Late />);
  spy.mockClear();
  await actSettled(wait);
  expect(printed(spy)).toBe(0);
  expect(env.IS_REACT_ACT_ENVIRONMENT).toBe(false);
  spy.mockRestore();
  actNow(() => root.unmount());
  expect(env.IS_REACT_ACT_ENVIRONMENT).toBe(false);
});
