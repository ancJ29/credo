import {
  dayCopy,
  filedKindOf,
  madeOn,
  newFiledId,
  type SavedOrder,
  type SaveOrderRequest,
} from '@credo/shared';
import { Stack } from '@mantine/core';
import { useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router';
import { Editor } from '../../parts/OrderForm';
import { putDoc, putOrder } from '../../copies';
import { ApiError } from '../../api';
import { NotThere } from '../../parts/NotThere';
import { newId } from '../../ids';
import { beforeState } from '../../useBefore';
import { useRecordEdit } from '../../useRecordEdit';
import type { PageProps } from '../../page';
import { PageHeader } from '../../components/organisms/PageHeader';
import { OrderOf, SaveSays } from '../../parts/OrderOf';

/** A new order: the form, and the order's own page once it is saved. */
export function NewOrderPage(page: PageProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const client = useQueryClient();
  const record = useRecordEdit<SavedOrder>(page, null);
  /** The add's own id, made at the first press from this device's date and sent at every press after it: a press again after a lost
   * answer, midnight between, is the same order, found on its first day. Dropped when the BFF refuses it, so the next press
   * makes it anew from the date as it stands then (a device whose date was wrong and is set right). */
  const made = useRef<string | null>(null);
  const create = (request: SaveOrderRequest) =>
    void record.save(
      async () => {
        const id = (made.current ??= newFiledId('orders', page.today(), newId()));
        const result = await page.api.createOrder({ ...request, id }).catch((error: unknown) => {
          if (error instanceof ApiError && error.status === 400) made.current = null;
          throw error;
        });
        // Saved by an earlier press with other content: the order as it was saved, and the page says so.
        return result.kind === 'done'
          ? { kind: 'done' as const, doc: result.doc, again: false }
          : {
              kind: 'done' as const,
              doc: { ...result.current, copy: { before: '', after: '' }, request: null },
              again: true,
            };
      },
      {
        put: (saved, { again }) => {
          // The refusal moved no list: its order goes into the day's copy as it was saved.
          if (again)
            putDoc(client, dayCopy('orders', saved.record.day), {
              v: saved.v,
              record: saved.record,
            });
          else putOrder(client, saved);
          void navigate(`/orders/${saved.record.id}`, again ? beforeState('saved') : undefined);
        },
      },
    );
  return (
    <Stack gap="lg">
      <PageHeader title={t('orders.newTitle')} />
      <SaveSays outcome={record.outcome} detail={record.detail} onReload={record.clear} />
      <Editor page={page} existing={null} saving={record.saving} onSave={create} />
    </Stack>
  );
}

/** An order by its id, which says its day: a draft is changed, confirmed or cancelled by whoever may edit; any
 * other is read, with its request, and offers what its state allows. On a phone a draft is read
 * first, as the register, with the pencil in the card; the pencil opens every box and a save
 * leaves the rows it changed open. From 768 the form is open. */
export function OrderPage(page: PageProps) {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  // An address that is no order's id (an old one with a day in it never reaches here) names no order, and asks nothing.
  const day = madeOn(id);
  return day === null || filedKindOf(id) !== 'orders' ? (
    <NotThere back={{ href: '/orders', children: t('orders.back') }}>
      {t('orders.orderNotThere')}
    </NotThere>
  ) : (
    <OrderOf page={page} id={id} day={day} />
  );
}
