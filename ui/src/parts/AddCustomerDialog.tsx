import { addCustomerRequestSchema, phoneIsValid, phoneKept } from '@credo/shared';
import { Stack, Textarea, TextInput } from '@mantine/core';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { PhoneInput } from '../components/atoms/PhoneInput';
import { Dialog } from '../components/organisms/Dialog';
import { putDoc } from '../copies';
import { mergeExtra } from '../ownTexts';
import type { PageProps } from '../page';
import { useSave } from '../useSave';

const EMPTY = { name: '', code: '', phone: '', address: '', note: '' };

/** Adding a customer, in a dialog over the list, as `AddPersonDialog` adds a person. Whoever may add gives a name and a code (2 to 20 letters, digits or dashes, by the import's own rule) and may give a phone, an address and a note; a code the list already holds is said at its box, which takes the focus, every box kept as typed. A failed or forbidden add is the dialog's own line. Added, the customer goes into the list's copy and their page opens. */
export function AddCustomerDialog({ page, onClose }: { page: PageProps; onClose: () => void }) {
  const { api } = page;
  const { t } = useTranslation();
  const navigate = useNavigate();
  const client = useQueryClient();
  const { busy, outcome, run } = useSave<null>(page);
  const [form, setForm] = useState(EMPTY);
  const [tried, setTried] = useState(false);
  /** The code typed is one the list already holds. */
  const [taken, setTaken] = useState(false);
  const codeBox = useRef<HTMLInputElement>(null);
  const change = (next: Partial<typeof form>) => {
    setForm((was) => ({ ...was, ...next }));
    if (next.code !== undefined) setTaken(false);
  };
  // A taken code is read at its box, which takes the focus so that a screen reader says it.
  useEffect(() => {
    if (taken) codeBox.current?.focus();
  }, [taken]);
  const codeValue = addCustomerRequestSchema.shape.code.safeParse(form.code.trim());
  const codeError = taken
    ? t('lists.customers.codeTaken')
    : tried && !codeValue.success
      ? t('lists.customers.codeInvalid')
      : undefined;

  async function submit() {
    setTried(true);
    setTaken(false);
    if (!form.name.trim() || !codeValue.success || (form.phone !== '' && !phoneIsValid(form.phone)))
      return;
    const done = await run(() =>
      api.addCustomer({
        code: form.code.trim(),
        name: form.name.trim(),
        extra: mergeExtra(
          {},
          {
            phone: phoneKept(form.phone, '').trim() || undefined,
            address: form.address.trim() || undefined,
            note: form.note.trim() || undefined,
          },
        ),
      }),
    );
    if (done?.kind === 'taken') setTaken(true);
    else if (done) {
      // The list's copy takes the customer in, so the list shows them at once.
      putDoc(client, 'customers', done.doc);
      void navigate(`/customers/${done.doc.customer.id}`);
    }
  }

  return (
    <Dialog
      opened
      onClose={onClose}
      title={t('lists.customers.newTitle')}
      subject={t('lists.customers.newIntro')}
      problem={
        outcome === null
          ? undefined
          : t(
              outcome.kind === 'forbidden'
                ? 'lists.customers.createForbidden'
                : 'lists.customers.createFailed',
            )
      }
      acts={{
        main: { label: t('lists.customers.create'), onClick: () => void submit(), busy },
        others: [{ label: t('parts.cancel'), onClick: onClose }],
      }}
    >
      <Stack>
        <TextInput
          label={t('lists.columns.name')}
          withAsterisk
          aria-required
          value={form.name}
          error={tried && !form.name.trim() ? t('lists.customers.nameNeeded') : undefined}
          onChange={(event) => change({ name: event.currentTarget.value })}
        />
        <TextInput
          ref={codeBox}
          label={t('lists.columns.code')}
          description={t('lists.write.code')}
          withAsterisk
          aria-required
          autoCapitalize="characters"
          autoComplete="off"
          value={form.code}
          error={codeError}
          onChange={(event) => change({ code: event.currentTarget.value })}
        />
        <PhoneInput
          label={t('lists.columns.phone')}
          value={form.phone}
          onChange={(phone) => change({ phone })}
          showError={tried}
        />
        <TextInput
          label={t('lists.columns.address')}
          value={form.address}
          onChange={(event) => change({ address: event.currentTarget.value })}
        />
        <Textarea
          label={t('lists.customers.note')}
          value={form.note}
          onChange={(event) => change({ note: event.currentTarget.value })}
        />
      </Stack>
    </Dialog>
  );
}
