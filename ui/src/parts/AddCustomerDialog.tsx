import {
  addCustomerRequestSchema,
  type CustomerDoc,
  extraIsValid,
  normalisePhone,
  phoneIsValid,
  phoneKept,
  phoneTyped,
} from '@credo/shared';
import { Stack, Textarea, TextInput } from '@mantine/core';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { beforeState } from '../useBefore';
import { newId } from '../ids';
import { Fold } from '../components/atoms/Fold';
import { PhoneInput } from '../components/atoms/PhoneInput';
import { Dialog } from '../components/organisms/Dialog';
import { putDoc } from '../copies';
import { failedWords } from '../failedWords';
import { useListFields } from '../listFields';
import { mergeExtra, type OwnTexts, ownStored, refusedFields } from '../ownTexts';
import { OwnFieldInput } from './ownFields';
import type { PageProps } from '../page';
import { useSave } from '../useSave';

const EMPTY = { name: '', code: '', phone: '', address: '', note: '' };

/** What a text typed in the order's box starts: a phone number starts the phone box, anything else the name. */
function startOf(typed: string) {
  const text = typed.trim();
  const phone = /^[+()\-.\d\s]+$/.test(text) && phoneIsValid(normalisePhone(text));
  return phone ? { ...EMPTY, phone: phoneTyped(text) } : { ...EMPTY, name: text };
}

/** Adding a customer, in a dialog over the list, as `AddPersonDialog` adds a person. Whoever may add gives a name, the only box required, and may give a phone and an address; folded under “More information” are the code (left empty, the server makes it; 2 to 20 letters, digits or dashes where typed) and a note. A code the list already holds is said at its box, the fold opened, every box kept as typed. A failed or forbidden add is the dialog's own line. Added, the customer goes into the list's copy and is handed to `onAdded`, or, with none, their page opens. `start` is what the order's box held when the window was opened: a phone number starts the phone box, anything else the name. */
export function AddCustomerDialog({
  page,
  onClose,
  start = '',
  onAdded,
}: {
  page: PageProps;
  onClose: () => void;
  start?: string;
  /** `already`: the customer was saved by an earlier press of this window, with other content than this press sent. */
  onAdded?: (doc: CustomerDoc, already: boolean) => void;
}) {
  const { api } = page;
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const client = useQueryClient();
  const { busy, outcome, detail, run } = useSave<null>(page);
  const [form, setForm] = useState(() => startOf(start));
  /** The add's own id, made as the window opens: the same one is sent at every press, so an add whose answer was lost, pressed again, is one customer. */
  const [id] = useState(newId);
  const [tried, setTried] = useState(false);
  /** The company's own fields of its customers, which the window shows as they arrive. */
  const { fields } = useListFields('customers', page);
  const [own, setOwn] = useState<OwnTexts>({});
  /** The bag the add would send is past the most `extra` may hold. */
  const [tooLong, setTooLong] = useState(false);
  // A value refused after a try is said at its field until it fits.
  const refusedOwn = tried ? refusedFields(i18n.language, fields, own) : [];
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
  // An empty code is the next number, which the BFF makes.
  const codeValue = addCustomerRequestSchema.shape.code.safeParse(form.code.trim() || undefined);
  const codeError = taken
    ? t('lists.customers.codeTaken')
    : tried && !codeValue.success
      ? t('lists.customers.codeInvalid')
      : undefined;

  // The fold of the code and the note opens at a problem with the code and stays open, whatever is typed after.
  const [moreOpen, setMoreOpen] = useState(false);
  const codeProblem = codeError !== undefined;
  if ((codeProblem || refusedOwn.length > 0) && !moreOpen) setMoreOpen(true);

  async function submit() {
    setTried(true);
    setTaken(false);
    setTooLong(false);
    if (
      !form.name.trim() ||
      !codeValue.success ||
      (form.phone !== '' && !phoneIsValid(form.phone)) ||
      refusedFields(i18n.language, fields, own).length > 0
    ) {
      return;
    }
    const extra = mergeExtra(
      {},
      {
        phone: phoneKept(form.phone, '').trim() || undefined,
        address: form.address.trim() || undefined,
        note: form.note.trim() || undefined,
        ...ownStored(i18n.language, fields, own),
      },
    );
    // Thirty long texts pass the bag's bound: said here, where the add would only say it failed.
    if (!extraIsValid(extra)) {
      setMoreOpen(true);
      return setTooLong(true);
    }
    const done = await run(() =>
      api.addCustomer({
        id,
        ...(form.code.trim() ? { code: form.code.trim() } : {}),
        name: form.name.trim(),
        extra,
      }),
    );
    if (done?.kind === 'taken') setTaken(true);
    else if (done) {
      // The list's copy takes the customer in, so the list shows them at once; one saved by an earlier press is taken as it is.
      const already = done.kind === 'already';
      const doc = already ? done.current : done.doc;
      putDoc(client, 'customers', doc, already ? null : done.copy);
      if (onAdded) onAdded(doc, already);
      else {
        void navigate(`/customers/${doc.record.id}`, already ? beforeState('saved') : undefined);
      }
    }
  }

  return (
    <Dialog
      opened
      onClose={onClose}
      title={t('lists.customers.newTitle')}
      subject={t('lists.customers.newIntro')}
      problem={
        tooLong
          ? t('lists.tooLong')
          : outcome === null
            ? undefined
            : outcome.kind === 'forbidden'
              ? t('lists.customers.createForbidden')
              : failedWords(t, t('lists.customers.createFailed'), detail)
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
        <Fold key={String(moreOpen)} title={t('lists.more')} startOpen={moreOpen}>
          <Stack>
            <TextInput
              ref={codeBox}
              label={t('lists.columns.code')}
              description={t('lists.codeHint')}
              autoCapitalize="characters"
              autoComplete="off"
              value={form.code}
              error={codeError}
              onChange={(event) => change({ code: event.currentTarget.value })}
            />
            {fields.map((field) => (
              <OwnFieldInput
                key={field.key}
                field={field}
                value={own[field.key] ?? ''}
                refused={refusedOwn.includes(field.key)}
                readOnly={false}
                onChange={(value) => setOwn({ ...own, [field.key]: value })}
              />
            ))}
            <Textarea
              label={t('lists.customers.note')}
              value={form.note}
              onChange={(event) => change({ note: event.currentTarget.value })}
            />
          </Stack>
        </Fold>
      </Stack>
    </Dialog>
  );
}
