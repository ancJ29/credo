import {
  type CustomerDoc,
  normalisePhone,
  phoneIsValid,
  phoneKept,
  phoneShown,
} from '@credo/shared';
import { Stack, Text, Textarea, TextInput } from '@mantine/core';
import { PhoneInput } from '../components/atoms/PhoneInput';
import { DetailField } from '../components/molecules/DetailField';
import { PhoneText } from '../components/molecules/PhoneText';
import { IconAddressBook, IconInfoCircle, IconMapPin, IconNote } from '@tabler/icons-react';
import { type ReactNode, type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ICON_SIZES, TYPE } from '../design-system/tokens';
import { textIn } from '../listSheet';
import { usePhone } from '../usePhone';
import { DetailColumns, FieldPair } from './DetailCards';
import { NothingYet } from './NothingYet';

import { mergeExtra } from '../ownTexts';
import { SaveBar } from '../components/organisms/SaveBar';
import { SectionCard } from '../components/organisms/SectionCard';

/**
 * The customer's page body, drawn as the staff's profile is: read first, boxes only while `editing`.
 * The sections are the basic facts (the name, then the code, which a save never changes), the contact, the
 * address and the note; the page's cards put the basic facts, the contact and the address in the main column and the
 * note and `danger` (the danger zone, not drawn while editing) at the side, below 992 in one column in that
 * order, and a phone's are one ruled list, its basic section left out while reading (the page's card says both). Read, the
 * address and the note are the text under their titles, a missing value "—" from 768 and the words "Chưa có thông tin" on a
 * phone. The save bar stands at the foot while a box differs from what the form was drawn from, counting the changes, and its
 * undo is `onUndo`. A refusal stays under its box after a try.
 */
export function CustomerForm({
  doc,
  editing,
  saving,
  danger,
  onUndo,
  onSave,
}: {
  doc: CustomerDoc;
  /** Whether the details are boxes: only for one who may change them. */
  editing: boolean;
  saving: boolean;
  /** The danger zone, last of the side (and of a phone's list); none while editing or for one who may not delete. */
  danger?: ReactNode;
  /** The save bar's undo: the page reads again, what was typed is dropped. */
  onUndo: () => void;
  onSave: (name: string, extra: Record<string, unknown>) => void;
}) {
  const { t } = useTranslation();
  const phoneWidth = usePhone();
  const { record: customer } = doc;
  // The values the form was drawn from: the bar counts the boxes that differ from these, not from a newer copy of the record.
  const [first] = useState(() => [
    customer.name,
    normalisePhone(textIn(customer.extra['phone'])),
    textIn(customer.extra['address']),
    textIn(customer.extra['note']),
  ]);
  const [name, setName] = useState(first[0]);
  const [phone, setPhone] = useState(first[1]);
  const [address, setAddress] = useState(first[2]);
  const [note, setNote] = useState(first[3]);
  const [tried, setTried] = useState(false);
  const changed = [
    [name, t('lists.columns.name')],
    [phone, t('lists.columns.phone')],
    [address, t('lists.columns.address')],
    [note, t('lists.customers.note')],
  ].flatMap(([value, label], at) => (value !== first[at] ? [label] : []));

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    setTried(true);
    if (!name.trim() || (phone !== '' && !phoneIsValid(phone))) return;
    // The form starts from the stored bag: a key it does not show survives, and an emptied field
    // removes its own.
    onSave(
      name.trim(),
      mergeExtra(customer.extra, {
        phone: phoneKept(phone, textIn(customer.extra['phone'])).trim() || undefined,
        address: address.trim() || undefined,
        note: note.trim() || undefined,
      }),
    );
  };

  const [noteFirst = '', ...noteRest] = note.trim().split('\n');
  const noteLine = noteRest.length > 0 && noteFirst !== '' ? `${noteFirst}…` : noteFirst;
  // Read on a phone, a section with nothing says so in words; from 768 its place is kept and a dash stands in it.
  const lean = phoneWidth && !editing;
  const text = (value: string) =>
    value === '' ? (
      lean ? (
        <NothingYet />
      ) : (
        <Text size="sm">—</Text>
      )
    ) : (
      <Text {...(phoneWidth ? TYPE.fieldValuePhone : { size: 'sm' })}>{value}</Text>
    );

  const basic = (
    <SectionCard
      fold="basic"
      icon={<IconInfoCircle size={ICON_SIZES.inline} />}
      title={t('lists.customers.basic')}
    >
      <FieldPair>
        {editing ? (
          <TextInput
            label={t('lists.columns.name')}
            required
            value={name}
            error={tried && !name.trim() ? t('lists.customers.nameNeeded') : undefined}
            onChange={(event) => setName(event.currentTarget.value)}
          />
        ) : (
          <DetailField label={t('lists.columns.name')} value={customer.name} />
        )}
        <DetailField label={t('lists.columns.code')} value={customer.code} />
      </FieldPair>
    </SectionCard>
  );
  const contacts = (
    <SectionCard
      fold="contacts"
      once
      icon={<IconAddressBook size={ICON_SIZES.inline} />}
      title={t('lists.customers.contacts')}
      line={phoneShown(phone)}
    >
      {editing ? (
        <PhoneInput
          label={t('lists.columns.phone')}
          value={phone}
          onChange={setPhone}
          showError={tried}
        />
      ) : lean && phone === '' ? (
        <NothingYet />
      ) : (
        <DetailField label={t('lists.columns.phone')}>
          <PhoneText phone={phone} />
        </DetailField>
      )}
    </SectionCard>
  );
  const where = (
    <SectionCard
      fold="address"
      once
      icon={<IconMapPin size={ICON_SIZES.inline} />}
      title={t('lists.customers.address')}
      line={address}
    >
      {editing ? (
        <TextInput
          aria-label={t('lists.columns.address')}
          value={address}
          onChange={(event) => setAddress(event.currentTarget.value)}
        />
      ) : (
        // the section's title says it is the address: its text stands under it with no label of its own
        text(address)
      )}
    </SectionCard>
  );
  const notes = (
    <SectionCard
      fold="note"
      once
      icon={<IconNote size={ICON_SIZES.inline} />}
      title={t('lists.customers.note')}
      line={noteLine}
    >
      {editing ? (
        <Textarea
          aria-label={t('lists.customers.note')}
          rows={4}
          value={note}
          onChange={(event) => setNote(event.currentTarget.value)}
        />
      ) : (
        text(note)
      )}
    </SectionCard>
  );

  return (
    <form onSubmit={submit} noValidate>
      <Stack gap="lg">
        {phoneWidth ? (
          // One ruled list: the rows hold no gap between them.
          <Stack gap={0}>
            {!lean && basic}
            {contacts}
            {where}
            {notes}
            {danger}
          </Stack>
        ) : (
          <DetailColumns
            main={
              <Stack gap="lg">
                {basic}
                {contacts}
                {where}
              </Stack>
            }
            side={
              <Stack gap="lg">
                {notes}
                {danger}
              </Stack>
            }
          />
        )}
        {editing && changed.length > 0 && (
          <SaveBar fields={changed} problem={null} busy={saving} onUndo={onUndo} />
        )}
      </Stack>
    </form>
  );
}
