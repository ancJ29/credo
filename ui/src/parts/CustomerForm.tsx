import {
  addCustomerRequestSchema,
  type CustomerDoc,
  normalisePhone,
  phoneIsValid,
  phoneKept,
  phoneShown,
} from '@credo/shared';
import { Stack, Text, Textarea, TextInput } from '@mantine/core';
import { ActionButton } from '../components/atoms/ActionButton';
import { ActionRow } from '../components/atoms/ActionRow';
import { PhoneInput } from '../components/atoms/PhoneInput';
import { DetailField } from '../components/molecules/DetailField';
import { PhoneText } from '../components/molecules/PhoneText';
import { IconAddressBook, IconInfoCircle, IconMapPin, IconNote } from '@tabler/icons-react';
import { type SubmitEvent, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ICON_SIZES, TYPE } from '../design-system/tokens';
import { textIn } from '../listSheet';
import { usePhone } from '../usePhone';
import { DetailColumns, FieldPair } from './DetailCards';
import { NothingYet } from './NothingYet';

import { mergeExtra } from './ownFields';
import { SectionCard } from '../components/organisms/SectionCard';

/**
 * The customer's form. An add is this form with the code box open, as the add pages draw it:
 * `adding` says whether the code is already held by another customer, and the code is then asked
 * by the import's own rule (`addCustomerRequestSchema`'s code) and given to `onSave` beside the
 * rest. A save never changes the code. `reading` is the phone's read: the basic section is left out
 * (the page's card says both), each other section is a folded row with its grey line and shows only
 * what holds a value, and the save is not drawn; without it every box is drawn, the sections being
 * rows held open by `RecordSections` on a phone and today's cards from 768.
 */
export function CustomerForm({
  doc,
  editable,
  saving,
  adding,
  reading,
  onDirty,
  onSave,
}: {
  doc: CustomerDoc;
  editable: boolean;
  saving: boolean;
  /** Adding: whether the code is taken, and where "Hủy" goes (the list); a record's own form has none and "Hủy" puts its boxes back. */
  adding?: { taken: boolean; onCancel: () => void };
  reading?: boolean;
  /** Told whether the boxes hold typed changes not saved yet; told no again when the form goes. */
  onDirty?: (dirty: boolean) => void;
  onSave: (name: string, extra: Record<string, unknown>, code: string) => void;
}) {
  const { t } = useTranslation();
  const phoneWidth = usePhone();
  const { customer } = doc;
  // The values the form was drawn from: "typed" compares with these, not with a newer copy of the record.
  const [first] = useState(() => [
    customer.code,
    customer.name,
    normalisePhone(textIn(customer.extra['phone'])),
    textIn(customer.extra['address']),
    textIn(customer.extra['note']),
  ]);
  const [code, setCode] = useState(first[0]);
  const [name, setName] = useState(first[1]);
  const [phone, setPhone] = useState(first[2]);
  const [address, setAddress] = useState(first[3]);
  const [note, setNote] = useState(first[4]);
  const dirty = [code, name, phone, address, note].some((value, at) => value !== first[at]);
  useEffect(() => {
    onDirty?.(dirty);
    return () => onDirty?.(false);
  }, [dirty, onDirty]);
  const [tried, setTried] = useState(false);
  /** "Hủy": every box back to what the form was drawn from, what is saved. */
  const cancel = () => {
    setCode(first[0]);
    setName(first[1]);
    setPhone(first[2]);
    setAddress(first[3]);
    setNote(first[4]);
    setTried(false);
  };
  const stored = textIn(customer.extra['note']);
  const codeValue = addCustomerRequestSchema.shape.code.safeParse(code.trim());
  const codeError = !adding
    ? undefined
    : tried && !codeValue.success
      ? t('lists.customers.codeInvalid')
      : adding.taken || undefined;

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    setTried(true);
    if (!name.trim() || (adding && !codeValue.success) || (phone !== '' && !phoneIsValid(phone)))
      return;
    // The form starts from the stored bag: a key it does not show survives, and an emptied field
    // removes its own.
    onSave(
      name.trim(),
      mergeExtra(customer.extra, {
        phone: phoneKept(phone, textIn(customer.extra['phone'])).trim() || undefined,
        address: address.trim() || undefined,
        note: note.trim() || undefined,
      }),
      code.trim(),
    );
  };

  const [noteFirst = '', ...noteRest] = note.trim().split('\n');
  const noteLine = noteRest.length > 0 ? `${noteFirst}…` : noteFirst;
  const noteShown = editable || stored;

  const basic = (
    <SectionCard
      fold="basic"
      icon={<IconInfoCircle size={ICON_SIZES.inline} />}
      title={t('lists.customers.basic')}
    >
      <FieldPair>
        <TextInput
          label={t('lists.columns.code')}
          description={adding ? t('lists.write.code') : undefined}
          autoCapitalize={adding ? 'characters' : undefined}
          autoComplete={adding ? 'off' : undefined}
          readOnly={!adding}
          disabled={!editable}
          value={code}
          error={codeError}
          onChange={(event) => setCode(event.currentTarget.value)}
        />
        <TextInput
          label={t('lists.columns.name')}
          readOnly={!editable}
          disabled={!editable}
          value={name}
          error={tried && !name.trim() ? t('lists.customers.nameNeeded') : undefined}
          onChange={(event) => setName(event.currentTarget.value)}
        />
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
      {reading ? (
        phone === '' ? (
          <NothingYet />
        ) : (
          <DetailField label={t('lists.columns.phone')}>
            <PhoneText phone={phone} />
          </DetailField>
        )
      ) : editable ? (
        <PhoneInput
          label={t('lists.columns.phone')}
          value={phone}
          onChange={setPhone}
          showError={tried}
        />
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
      {reading ? (
        address === '' ? (
          <NothingYet />
        ) : (
          <DetailField label={t('lists.columns.address')} value={address} />
        )
      ) : !editable && address === '' ? (
        <NothingYet />
      ) : (
        <TextInput
          aria-label={t('lists.columns.address')}
          readOnly={!editable}
          disabled={!editable}
          value={address}
          onChange={(event) => setAddress(event.currentTarget.value)}
        />
      )}
    </SectionCard>
  );
  const notes = noteShown ? (
    <SectionCard
      fold="note"
      once
      icon={<IconNote size={ICON_SIZES.inline} />}
      title={t('lists.customers.note')}
      line={noteLine}
    >
      {reading ? (
        note === '' ? (
          <NothingYet />
        ) : (
          <Text {...TYPE.fieldValuePhone}>{note}</Text>
        )
      ) : (
        <Textarea
          aria-label={t('lists.customers.note')}
          rows={4}
          readOnly={!editable}
          disabled={!editable}
          value={note}
          onChange={(event) => setNote(event.currentTarget.value)}
        />
      )}
    </SectionCard>
  ) : undefined;

  const submitButton = (
    <ActionButton meaning="main" submit busy={saving} wide={phoneWidth}>
      {adding ? t('lists.customers.create') : t('lists.customers.save')}
    </ActionButton>
  );

  return (
    <form onSubmit={submit}>
      <Stack gap="lg">
        {phoneWidth ? (
          // One ruled list: the rows hold no gap between them.
          <Stack gap={0}>
            {!reading && basic}
            {contacts}
            {where}
            {notes}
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
            side={notes}
          />
        )}
        {editable &&
          !reading &&
          (phoneWidth ? (
            submitButton
          ) : (
            <ActionRow>
              <ActionButton meaning="other" onClick={adding ? adding.onCancel : cancel}>
                {t('parts.cancel')}
              </ActionButton>
              {submitButton}
            </ActionRow>
          ))}
      </Stack>
    </form>
  );
}
