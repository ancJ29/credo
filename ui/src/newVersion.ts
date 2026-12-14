import { useEffect, useState } from 'react';

/** The address of a page's entry script, the one file whose name changes with every build. */
function entryOf(html: Document) {
  return html.querySelector('script[type="module"][src]')?.getAttribute('src') ?? null;
}

/**
 * Whether the site serves another page than the one open: its `index.html` is read again and its entry
 * script is set against this page's own. Builds are commits, so "newer" cannot be read from them; a
 * different entry script is the page being behind. A read that failed, or a page with no entry script
 * to compare (`dev`, a test), is no.
 */
export async function siteServesAnother(
  own: Document,
  read: (address: string, init: RequestInit) => Promise<Response>,
): Promise<boolean> {
  const mine = entryOf(own);
  if (mine === null) return false;
  try {
    const reply = await read('/index.html', { cache: 'no-store' });
    if (!reply.ok) return false;
    const served = entryOf(new DOMParser().parseFromString(await reply.text(), 'text/html'));
    return served !== null && served !== mine;
  } catch {
    return false;
  }
}

/** Whether a form is open: an element of the page that holds typed text or a chosen file outside a
 * `<form>` marks itself `data-open-form`. */
export const formOpen = (doc: Document) => doc.querySelector('form, [data-open-form]') !== null;

/** Whether a form is open now, watched as the page changes. */
export function useFormOpen(doc: Document = document) {
  const [open, setOpen] = useState(() => formOpen(doc));
  useEffect(() => {
    const look = () => setOpen(formOpen(doc));
    look();
    const watching = new MutationObserver(look);
    watching.observe(doc.body, { childList: true, subtree: true, attributes: true });
    return () => watching.disconnect();
  }, [doc]);
  return open;
}

/** Whether a dialog is open: the refusal's bar, fixed over the top edge, would cover its title and its close on a phone, where a dialog fills the screen, and the dialog says the same in its own line. */
const dialogOpen = (doc: Document) => doc.querySelector('[role="dialog"]') !== null;

/** Whether a dialog is open now, watched as the page changes. */
export function useDialogOpen(doc: Document = document) {
  const [open, setOpen] = useState(() => dialogOpen(doc));
  useEffect(() => {
    const look = () => setOpen(dialogOpen(doc));
    look();
    const watching = new MutationObserver(look);
    watching.observe(doc.body, { childList: true, subtree: true });
    return () => watching.disconnect();
  }, [doc]);
  return open;
}
