import {
  addProductRequestSchema,
  extraIsValid,
  nameSchema,
  PRICE_MAX,
  type ProductDoc,
  priceSchema,
  unitSchema,
} from '@credo/shared';
import { NumberInput, Stack, Switch, Textarea, TextInput } from '@mantine/core';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { beforeState } from '../useBefore';
import { Fold } from '../components/atoms/Fold';
import { Dialog } from '../components/organisms/Dialog';
import { putDoc } from '../copies';
import { newId } from '../ids';
import { failedWords } from '../failedWords';
import { marksOf } from '../number';
import { useListFields } from '../listFields';
import { mergeExtra, type OwnTexts, ownStored, refusedFields } from '../ownTexts';
import { OwnFieldInput } from './ownFields';
import type { PageProps } from '../page';
import { useSave } from '../useSave';

/**
 * Adding a product, in a dialog over its list or over an order, the shape of `AddCustomerDialog`: the name (what the order's box held when the window was opened, if any), the price (both required) and the unit, filled with `unit` (the last one used, else the words' first unit) and free to change; folded under “More information” the code (left empty, the server makes it), the stock switch (on at first, as an import reads a blank stock cell) and a note. A code the list already holds is said at its box, the fold opened, every box kept as typed. Added, the product goes into the list's copy and is handed to `onAdded`, or, with none, its page opens (a product saved by an earlier press says so there).
 */
export function AddProductDialog({
  page,
  start = '',
  unit,
  onClose,
  onAdded,
}: {
  page: PageProps;
  /** What the order's box held. */
  start?: string;
  /** The unit the box starts with: none, the words' first unit. */
  unit?: string;
  onClose: () => void;
  /** `already`: the product was saved by an earlier press of this window, with other content than this press sent. */
  onAdded?: (doc: ProductDoc, already: boolean) => void;
}) {
  const { api } = page;
  const { t, i18n } = useTranslation();
  const client = useQueryClient();
  const navigate = useNavigate();
  const { busy, outcome, detail, run } = useSave<null>(page);
  const { group, decimal } = marksOf(i18n.language);
  const [form, setForm] = useState({
    name: start.trim(),
    unit: unit ?? t('lists.products.firstUnit'),
    code: '',
    note: '',
    stocked: true,
  });
  /** The add's own id, made as the window opens and sent at every press (see `AddCustomerDialog`). */
  const [id] = useState(newId);
  const [price, setPrice] = useState<number | string>('');
  const [tried, setTried] = useState(false);
  /** The company's own fields of its products, which the window shows as they arrive. */
  const { fields } = useListFields('products', page);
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
  // The rules live in the shared schemas, the BFF's authority too: the form only asks them.
  const nameValue = nameSchema.safeParse(form.name);
  const unitValue = unitSchema.safeParse(form.unit);
  const priceValue = priceSchema.safeParse(price);
  const codeValue = addProductRequestSchema.shape.code.safeParse(form.code.trim() || undefined);
  const codeError = taken
    ? t('lists.products.codeTaken')
    : tried && !codeValue.success
      ? t('lists.products.codeInvalid')
      : undefined;

  // The fold of the code and the note opens at a problem with the code and stays open, whatever is typed after.
  const [moreOpen, setMoreOpen] = useState(false);
  if ((codeError !== undefined || refusedOwn.length > 0) && !moreOpen) setMoreOpen(true);

  async function submit() {
    setTried(true);
    setTaken(false);
    setTooLong(false);
    if (
      !nameValue.success ||
      !unitValue.success ||
      !priceValue.success ||
      !codeValue.success ||
      refusedFields(i18n.language, fields, own).length > 0
    ) {
      return;
    }
    const extra = mergeExtra(
      {},
      { note: form.note.trim() || undefined, ...ownStored(i18n.language, fields, own) },
    );
    // Thirty long texts pass the bag's bound: said here, where the add would only say it failed.
    if (!extraIsValid(extra)) {
      setMoreOpen(true);
      return setTooLong(true);
    }
    const done = await run(() =>
      api.addProduct({
        id,
        ...(form.code.trim() ? { code: form.code.trim() } : {}),
        name: nameValue.data,
        unit: unitValue.data,
        price: priceValue.data,
        stocked: form.stocked,
        extra,
      }),
    );
    if (done?.kind === 'taken') setTaken(true);
    else if (done) {
      // The list's copy takes the product in, so the list shows it at once; one saved by an earlier press is taken as it is.
      const already = done.kind === 'already';
      const doc = already ? done.current : done.doc;
      putDoc(client, 'products', doc, already ? null : done.copy);
      if (onAdded) onAdded(doc, already);
      else {
        void navigate(`/products/${doc.record.id}`, already ? beforeState('saved') : undefined);
      }
    }
  }

  return (
    <Dialog
      opened
      onClose={onClose}
      title={t('lists.products.newTitle')}
      subject={t('lists.products.newIntro')}
      problem={
        tooLong
          ? t('lists.tooLong')
          : outcome === null
            ? undefined
            : outcome.kind === 'forbidden'
              ? t('lists.products.createForbidden')
              : failedWords(t, t('lists.products.createFailed'), detail)
      }
      acts={{
        main: { label: t('lists.products.create'), onClick: () => void submit(), busy },
        others: [{ label: t('parts.cancel'), onClick: onClose }],
      }}
    >
      <Stack>
        <TextInput
          label={t('lists.columns.name')}
          withAsterisk
          aria-required
          value={form.name}
          error={tried && !nameValue.success ? t('lists.products.nameNeeded') : undefined}
          onChange={(event) => change({ name: event.currentTarget.value })}
        />
        <NumberInput
          label={t('lists.columns.price')}
          withAsterisk
          aria-required
          hideControls
          inputMode="numeric"
          // Nothing is cut or clamped by the box: what is typed or pasted stays as it is,
          // and the shared schema refuses a minus, a decimal or a size out of range.
          allowDecimal
          allowNegative
          clampBehavior="none"
          min={1}
          max={PRICE_MAX}
          thousandSeparator={group}
          decimalSeparator={decimal}
          allowedDecimalSeparators={[decimal]}
          value={price}
          error={tried && !priceValue.success ? t('lists.products.priceInvalid') : undefined}
          onChange={setPrice}
        />
        <TextInput
          label={t('lists.columns.unit')}
          withAsterisk
          aria-required
          value={form.unit}
          error={tried && !unitValue.success ? t('lists.products.unitNeeded') : undefined}
          onChange={(event) => change({ unit: event.currentTarget.value })}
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
            <Switch
              label={t('lists.columns.stocked')}
              checked={form.stocked}
              onChange={(event) => change({ stocked: event.currentTarget.checked })}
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
              label={t('lists.products.note')}
              value={form.note}
              onChange={(event) => change({ note: event.currentTarget.value })}
            />
          </Stack>
        </Fold>
      </Stack>
    </Dialog>
  );
}
