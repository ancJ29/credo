import { DOCS_META, WALKS_META } from '@credo/shared';

/** The addresses of the two sites the console links to: each from the served page's meta where it has
 * one, else as the build gave it. */
export function outsideAddresses(
  page: Pick<Document, 'querySelector'>,
  built: OutsideAddresses,
): OutsideAddresses {
  const written = (name: string) =>
    page.querySelector(`meta[name="${name}"]`)?.getAttribute('content');
  return {
    walks: written(WALKS_META) ?? built.walks,
    docs: written(DOCS_META) ?? built.docs,
  };
}

/** The addresses of the two sites the console links to, as the build gave them: each only an `https://` address, none where it was not given. */
export type OutsideAddresses = { walks?: string; docs?: string };

/** A link out of the app: a real address and its words. */
export type OutsideLink = { href: string; label: string };

/** The links the console draws, in the order walks then docs: one for each address given that is `https://`, so the local app, the fake and the tests draw none unless given. */
export function outsideLinks(
  addresses: OutsideAddresses | undefined,
  labels: { walks: string; docs: string },
): OutsideLink[] {
  const given = [
    { href: addresses?.walks, label: labels.walks },
    { href: addresses?.docs, label: labels.docs },
  ];
  return given.flatMap(({ href, label }) =>
    href?.startsWith('https://') ? [{ href, label }] : [],
  );
}
