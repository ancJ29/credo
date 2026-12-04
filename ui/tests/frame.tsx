import { MantineProvider } from '@mantine/core';
import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { themeOf } from '../src/design-system/appTheme';
import { createI18n } from '../src/i18n';
import { WindowRoot } from '../src/useMatches';

/** Draws a part inside a frame whose own window answers every media query with `matches` while the page's window answers a PC's (the gallery's phone plate): a part that reads the page's window draws its PC form there, one that reads its frame's draws what the frame says. Its root is the window the parts ask their width of, as `Providers` gives it. Returns the frame's body to read from (`within(body)`), and the way to take the frame away. */
export function drawInFrame(part: ReactNode, matches: boolean) {
  const frame = document.createElement('iframe');
  document.body.append(frame);
  const doc = frame.contentDocument!;
  Object.assign(frame.contentWindow!, {
    matchMedia: () => ({
      matches,
      addEventListener: () => {},
      removeEventListener: () => {},
    }),
  });
  const drawn = render(
    <I18nextProvider i18n={createI18n('en')}>
      <MantineProvider theme={themeOf('#2f7d6d')} env="test">
        <WindowRoot.Provider value={() => doc.documentElement}>{part}</WindowRoot.Provider>
      </MantineProvider>
    </I18nextProvider>,
    { container: doc.body.appendChild(doc.createElement('div')) },
  );
  return {
    body: doc.body,
    leave: () => {
      drawn.unmount();
      frame.remove();
    },
  };
}
