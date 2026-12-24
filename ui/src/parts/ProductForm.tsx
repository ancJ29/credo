import {
  type CustomField,
  extraInputSchema,
  type Language,
  nameSchema,
  PRICE_MAX,
  priceSchema,
  type ProductDoc,
  type SaveProductRequest,
  unitSchema,
} from '@credo/shared';
import { NumberInput, Stack, Text, Textarea, TextInput } from '@mantine/core';
import { SettingSwitch } from '../components/atoms/SettingSwitch';
import { DetailField } from '../components/molecules/DetailField';
import {
  IconAdjustmentsHorizontal,
  IconBuildingWarehouse,
  IconNote,
  IconPackage,
} from '@tabler/icons-react';
import { type ReactNode, type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { textIn } from '../listSheet';
import { ICON_SIZES, TYPE } from '../design-system/tokens';
import { marksOf, useMoney } from '../number';
import { usePhone } from '../usePhone';
import { useCodeBox } from './useCodeBox';
import { DetailColumns, FieldPair } from './DetailCards';

import { FormMessage } from '../components/molecules/FormMessage';
import { mergeExtra, ownStored, ownTextsOf, refusedFields } from '../ownTexts';
import { OwnFieldsCard } from './ownFields';
import { SaveBar } from '../components/organisms/SaveBar';
import { NothingYet } from './NothingYet';
import { SectionCard } from '../components/organisms/SectionCard';

/**
 * The product's page body, drawn as the customer's is (`CustomerForm`): read first, boxes only while `editing`.
 * The sections are the basic facts (the name, then the code, a box beside the name), the unit and the price, the
 * stock and the note; the page's cards put the basic facts, the unit and price and the stock in the main column and the
 * note, the company's own fields and `danger` (the danger zone, not drawn while editing) at the side, below 992 in one
 * column in that order, and a phone's are one ruled list, its basic section left out while reading. Read, the note is the
 * text under its title, a missing one the words "Chưa có thông tin" at every width. The save bar stands at
 * the foot while a box differs from what the form was drawn from, counting the changes, and its undo is `onUndo`. A
 * refusal stays under its box after a try; a price is never cut or clamped by its box, the shared schemas refuse it.
 */
export function ProductForm({
  doc,
  fields: given,
  editing,
  saving,
  danger,
  stock: figures,
  onUndo,
  onSave,
  taken = false,
  holderOf = () => null,
  prices = true,
  pricesRequired = true,
  stockKept = true,
}: {
  doc: ProductDoc;
  /** The company's own fields of its products, as they stood when the form was drawn. */
  fields: readonly CustomField[];
  /** Whether the details are boxes: only for one who may change them. */
  editing: boolean;
  saving: boolean;
  /** The danger zone, last of the side (and of a phone's list); none while editing or for one who may not delete. */
  danger?: ReactNode;
  /** The product's figures (`ProductStock`), drawn in the stock card while it is read and its stock is kept, and then standing in place of the card's “Có”, which the figures already say; none where the page has none (the gallery draws its own states), and then the card says its word. */
  stock?: ReactNode;
  /** The save bar's undo: the page reads again, what was typed is dropped. */
  onUndo: () => void;
  onSave: (values: Omit<SaveProductRequest, 'version'> & { code: string }) => void;
  /** The save just made was refused as a code another product holds. */
  taken?: boolean;
  /** The name of whoever holds a code, from the list's copy, or null where it lacks them. */
  holderOf?: (code: string) => string | null;
  /** Whether the person sees prices: without it the price box and line are not drawn and the price read goes back unchanged. */
  prices?: boolean;
  /** Whether the company requires a price: the box is required (and marked) then, and a price left empty is none, never 0. */
  pricesRequired?: boolean;
  /** Whether the company manages inventory: off, no stock card is drawn (the tick stays as stored). */
  stockKept?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const money = useMoney();
  const phoneWidth = usePhone();
  const { record: product } = doc;
  // The values the form was drawn from: the bar counts the boxes that differ from these, not from a newer copy of the record.
  const [first] = useState(() => ({
    name: product.name,
    unit: product.unit,
    price: product.price ?? '',
    stocked: product.stocked,
    note: textIn(product.extra['note']),
  }));
  const [name, setName] = useState(first.name);
  const [unit, setUnit] = useState(first.unit);
  const [price, setPrice] = useState<number | string>(first.price);
  const [stocked, setStocked] = useState(first.stocked);
  const [note, setNote] = useState(first.note);
  // The fields the form was drawn with: a field that arrives while it is open waits for the next draw.
  const [fields] = useState(given);
  const [firstOwn] = useState(() => ownTextsOf(i18n.language, fields, product.extra));
  const [own, setOwn] = useState(firstOwn);
  const [tried, setTried] = useState(false);
  const codeBox = useCodeBox({ first: product.code, kind: 'products', tried, taken, holderOf });
  const { group, decimal } = marksOf(i18n.language);

  // The rule lives in the shared schemas, the BFF's authority too: the form only asks them.
  const nameValue = nameSchema.safeParse(name);
  const unitValue = unitSchema.safeParse(unit);
  // A price left empty is none where the company does not require one: never a 0.
  const priceValue =
    price === '' && !pricesRequired
      ? ({ success: true, data: undefined } as const)
      : priceSchema.safeParse(price);
  // A note left as it was keeps its key, even one that is not text; an emptied one removes it.
  const extra = mergeExtra(product.extra, {
    ...(note === first.note ? {} : { note: note.trim() || undefined }),
    ...ownStored(i18n.language, fields, own, { was: firstOwn, extra: product.extra }),
  });
  const extraValue = extraInputSchema.safeParse(extra);
  // A value refused after a try is said at its field until it fits.
  const refusedOwn = tried ? refusedFields(i18n.language, fields, own, firstOwn) : [];
  const language = i18n.language as Language;
  const changed = (
    [
      [name !== first.name, t('lists.columns.name')],
      [codeBox.differs, t('lists.columns.code')],
      [unit !== first.unit, t('lists.columns.unit')],
      [prices && price !== first.price, t('lists.columns.price')],
      [stocked !== first.stocked, t('lists.columns.stocked')],
      [note !== first.note, t('lists.products.note')],
    ] as const
  )
    .flatMap(([differs, label]) => (differs ? [label] : []))
    .concat(
      fields
        .filter((field) => own[field.key] !== firstOwn[field.key])
        .map((field) => field.label[language]),
    );

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    setTried(true);
    if (
      !nameValue.success ||
      !codeBox.valid ||
      !unitValue.success ||
      (prices && !priceValue.success) ||
      !extraValue.success ||
      refusedFields(i18n.language, fields, own, firstOwn).length > 0
    ) {
      return;
    }
    codeBox.send();
    onSave({
      code: codeBox.normal,
      name: nameValue.data,
      unit: unitValue.data,
      price: prices && priceValue.success ? priceValue.data : product.price,
      stocked,
      extra: extraValue.data,
    });
  };

  const [noteFirst = '', ...noteRest] = note.trim().split('\n');
  const noteLine = noteRest.length > 0 && noteFirst !== '' ? `${noteFirst}…` : noteFirst;
  // Read at any width, a section with nothing says "Chưa có thông tin" (the head already says the name and the code).
  const lean = !editing;

  const basic = (
    <SectionCard
      fold="basic"
      failed={(tried && !nameValue.success) || codeBox.error !== undefined}
      icon={<IconPackage size={ICON_SIZES.inline} />}
      title={t('lists.products.basic')}
    >
      <FieldPair>
        {editing ? (
          <TextInput
            label={t('lists.columns.name')}
            required
            value={name}
            error={tried && !nameValue.success ? t('lists.products.nameNeeded') : undefined}
            onChange={(event) => setName(event.currentTarget.value)}
          />
        ) : (
          <DetailField label={t('lists.columns.name')} value={product.name} />
        )}
        {editing ? (
          <TextInput
            ref={(node) => codeBox.setBox(node)}
            label={t('lists.columns.code')}
            required
            autoCapitalize="characters"
            autoComplete="off"
            value={codeBox.code}
            error={codeBox.error}
            onChange={(event) => codeBox.setCode(event.currentTarget.value)}
          />
        ) : (
          <DetailField label={t('lists.columns.code')} value={product.code} />
        )}
      </FieldPair>
    </SectionCard>
  );
  const unitPrice = (
    <SectionCard
      fold="unitPrice"
      failed={tried && (!unitValue.success || (prices && !priceValue.success))}
      once
      icon={<IconAdjustmentsHorizontal size={ICON_SIZES.inline} />}
      title={t(prices ? 'lists.products.unitPrice' : 'lists.columns.unit')}
      line={
        prices && product.price !== undefined
          ? t('lists.products.priceLine', { price: money(product.price), unit: product.unit })
          : product.unit
      }
    >
      {editing ? (
        <FieldPair>
          <TextInput
            label={t('lists.columns.unit')}
            required
            value={unit}
            error={tried && !unitValue.success ? t('lists.products.unitNeeded') : undefined}
            onChange={(event) => setUnit(event.currentTarget.value)}
          />
          {prices && (
            <NumberInput
              label={t('lists.columns.price')}
              required={pricesRequired}
              // Nothing is cut or clamped by the box: what is typed or pasted stays as it is,
              // and the shared schema refuses a minus, a decimal or a size out of range.
              hideControls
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
          )}
        </FieldPair>
      ) : (
        <FieldPair>
          <DetailField label={t('lists.columns.unit')} value={product.unit} />
          {prices && (product.price !== undefined || pricesRequired) && (
            <DetailField
              label={t('lists.products.price')}
              value={
                product.price === undefined ? t('lists.products.noPrice') : money(product.price)
              }
            />
          )}
        </FieldPair>
      )}
    </SectionCard>
  );
  const stock = stockKept && (
    <SectionCard
      fold="stock"
      once
      icon={<IconBuildingWarehouse size={ICON_SIZES.inline} />}
      title={t('lists.products.stock')}
      line={t(product.stocked ? 'lists.yes' : 'lists.no')}
    >
      {editing ? (
        // The card's title names the fact: the switch is named for a screen reader and shows no second label.
        <SettingSwitch
          label={t('lists.columns.stocked')}
          named
          checked={stocked}
          onChange={setStocked}
        />
      ) : (
        // Read, the value alone stands under the title, as the address does.
        <Stack gap="sm">
          {product.stocked && figures ? null : (
            <Text {...(phoneWidth ? TYPE.fieldValuePhone : { size: 'sm' })}>
              {t(product.stocked ? 'lists.yes' : 'lists.no')}
            </Text>
          )}
          {product.stocked ? figures : null}
        </Stack>
      )}
    </SectionCard>
  );
  const notes = (
    <SectionCard
      fold="note"
      once
      icon={<IconNote size={ICON_SIZES.inline} />}
      title={t('lists.products.note')}
      line={noteLine}
    >
      {editing ? (
        <Textarea
          aria-label={t('lists.products.note')}
          rows={4}
          value={note}
          onChange={(event) => setNote(event.currentTarget.value)}
        />
      ) : note === '' ? (
        <NothingYet />
      ) : (
        <Text {...(phoneWidth ? TYPE.fieldValuePhone : { size: 'sm' })}>{note}</Text>
      )}
    </SectionCard>
  );

  const ownCard = fields.length > 0 && (
    <OwnFieldsCard
      title={t('person.ownFields')}
      fields={fields}
      values={own}
      editing={editing}
      lean={lean}
      refused={refusedOwn}
      newer={() => undefined}
      onChange={setOwn}
    />
  );

  return (
    <form onSubmit={submit} noValidate>
      <Stack gap="lg">
        {tried && !extraValue.success && (
          <FormMessage kind="error">{t('lists.tooLong')}</FormMessage>
        )}
        {phoneWidth ? (
          // One ruled list: the rows hold no gap between them.
          <Stack gap={0}>
            {editing && basic}
            {unitPrice}
            {stock}
            {notes}
            {ownCard}
            {danger}
          </Stack>
        ) : (
          <DetailColumns
            main={
              <Stack gap="lg">
                {editing && basic}
                {unitPrice}
                {stock}
              </Stack>
            }
            side={
              <Stack gap="lg">
                {notes}
                {ownCard}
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
