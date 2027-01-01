import type { Language } from '@credo/shared';
import { Divider, Group, Stack, Text } from '@mantine/core';
import { IconClipboardList } from '@tabler/icons-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { ActionButton } from '../components/atoms/ActionButton';
import { Fold } from '../components/atoms/Fold';
import { FormMessage } from '../components/molecules/FormMessage';
import { Dialog } from '../components/organisms/Dialog';
import { useCopy } from '../copies';
import { timeOn } from '../day';
import { ICON_SIZES, TYPE, WEIGHTS } from '../design-system/tokens';
import { letPhotosGo } from '../orderPhotos';
import type { PageProps } from '../page';
import type { TypedForm } from '../typedOrders';

type Unsaved = { id: string; typed: TypedForm };
import { figured, unnamedName } from './orderFormState';

/** The new orders typed on this device and not saved, the form open now left out: one stands open, more are one
 * fold. "Bỏ" asks first. */
export function UnsavedOrders({ page, open }: { page: PageProps; open: string }) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const [store] = useState(() => page.typed);
  const [found, setFound] = useState<Unsaved[]>([]);
  const [asked, setAsked] = useState<string | null>(null);
  const customers = useCopy('customers', page, { every: true });
  useEffect(() => {
    void store?.list('new').then(setFound);
  }, [store]);
  const others = found.filter(({ id }) => id !== open);
  // a name is not "no customer chosen" while the customers are still being read
  if (others.length === 0 || customers.status === 'loading') return null;
  const nameOf = ({ boxes }: TypedForm) =>
    (boxes.walkInOn
      ? boxes.buyer.name.trim() ||
        (page.walkInNoName && boxes.buyer.phone
          ? unnamedName(t('orders.walkIn'), boxes.buyer.phone)
          : '')
      : customers.data?.records.find(({ record }) => record.id === boxes.customerId)?.record
          .name) || t('orders.unsavedNobody');
  const rows = others.map(({ id, typed }, at) => {
    const count = figured(typed.boxes.lines).length;
    return (
      <Stack key={id} gap="xs">
        {at > 0 && <Divider />}
        <Stack gap={0}>
          <Text fw={WEIGHTS.emphasis}>{nameOf(typed)}</Text>
          <Text {...TYPE.caption}>
            {typed.boxes.noLines
              ? t('orders.noProducts')
              : t(count === 1 ? 'orders.linesCountOne' : 'orders.linesCount', { count })}
            {' · '}
            {timeOn(typed.at, page.today(), language)}
          </Text>
        </Stack>
        <Group gap="xs">
          <ActionButton meaning="other" to={`/orders/new?typed=${id}`}>
            {t('orders.goOn')}
          </ActionButton>
          <ActionButton meaning="quiet" opens="dialog" onClick={() => setAsked(id)}>
            {t('orders.letGo')}
          </ActionButton>
        </Group>
      </Stack>
    );
  });
  const gone = others.find(({ id }) => id === asked);
  return (
    <>
      {others.length === 1 ? (
        <FormMessage kind="info" standing title={t('orders.unsaved')}>
          {rows}
        </FormMessage>
      ) : (
        <Fold title={t('orders.unsavedMany', { count: others.length })} titleProps={TYPE.rowTitle}>
          <Stack gap="sm">{rows}</Stack>
        </Fold>
      )}
      <Dialog
        opened={gone !== undefined}
        onClose={() => setAsked(null)}
        sheet
        title={t('orders.letGoAsk')}
        subject={gone && nameOf(gone.typed)}
        confirm={{
          tone: 'danger',
          icon: <IconClipboardList size={ICON_SIZES.button} />,
          lines: [],
        }}
        acts={{
          danger: true,
          others: [{ label: t('parts.cancel'), onClick: () => setAsked(null) }],
          main: {
            label: t('orders.letGo'),
            onClick: () => {
              void store!.remove({ form: 'new', id: asked! });
              // a form whose save was pressed may be an order on the server, its answer lost: the photos it names
              // stay, and the sweep takes the rest
              if (gone!.typed.orderId === undefined) letPhotosGo(page, gone!.typed.boxes.photos);
              setFound(found.filter(({ id }) => id !== asked));
              setAsked(null);
            },
          },
        }}
      />
    </>
  );
}

/** An edit of a saved order kept on the device: when it was last typed, the press that goes on with it where there is
 * one, and "Bỏ", which asks first. `locked`: the order can no longer be changed. */
export function UnsavedEdit({
  page,
  at,
  subject,
  locked,
  confirmed,
  onGoOn,
  onLetGo,
}: {
  page: PageProps;
  at: number;
  /** The order the question is about. */
  subject: string;
  locked: boolean;
  /** Locked, but the order is put right with "Sửa đơn" by this person: said so, not that it cannot change. */
  confirmed?: boolean;
  onGoOn?: (() => void) | undefined;
  onLetGo: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [asked, setAsked] = useState(false);
  return (
    <>
      <FormMessage
        kind={locked ? 'warning' : 'info'}
        standing
        act={
          <Group gap="xs">
            {onGoOn && (
              <ActionButton meaning="other" onClick={onGoOn}>
                {t('orders.editGoOn')}
              </ActionButton>
            )}
            <ActionButton meaning="quiet" opens="dialog" onClick={() => setAsked(true)}>
              {t('orders.letGo')}
            </ActionButton>
          </Group>
        }
      >
        {locked && <Text size="sm">{t(confirmed ? 'orders.confirmedKept' : 'orders.locked')}</Text>}
        <Text size="sm">
          {t('orders.editUnsaved', {
            time: timeOn(at, page.today(), i18n.language as Language),
          })}
        </Text>
      </FormMessage>
      <Dialog
        opened={asked}
        onClose={() => setAsked(false)}
        sheet
        title={t('orders.letGoEditAsk')}
        subject={subject}
        confirm={{
          tone: 'danger',
          icon: <IconClipboardList size={ICON_SIZES.button} />,
          lines: [],
        }}
        acts={{
          danger: true,
          others: [{ label: t('parts.cancel'), onClick: () => setAsked(false) }],
          main: {
            label: t('orders.letGo'),
            onClick: () => {
              setAsked(false);
              onLetGo();
            },
          },
        }}
      />
    </>
  );
}

/** What the orders' list says after a new order's "Hủy", with the press that brings it back, until it is left. */
export function DroppedOrder({ page, id }: { page: PageProps; id: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [store] = useState(() => page.typed);
  const [dropped] = useState(() => store?.discarded(id));
  // Held by the page from here: a way back to this entry of the history offers nothing.
  useEffect(() => store?.dismiss(id), [store, id]);
  if (!store || !dropped) return null;
  return (
    <FormMessage
      kind="success"
      act={
        <ActionButton
          meaning="other"
          onClick={() =>
            void store
              .write({ form: 'new', id }, dropped)
              .then(() => navigate(`/orders/new?typed=${id}`))
          }
        >
          {t('orders.letGoBack')}
        </ActionButton>
      }
    >
      {t('orders.letGoDone')}
    </FormMessage>
  );
}

/** What a new order's form says about where it started: the order copied, and what the lists no longer hold. */
export function StartSays({
  from,
  left,
  photosLeft,
  customerGone,
}: {
  from: { number: string } | undefined;
  left: number;
  photosLeft: boolean;
  customerGone: 'typed' | 'copy' | null;
}) {
  const { t } = useTranslation();
  if (!from && left === 0 && !photosLeft && customerGone === null) return null;
  return (
    <Stack gap={4}>
      {from && <Text>{t('orders.copiedFrom', { number: from.number })}</Text>}
      {customerGone !== null && (
        <FormMessage kind="info">
          {t(customerGone === 'copy' ? 'orders.copyCustomerGone' : 'orders.customerLost')}
        </FormMessage>
      )}
      {left > 0 && (
        <FormMessage kind="info">{t('orders.copyLeftOut', { count: left })}</FormMessage>
      )}
      {photosLeft && <FormMessage kind="info">{t('orders.copyPhotosLeft')}</FormMessage>}
    </Stack>
  );
}
