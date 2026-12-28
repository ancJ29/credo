import { can, type DeliveryDoc, NOTE_MAX } from '@credo/shared';
import { Box, Textarea } from '@mantine/core';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { Caption } from '../components/atoms/Caption';
import type { Fact } from '../components/organisms/RecordFacts';
import { DetailField } from '../components/molecules/DetailField';
import { FormMessage } from '../components/molecules/FormMessage';
import { Dialog } from '../components/organisms/Dialog';
import { putDelivery } from '../copies';
import type { PageProps } from '../page';
import { useOpenedOn } from '../useOpenedOn';
import { useSave } from '../useSave';
import { StepSays } from './StepSays';

/**
 * A delivery's memo for its driver, on its own page: `field` is the memo with its pencil, or with none the worded
 * add, both for whoever may send an order while the delivery waits (anybody else reads the memo, and nothing where
 * there is none); `window` is the small window that changes it (one box, "Hủy" and "Lưu", the refusal of the last
 * press inside it; an emptied box takes the memo off) and `says` is what the page says once it is saved. The state
 * is held where this is called, so that a page that draws again at another width keeps it. `onTheirs` shows their
 * newer delivery, and the message goes with the press.
 */
export function useDriverNote(
  page: PageProps,
  doc: DeliveryDoc | null,
  onTheirs: (current: DeliveryDoc) => void,
) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const saving = useSave<DeliveryDoc>(page);
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState<string | null>(null);
  const [saved, setSaved] = useState<{ removed: boolean; v: string } | null>(null);
  // said of the note as that save left it alone: any later act on it saves a new version
  const said = saved && saved.v === doc?.v ? saved : null;
  const may = doc?.record.state === 'waiting' && can(page.user, 'orders.canEdit');
  const note = doc?.record.driverNote ?? '';
  const read = (one: DeliveryDoc) => ({
    v: one.v,
    values: { note: one.record.driverNote ?? '' },
  });
  const opened = useOpenedOn(open && doc ? read(doc) : null, typed === null ? [] : ['note']);
  // what was typed and what the last press said go with the window, at its opening as at its closing
  const show = (next: boolean) => {
    setTyped(null);
    saving.clear();
    setOpen(next);
  };
  const save = async ({ record }: DeliveryDoc, driverNote: string) => {
    setSaved(null);
    const result = await saving.run(() =>
      page.api.setDriverNote(record.id, { version: opened.v, driverNote }),
    );
    if (result) {
      putDelivery(client, result.doc);
      setSaved({ removed: result.doc.record.driverNote === undefined, v: result.doc.v });
      show(false);
    }
  };
  const field = () => {
    if (note !== '') {
      return (
        <DetailField
          label={t('orders.driverNote')}
          value={note}
          act={
            may
              ? { words: t('orders.editDriverNote'), pencil: true, onPress: () => show(true) }
              : undefined
          }
        />
      );
    }
    return (
      may && (
        <Box>
          <ActionButton meaning="other" onClick={() => show(true)}>
            {t('orders.addDriverNote')}
          </ActionButton>
        </Box>
      )
    );
  };
  // a record's card says a memo not there, to whoever may write it, in grey beside the pencil that writes it
  const cell = (): Fact | false => {
    if (note === '' && !may) return false;
    return {
      key: 'driverNote',
      wide: true,
      label: t('orders.driverNote'),
      value: note === '' ? <Caption component="span">{t('orders.noNote')}</Caption> : note,
      ...(may
        ? {
            act: {
              words: t(note === '' ? 'orders.addDriverNote' : 'orders.editDriverNote'),
              pencil: true,
              onPress: () => show(true),
            },
          }
        : {}),
    };
  };
  const drawn = () => {
    if (!open || doc === null || !may) return null;
    const text = typed ?? note;
    const offered = text.trim() !== note && text.trim().length <= NOTE_MAX;
    return (
      <Dialog
        opened
        sheet
        onClose={() => show(false)}
        title={t('orders.driverNote')}
        acts={{
          main: {
            label: t('parts.save'),
            onClick: () => {
              if (offered) void save(doc, text.trim());
            },
            busy: saving.busy,
            disabled: !offered,
          },
          others: [{ label: t('parts.cancel'), onClick: () => show(false) }],
        }}
      >
        <Textarea
          aria-label={t('orders.driverNote')}
          rows={4}
          w="100%"
          maxLength={NOTE_MAX}
          value={text}
          onChange={(event) => setTyped(event.currentTarget.value)}
        />
        <StepSays
          save={saving}
          failed={t('orders.driverNoteFailed')}
          forbidden={t('orders.driverNoteForbidden')}
          onTheirs={(current) => {
            opened.shown(read(current));
            onTheirs(current);
          }}
        />
      </Dialog>
    );
  };
  return {
    field: field(),
    cell: cell(),
    window: drawn(),
    says: said !== null && (
      <FormMessage kind="success">
        {t(said.removed ? 'orders.driverNoteRemoved' : 'orders.driverNoteSaved')}
      </FormMessage>
    ),
    clear: saving.clear,
  };
}
