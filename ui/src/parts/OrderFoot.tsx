import { Text } from '@mantine/core';
import { IconArrowRight } from '@tabler/icons-react';
import type { SavedOrder } from '@credo/shared';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { MenuAct } from '../components/atoms/ActionMenu';
import { orderedPresses, type Press, PressButton } from '../components/molecules/MoveRow';
import { FormMessage } from '../components/molecules/FormMessage';
import { PageFoot } from '../components/organisms/PageFoot';
import { flowIconNode, ICON_SIZES } from '../design-system/tokens';
import { usePresses } from '../presses';
import type { useGoodsBack } from './GoodsBack';
import { usePhoneMoves } from './StatusMoves';
import { type OrderPressProps, useOrderPresses } from './useOrderPresses';

/** What an order's page on a phone draws of its presses. */
export type PhonePresses = {
  /** The first two presses that may stand there, the step's question where they answer it and what a press was refused with, pinned at the page's foot; none for a person with no such press. */
  foot: ReactNode;
  /** The other presses, for "⋯", even where one alone. */
  menu: MenuAct[];
  /** Whose turn it is, under the head. */
  turn: string | null;
  /** What a press was refused with where no press is left for the foot: said under the head. */
  says: ReactNode;
  /** The windows of the give and of the reopen, drawn in the page. */
  windows: ReactNode;
};

/**
 * An order's presses on a phone, in the order the row from 768 has them (`orderedPresses`): the press to the driver's
 * page (`toDriver`) and "Đã nhận lại hàng" (`goods`) come before the row's, a delivered order's copy (`again`) after. The first two go to the foot, the first of
 * them at the right, and the rest to "⋯" with "Khách trả hàng" (`returnAct`); the office's report of a delivery in the
 * driver's place is always in "⋯" (`menuOnPhone`). The moves' own save is held here, and
 * every refusal of a press is said over the foot's presses.
 */
export function PhoneOrderPresses({
  children,
  toDriver,
  goods,
  goodsMain,
  returnAct,
  again,
  back,
  says: urgentSays,
  onDone,
  ...row
}: OrderPressProps & {
  children: (presses: PhonePresses) => ReactNode;
  toDriver: Press | undefined;
  goods: ReturnType<typeof useGoodsBack>;
  /** "Đã nhận lại hàng" is the filled press: the page draws no other main act. */
  goodsMain: boolean;
  returnAct: MenuAct | undefined;
  /** A delivered order's "Sao chép đơn", after every other press. */
  again: Press | undefined;
  back: { busy: boolean; says: ReactNode };
  says: ReactNode;
  onDone: (saved: SavedOrder) => void;
}) {
  const { t } = useTranslation();
  const { page, doc, steps, outside, onTheirs } = row;
  const rightsOn = usePresses(page).on;
  const { turn, asked, acts, movesFilled, shortSaid, said, windows } = useOrderPresses(row);
  const moves = usePhoneMoves(
    page,
    'order',
    doc,
    (status) => page.api.moveOrderStatus(doc.record.id, { version: doc.v, status }),
    movesFilled,
    onDone,
    onTheirs,
  );
  const busy =
    moves.busy || steps.busy || outside?.busy === true || back.busy || goods.busy === true;
  const received: Press | undefined = goods.press && {
    key: 'received',
    word: t('orders.receivedBack'),
    meaning: goodsMain ? 'main' : 'other',
    onPress: goods.press,
  };
  const all = [
    ...(toDriver ? [toDriver] : []),
    ...(received ? [received] : []),
    ...orderedPresses(moves.moves, moves.next, acts, moves.press),
    ...(again ? [again] : []),
  ];
  const atFoot = all.filter((press) => press.menuOnPhone !== true).slice(0, 2);
  const [main, second] = atFoot;
  // the question is said only over presses that each answer it
  const answered = atFoot.every((press) => press.isMove);
  const button = (press: Press) => (
    <PressButton press={press} busy={busy} tall wide disabled={false} />
  );
  const says = (
    <>
      {!main && shortSaid !== undefined && <Text>{shortSaid}</Text>}
      {steps.refusal && (
        // under the head, the press gone with the last of the foot's, it may be out of view
        <FormMessage kind="error" reveal={!main}>
          {t(rightsOn ? 'orders.pressForbidden' : steps.refusal)}
        </FormMessage>
      )}
      {said}
      {outside?.says}
      {back.says}
      {urgentSays}
      {moves.says}
      {goods.says}
    </>
  );
  return children({
    foot: main && (
      <PageFoot
        label={t('orders.statusMoves')}
        message={
          <>
            {answered && asked !== undefined && <Text>{asked}</Text>}
            {shortSaid !== undefined && <Text>{shortSaid}</Text>}
            {says}
          </>
        }
        main={button(main)}
        quiet={second && button(second)}
      />
    ),
    menu: [
      ...all
        .filter((press) => !atFoot.includes(press))
        .map(({ word, symbol, icon, onPress }) => ({
          label: word,
          // a company's step may have no icon of its own: every row of the sheet still starts with one
          icon:
            symbol ??
            (icon ? (
              flowIconNode(icon, ICON_SIZES.button)
            ) : (
              <IconArrowRight size={ICON_SIZES.button} />
            )),
          onClick: onPress!,
          disabled: busy,
        })),
      ...(returnAct ? [returnAct] : []),
    ],
    turn,
    says: main ? null : says,
    windows,
  });
}
