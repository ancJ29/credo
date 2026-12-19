import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { BottomBarContext, FootingContext, useBottomBar, useOwnFoot } from './footing';

/** A frame that lends `register`, which counts what is drawn and hands back the call that says it is gone. */
function lend(context: typeof FootingContext, register: () => () => void) {
  return ({ children }: { children: ReactNode }) => (
    <context.Provider value={register}>{children}</context.Provider>
  );
}

describe.each([
  ['useOwnFoot', useOwnFoot, FootingContext],
  ['useBottomBar', useBottomBar, BottomBarContext],
] as const)('%s', (_name, use, context) => {
  it('tells the frame while on, and takes it back as the page goes', () => {
    const gone = vi.fn();
    const register = vi.fn(() => gone);
    const view = renderHook(() => use(true), { wrapper: lend(context, register) });
    expect(register).toHaveBeenCalledOnce();
    expect(gone).not.toHaveBeenCalled();
    view.unmount();
    expect(gone).toHaveBeenCalledOnce();
  });

  it('tells nothing while off', () => {
    const register = vi.fn(() => () => undefined);
    renderHook(() => use(false), { wrapper: lend(context, register) });
    expect(register).not.toHaveBeenCalled();
  });

  it('does nothing where no frame lends a call', () => {
    expect(() => renderHook(() => use(true)).unmount()).not.toThrow();
  });
});
