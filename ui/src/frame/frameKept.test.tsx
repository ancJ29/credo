import userEvent from '@testing-library/user-event';
import { screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { hideByWidthNow } from '../../tests/width';
import { openApp, person } from '../../tests/open';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import { SessionEnded } from '../parts/SessionEnded';

const WORD = '·';

/** The page as drawn, without the style blocks the library writes into it (they grow with every render of the file),
 * with its random ids named alike and the two late flags left out: the sliding indicator's, and the
 * shell's `data-resizing`, which stands for a moment after the first draw and is gone by the time a
 * slow machine reads the page. Every word is
 * made one dot, a text and each aria-label, placeholder, title and alt, so the snapshot keeps the
 * markup and not the partners' words. */
/* Mantine's random id is `mantine-` and `Math.random().toString(36).slice(2, 11)`: one to nine
 * characters (a short random number has fewer digits), so the mask takes one to nine, and only in
 * the attributes that carry an id, never in a class such as `mantine-focus-auto`. */
const ID_ATTRIBUTE = /\b(id|for|aria-controls|aria-labelledby|aria-describedby)="([^"]*)"/g;
const maskIds = (_whole: string, name: string, value: string) =>
  `${name}="${value.replace(/mantine-[a-z0-9]{1,9}(?=-|\s|$)/g, 'mantine-ID')}"`;
const maskMantineIds = (html: string) => html.replace(ID_ATTRIBUTE, maskIds);

const markup = () => {
  const page = document.body.cloneNode(true) as HTMLElement;
  for (const style of page.querySelectorAll('style')) style.remove();
  const texts = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
  for (let text = texts.nextNode(); text; text = texts.nextNode()) {
    if (text.nodeValue?.trim()) text.nodeValue = WORD;
  }
  for (const element of page.querySelectorAll('[aria-label], [placeholder], [title], [alt]')) {
    for (const name of ['aria-label', 'placeholder', 'title', 'alt']) {
      if (element.hasAttribute(name)) element.setAttribute(name, WORD);
    }
  }
  return maskMantineIds(page.innerHTML)
    .replace(/ data-initialized="true"/g, '')
    .replace(/ data-resizing="true"/g, '');
};

// These screens draw both forms of an act (words and icon); the stylesheet hides one, so the test does as well.
beforeEach(hideByWidthNow);

describe('the id mask', () => {
  it('masks a random Mantine id of 7, 8 and 9 characters and leaves a class alone', () => {
    const html = (id: string) =>
      `<label for="mantine-${id}" class="mantine-focus-auto" id="mantine-${id}-label" aria-controls="mantine-${id}">`;
    for (const id of ['gmg81g1', 'gmg81g1x', 'gmg81g1xy']) {
      expect(maskMantineIds(html(id))).toBe(html('x').replaceAll('mantine-x', 'mantine-ID'));
    }
  });
});

describe('the screens already inside the app’s frame', () => {
  it('the session-ended prompt keeps the markup it had', () => {
    draw(<SessionEnded status="idle" onContinue={vi.fn()} onSignOut={vi.fn()} />);
    expect(markup()).toMatchSnapshot('session ended');
  });

  it('the operator’s passkeys', async () => {
    openApp('/operator/passkeys', { operator: true });
    await screen.findAllByRole('row');
    expect(markup()).toMatchSnapshot('passkeys');
  });

  it('the ways to sign in, an email and a QR code', async () => {
    openApp(`/staff/${person('EMP-0002').id}`);
    await userEvent.click(
      await screen.findByRole('tab', { name: DICTIONARIES.en.person.tab.signIn }),
    );
    await within(screen.getByRole('tabpanel')).findByRole('button', {
      name: DICTIONARIES.en.person.emailAdd,
    });
    expect(markup()).toMatchSnapshot('ways');
  });
});
