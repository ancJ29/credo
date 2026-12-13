import { act } from '@testing-library/react';

/** The device on or off the network, as the browser says it. A test that goes off comes back. */
export const online = (on: boolean) =>
  act(() => void window.dispatchEvent(new Event(on ? 'online' : 'offline')));
