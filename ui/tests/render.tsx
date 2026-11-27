import type { Language } from '@credo/shared';
import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { Providers } from '../src/frame/Providers';

const inApp = (screen: ReactNode, language: Language, path: string) => (
  <Providers colour="#2f7d6d" language={language} test>
    <MemoryRouter initialEntries={[path]}>{screen}</MemoryRouter>
  </Providers>
);

/** A screen drawn as the app draws it: the look, the words, a router at Settings, or at `path`. */
export function draw(screen: ReactNode, language: Language = 'en', path = '/settings') {
  const drawn = render(inApp(screen, language, path));
  return { ...drawn, rerender: (next: ReactNode) => drawn.rerender(inApp(next, language, path)) };
}

/** The whole app, which brings its own look and words, at `path`. */
export function drawApp(app: ReactNode, path = '/') {
  return render(<MemoryRouter initialEntries={[path]}>{app}</MemoryRouter>);
}
