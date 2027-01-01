import type { DeliveryDoc, SavedDelivery } from '@credo/shared';
import { Stack } from '@mantine/core';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { MenuAct } from '../components/atoms/ActionMenu';
import { orderedPresses, type Press, PressButton } from '../components/molecules/MoveRow';
import { PageFoot } from '../components/organisms/PageFoot';
import { flowIconNode, ICON_SIZES } from '../design-system/tokens';
import type { PageProps } from '../page';
import { usePhoneMoves } from './StatusMoves';

/** What a delivery note's page on a phone draws of its presses. */
export type NotePresses = {
  /** The first two presses and what a press was refused with, pinned at the page's foot; none for a person with no press. */
  foot: ReactNode;
  /** The other moves, for "⋯". */
  menu: MenuAct[];
  /** What a press was refused with where no press is left for the foot: said under the head. */
  says: ReactNode;
};

/** A note's presses on a phone: the press to its driver's own page (`open`, filled), then the company's moves, each
 * outlined, as the row from 768 has them. The moves' own save is held here, and its refusal is said over the foot's
 * presses. */
export function PhoneNotePresses({
  page,
  doc,
  open,
  busy,
  back,
  onDone,
  onTheirs,
  children,
}: {
  page: PageProps;
  doc: DeliveryDoc | null;
  open: Press | undefined;
  /** Another step of the page is under way: every press waits. */
  busy: boolean;
  /** The step back of the "⋯" menu (`useBackAct`). */
  back: { busy: boolean; says: ReactNode };
  onDone: (saved: SavedDelivery) => void;
  onTheirs: (current: DeliveryDoc) => void;
  children: (presses: NotePresses) => ReactNode;
}) {
  const { t } = useTranslation();
  const moves = usePhoneMoves(
    page,
    'request',
    doc,
    (status) => page.api.moveDeliveryStatus(doc!.record.id, { version: doc!.v, status }),
    false,
    onDone,
    onTheirs,
  );
  const held = busy || moves.busy || back.busy;
  const all = [...(open ? [open] : []), ...orderedPresses(moves.moves, undefined, [], moves.press)];
  const [main, second] = all;
  const button = (press: Press) => (
    <PressButton press={press} busy={held} tall wide disabled={false} />
  );
  const says = (
    <>
      {back.says}
      {moves.says}
    </>
  );
  return children({
    foot: main && (
      <PageFoot
        label={t('orders.statusMoves')}
        message={says}
        main={button(main)}
        quiet={second && button(second)}
      />
    ),
    menu: all.slice(2).map(({ word, icon, onPress }) => ({
      label: word,
      icon: icon && flowIconNode(icon, ICON_SIZES.button),
      onClick: onPress!,
      disabled: held,
    })),
    says: main ? null : says,
  });
}

/** A delivery note read on a phone: its head and the cancelled note's box, what the presses and the windows were left
 * with, the tabs (the information among them) and the cancel, the page's last red press. */
export function NotePhone({
  head,
  box,
  says,
  tabs,
  cancel,
  cancelAsk,
}: {
  head: ReactNode;
  box: ReactNode;
  says: ReactNode;
  tabs: ReactNode;
  cancel: ReactNode;
  cancelAsk: ReactNode;
}) {
  return (
    <Stack gap="md">
      {head}
      {box}
      {says}
      {tabs}
      {/* the page's last red press: its shell keeps it off the foot */}
      {cancel && <div data-last-press>{cancel}</div>}
      {cancelAsk}
    </Stack>
  );
}
