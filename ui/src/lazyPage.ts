import { type ComponentType, lazy } from 'react';

const loaders: (() => Promise<unknown>)[] = [];

/** A page loaded when it is first opened: `lazyPage(() => import('./pages/X'), 'X')` is the page `X` drawn as
 * it was, its props typed as its own, its code a chunk fetched at the route. The caller draws it under a `Suspense`. */
// `any` is what `lazy` itself asks of a component: the page's own props come back through `Page`.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyPage<Name extends string, Page extends ComponentType<any>>(
  load: () => Promise<Record<Name, Page>>,
  name: Name,
) {
  loaders.push(load);
  return lazy(() => load().then((loaded) => ({ default: loaded[name] })));
}

/** Reads the code of every page declared by `lazyPage` so far: a test file that opens the app waits for it
 * before it draws, so that a page's first draw does not wait on its module being read. */
export const loadPages = () => Promise.all(loaders.map((load) => load()));
