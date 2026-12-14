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
