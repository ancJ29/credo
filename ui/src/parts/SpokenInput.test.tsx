import { MantineProvider, TextInput } from '@mantine/core';
import { cleanup, render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WindowRoot } from '../useMatches';
import { SpokenInput } from './SpokenInput';

afterEach(cleanup);

/** The markup of a box drawn alone, its made ids read the same. */
const markup = (node: ReactNode) => {
  const { container, unmount } = render(
    <MantineProvider>
      <WindowRoot.Provider value={() => document.documentElement}>{node}</WindowRoot.Provider>
    </MantineProvider>,
  );
  const html = container.innerHTML.replace(/mantine-[a-z0-9]{9}/g, 'id');
  unmount();
  return html;
};

const props = { 'aria-label': 'Ghi lý do', placeholder: 'Ghi lý do', maxLength: 200 };
const plain = () => markup(<TextInput {...props} value="Khách vắng" onChange={() => undefined} />);
const spoken = (on: boolean | undefined) =>
  markup(<SpokenInput {...props} spoken={on} value="Khách vắng" onChange={() => undefined} />);

const onPhone = (phone: boolean) =>
  vi.spyOn(window, 'matchMedia').mockImplementation(
    () =>
      ({
        matches: phone,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      }) as unknown as MediaQueryList,
  );

describe('SpokenInput', () => {
  it('is Mantine’s own box where it is not spoken, and where it is not on a phone', () => {
    const media = onPhone(true);
    expect(spoken(undefined)).toBe(plain());
    expect(spoken(false)).toBe(plain());
    expect(spoken(true)).not.toBe(plain());
    media.mockRestore();
    onPhone(false);
    expect(spoken(true)).toBe(plain());
  });
});
