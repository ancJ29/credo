import { useState } from 'react';
import { Pager } from '../components/molecules/Pager';
import { contractOf } from './Contract';
import type { PageSize } from './tokens';

/** The gallery's own list: 37 rows, so the pager has two pages at 20 and a phone has 17 to show more of. */
const TOTAL = 37;

/** The rows a search leaves in the narrowed state: one page. */
const NARROWED_TOTAL = 8;

/** The pager over a list of 37 rows, answering its presses as a screen would. */
function PagerSample({ narrowed = false }: { narrowed?: boolean }) {
  const [page, setPage] = useState(1);
  const [size, setSize] = useState<PageSize>(20);
  const [shown, setShown] = useState(20);
  return (
    <div style={{ width: 600, maxWidth: '100%' }}>
      <Pager
        total={narrowed ? NARROWED_TOTAL : TOTAL}
        narrowed={narrowed}
        page={page}
        pageSize={size}
        shown={shown}
        onPage={setPage}
        onSize={(next) => {
          setSize(next);
          setPage(1);
        }}
        onMore={() => setShown((now) => now + 20)}
      />
    </div>
  );
}

/** The pager at a PC's width (the range, the pages, the size) and at a phone's (one "more" button). */
export const PagerStates = contractOf('Pager')!.states.map(({ name }) => ({
  name,
  node: <PagerSample narrowed={name === 'Narrowed to one page'} />,
  ...(name === 'On a phone' ? { phone: true as const } : { pc: true as const }),
}));
