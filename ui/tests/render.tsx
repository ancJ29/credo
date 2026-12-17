import type { Language } from '@credo/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, type To } from 'react-router';
import { Providers } from '../src/frame/Providers';
import { makeQueryClient } from '../src/queries';

const inApp = (
  screen: ReactNode,
  language: Language,
  path: string,
  client: ReturnType<typeof makeQueryClient>,
) => (
  <Providers colour="#2f7d6d" language={language} test>
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>{screen}</MemoryRouter>
    </QueryClientProvider>
  </Providers>
);

/** A screen drawn as the app draws it: the look, the words, a router at Settings, or at `path`, and a
 * query client of its own, so no read leaks from one test to the next. */
export function draw(screen: ReactNode, language: Language = 'en', path = '/settings') {
  const client = makeQueryClient();
  const drawn = render(inApp(screen, language, path, client));
  return {
    ...drawn,
    client,
    rerender: (next: ReactNode) => drawn.rerender(inApp(next, language, path, client)),
  };
}

/** The whole app, which brings its own look and words, at `path`. */
export function drawApp(app: ReactNode, path: To = '/') {
  return render(<MemoryRouter initialEntries={[path]}>{app}</MemoryRouter>);
}
