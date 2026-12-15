import { act } from 'react';

const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };

/**
 * A scene's run sets React's act flag to false so that it schedules as in a browser; an `act` run
 * under that flag prints "not configured to support act(...)" when an update lands in it. The flag
 * is true while this `act` runs and back as it was after it.
 */
export async function actSettled(work: () => void | Promise<void>): Promise<void> {
  const before = env.IS_REACT_ACT_ENVIRONMENT;
  env.IS_REACT_ACT_ENVIRONMENT = true;
  try {
    await act(async () => {
      await work();
    });
  } finally {
    env.IS_REACT_ACT_ENVIRONMENT = before;
  }
}

/** The same for a synchronous `act`: a render or an unmount. */
export function actNow(work: () => void): void {
  const before = env.IS_REACT_ACT_ENVIRONMENT;
  env.IS_REACT_ACT_ENVIRONMENT = true;
  try {
    act(work);
  } finally {
    env.IS_REACT_ACT_ENVIRONMENT = before;
  }
}
