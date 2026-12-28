import { screen } from '@testing-library/react';

/** A page's own way back of that name: the console's menu names the same place, so its link is set
 * aside, and one link alone must be left. */
export function wayBack(name: string): HTMLElement {
  const links = screen
    .getAllByRole('link', { name })
    .filter((link) => !link.closest('nav, [role="navigation"]'));
  if (links.length !== 1) throw new Error(`${links.length} ways back named ${name}`);
  return links[0];
}
