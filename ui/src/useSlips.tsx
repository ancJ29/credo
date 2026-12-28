import { can, customerIdOf } from '@credo/shared';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router';
import type { CodesNow } from './codeNow';
import { useCopy } from './copies';
import { WEIGHTS } from './design-system/tokens';
import { useListFields } from './listFields';
import type { PageProps } from './page';
import { useNoteFields } from './parts/NoteOwn';
import { SlipPaper } from './parts/SlipPaper';
import { seesCollect, seesPrices } from './sees';
import { type Slip, type SlipNote, slipOf } from './slip';

/** The longest the print window waits for the logo and the typeface. */
const WAIT_MS = 2000;

/** What is hidden on the screen is not fetched by itself: the logo decoded and the typeface's two weights loaded with the paper's letters, or `WAIT_MS` passed. */
async function ready(paper: HTMLElement) {
  const letters = paper.textContent!;
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    Promise.allSettled([
      ...[...paper.querySelectorAll('img')].map((img) => img.decode()),
      ...[400, WEIGHTS.title].map((weight) =>
        document.fonts.load(`${weight} 10pt "Be Vietnam Pro"`, letters),
      ),
    ]),
    new Promise((done) => {
      timer = setTimeout(done, WAIT_MS);
    }),
  ]);
  clearTimeout(timer);
}

/** A file saved from the print window is named by the page's title. */
const titleOf = ([first, ...rest]: readonly Slip[]) =>
  rest.length === 0 ? first.number : `${first.number} - ${rest[rest.length - 1].number}`;

/**
 * The paper slips of a page's delivery notes, printed by the browser. A press draws them as a child of `body`, hidden on
 * the screen, marks `body` so that nothing else is printed, and opens the print window once the logo and the typeface are
 * in. A phone's print window returns at once, and a paper taken away early prints blank, so the paper stays until the
 * page is touched again (a key or a pointer pressed, which a print window or a phone's sheet does not give it) or left:
 * it is that press's picture, and the browser's own print would give it later in place of the page. Where the company prints no slip, `may` is false and nothing is read or drawn.
 */
export function useSlips(page: PageProps, codes: CodesNow) {
  const { slip: shop, user } = page;
  const fields = useNoteFields(page);
  // Until the company's own fields are held, a slip would leave them out.
  const held = useListFields('deliveries', page).version !== '';
  // The empty phone of a waiting note is filled as its page fills it, by the same right.
  const fills = can(user, 'customers.canView') && can(user, 'customers.canEdit');
  const customers = useCopy('customers', page, {
    every: true,
    enabled: shop !== undefined && fills,
  });
  // A slip pressed while they are read would leave out the phone and the address the page fills a moment later.
  const waits = fills && customers.status === 'loading' && !customers.paused;
  const { pathname, search } = useLocation();
  const here = `${pathname}${search}`;
  const [job, setJob] = useState<{ at: string; slips: readonly Slip[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const paper = useRef<HTMLDivElement>(null);
  const drawn = job !== null && job.at === here && shop !== undefined ? job : null;

  useEffect(() => {
    if (!drawn) return;
    let left = false;
    let was: string | undefined;
    const title = titleOf(drawn.slips);
    const putBack = () => {
      if (was !== undefined && document.title === title) document.title = was;
    };
    const drop = () => {
      document.body.removeAttribute('data-slips');
      setJob(null);
    };
    // heard before the page's own parts, which may stop the event
    const touches = ['keydown', 'pointerdown'] as const;
    document.body.setAttribute('data-slips', '');
    void ready(paper.current!).then(() => {
      setBusy(false);
      if (left) return;
      was = document.title;
      document.title = title;
      window.addEventListener('afterprint', putBack, { once: true });
      window.print();
      for (const touch of touches) window.addEventListener(touch, drop, true);
    });
    return () => {
      left = true;
      for (const touch of touches) window.removeEventListener(touch, drop, true);
      window.removeEventListener('afterprint', putBack);
      putBack();
      document.body.removeAttribute('data-slips');
    };
  }, [drawn]);

  function print(notes: readonly SlipNote[]) {
    setBusy(true);
    setJob({
      at: here,
      slips: notes.map((note) =>
        slipOf(note, {
          fields,
          record: customers.data?.records.find(
            ({ record }) => record.id === customerIdOf(note.customer),
          )?.record,
          codeOf: (line) => codes('products', { id: line.productId, code: line.code }),
          // a page draws no press to print where `may` says no
          language: shop!.language,
          prices: seesPrices(user),
          collects: seesCollect(user),
        }),
      ),
    });
  }

  return {
    may: shop !== undefined && held && !waits,
    busy,
    print,
    paper:
      drawn &&
      createPortal(<SlipPaper ref={paper} shop={shop!} slips={drawn.slips} />, document.body),
  };
}
