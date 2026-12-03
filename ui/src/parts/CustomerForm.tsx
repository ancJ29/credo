import { addCustomerRequestSchema, type CustomerDoc } from '@credo/shared';
import { normalisePhone, phoneIsValid, phoneKept } from '../phone';
import { Stack, Textarea, TextInput } from '@mantine/core';
import { ActionButton } from '../components/atoms/ActionButton';
import { PhoneInput } from '../components/atoms/PhoneInput';
import { DetailField } from '../components/molecules/DetailField';
import { PhoneText } from '../components/molecules/PhoneText';
import { IconAddressBook, IconInfoCircle, IconMapPin, IconNote } from '@tabler/icons-react';
import { type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { textIn } from '../listSheet';
import { DetailColumns, FieldPair } from './DetailCards';

import { mergeExtra } from './ownFields';
import { SectionCard } from '../components/organisms/SectionCard';

/**
 * The customer's form. An add is this form with the code box open, as the add pages draw it:
 * `adding` says whether the code is already held by another customer, and the code is then asked
 * by the import's own rule (`addCustomerRequestSchema`'s code) and given to `onSave` beside the
 * rest. A save never changes the code.
 */
export function CustomerForm({
  doc,
  editable,
  saving,
  adding,
  onSave,
}: {
  doc: CustomerDoc;
  editable: boolean;
  saving: boolean;
  adding?: { taken: boolean };
  onSave: (name: string, extra: Record<string, unknown>, code: string) => void;
}) {
  const { t } = useTranslation();
  const { customer } = doc;
  const [code, setCode] = useState(customer.code);
  const [name, setName] = useState(customer.name);
  const [phone, setPhone] = useState(normalisePhone(textIn(customer.extra['phone'])));
  const [address, setAddress] = useState(textIn(customer.extra['address']));
  const [note, setNote] = useState(textIn(customer.extra['note']));
  const [tried, setTried] = useState(false);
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

  return (
    <form onSubmit={submit}>
      <Stack gap="lg">
        <DetailColumns
          main={
            <Stack gap="lg">
              <SectionCard icon={<IconInfoCircle size={14} />} title={t('lists.customers.basic')}>
                <FieldPair>
                  <TextInput
                    label={t('lists.columns.code')}
                    description={adding ? t('lists.write.code') : undefined}
                    autoCapitalize={adding ? 'characters' : undefined}
                    autoComplete={adding ? 'off' : undefined}
                    readOnly={!adding}
                    value={code}
                    error={codeError}
                    onChange={(event) => setCode(event.currentTarget.value)}
                  />
                  <TextInput
                    label={t('lists.columns.name')}
                    readOnly={!editable}
                    value={name}
                    error={tried && !name.trim() ? t('lists.customers.nameNeeded') : undefined}
                    onChange={(event) => setName(event.currentTarget.value)}
                  />
                </FieldPair>
              </SectionCard>
              <SectionCard
                icon={<IconAddressBook size={14} />}
                title={t('lists.customers.contacts')}
              >
                {editable ? (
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
              <SectionCard icon={<IconMapPin size={14} />} title={t('lists.customers.address')}>
                <TextInput
                  aria-label={t('lists.columns.address')}
                  readOnly={!editable}
                  value={address}
                  onChange={(event) => setAddress(event.currentTarget.value)}
                />
              </SectionCard>
            </Stack>
          }
          side={
            editable || stored ? (
              <SectionCard icon={<IconNote size={14} />} title={t('lists.customers.note')}>
                <Textarea
                  aria-label={t('lists.customers.note')}
                  rows={4}
                  readOnly={!editable}
                  value={note}
                  onChange={(event) => setNote(event.currentTarget.value)}
                />
              </SectionCard>
            ) : undefined
          }
        />
        {editable && (
          <ActionButton meaning="main" submit busy={saving}>
            {adding ? t('lists.customers.create') : t('lists.customers.save')}
          </ActionButton>
        )}
      </Stack>
    </form>
  );
}
