import {
  addProductRequestSchema,
  type CustomField,
  extraInputSchema,
  nameSchema,
  PRICE_MAX,
  priceSchema,
  type ProductDoc,
  type SaveProductRequest,
  unitSchema,
} from '@credo/shared';
import { NumberInput, Stack, Switch, Text, Textarea, TextInput } from '@mantine/core';
import { ActionButton } from '../components/atoms/ActionButton';
import { ActionRow } from '../components/atoms/ActionRow';
import { DetailField } from '../components/molecules/DetailField';
import {
  IconAdjustmentsHorizontal,
  IconBuildingWarehouse,
  IconNote,
  IconPackage,
} from '@tabler/icons-react';
import { type SubmitEvent, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { textIn } from '../listSheet';
import { ICON_SIZES, TYPE } from '../design-system/tokens';
import { marksOf, useMoney } from '../number';
import { usePhone } from '../usePhone';
import { DetailColumns, FieldPair } from './DetailCards';
import { NothingYet } from './NothingYet';

import { FormMessage } from '../components/molecules/FormMessage';
import { mergeExtra, ownStored, ownTextsOf, refusedFields } from '../ownTexts';
import { OwnFieldsCard } from './ownFields';
import { SectionCard } from '../components/organisms/SectionCard';

/**
 * The product's form. An add is this form with the code box open, as the add pages draw it:
 * `adding` says whether the code is already held by another product, and the code is then asked by
 * the add's own rule (`addProductRequestSchema`'s code, which may be left empty: the server makes one) and given to `onSave` beside the rest, empty when none was typed.
 * A save never changes the code. `reading` is the phone's read: the basic section is left out (the
 * page's card says both), each other section is a folded row with its grey line and shows its values
 * as text, and the save is not drawn; without it every box is drawn, the sections being rows held
 * open by `RecordSections` on a phone and today's cards from 768.
 */
export function ProductForm({
  doc,
  fields: given,
  editable,
  saving,
  adding,
  reading,
  onDirty,
  onSave,
}: {
  doc: ProductDoc;
  /** The company's own fields of its products, as they stood when the form was drawn. */
  fields: readonly CustomField[];
  editable: boolean;
  saving: boolean;
  /** Adding: whether the code is taken, and where "Hủy" goes (the list); a record's own form has none and "Hủy" puts its boxes back. */
  adding?: { taken: boolean; onCancel: () => void };
  reading?: boolean;
  /** Told whether the boxes hold typed changes not saved yet; told no again when the form goes. */
  onDirty?: (dirty: boolean) => void;
  onSave: (values: Omit<SaveProductRequest, 'version'>, code: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const money = useMoney();
  const phoneWidth = usePhone();
  const { record: product } = doc;
  // The values the form was drawn from: "typed" compares with these, not with a newer copy of the record.
  const [first] = useState(() => ({
    code: product.code,
    name: product.name,
    unit: product.unit,
    price: adding ? '' : product.price,
    stocked: product.stocked,
    note: textIn(product.extra['note']),
  }));
  const [code, setCode] = useState(product.code);
  const [name, setName] = useState(product.name);
  const [unit, setUnit] = useState(product.unit);
  const [price, setPrice] = useState<number | string>(adding ? '' : product.price);
  const [stocked, setStocked] = useState(product.stocked);
  const stored = textIn(product.extra['note']);
  const [note, setNote] = useState(stored);
  // The fields the form was drawn with: a field that arrives while it is open waits for the next draw.
  const [fields] = useState(given);
  const [firstOwn] = useState(() => ownTextsOf(i18n.language, fields, product.extra));
  const [own, setOwn] = useState(firstOwn);
  const dirty =
    code !== first.code ||
    name !== first.name ||
    unit !== first.unit ||
    price !== first.price ||
    stocked !== first.stocked ||
    note !== first.note ||
    fields.some((field) => own[field.key] !== firstOwn[field.key]);
  useEffect(() => {
    onDirty?.(dirty);
    return () => onDirty?.(false);
  }, [dirty, onDirty]);
  const [tried, setTried] = useState(false);
  /** "Hủy": every box back to what the form was drawn from, what is saved. */
  const cancel = () => {
    setCode(first.code);
    setName(first.name);
    setUnit(first.unit);
    setPrice(first.price);
    setStocked(first.stocked);
    setNote(first.note);
    setOwn(firstOwn);
    setTried(false);
  };
  const { group, decimal } = marksOf(i18n.language);

  // The rule lives in the shared schemas, the BFF's authority too: the form only asks them.
  const nameValue = nameSchema.safeParse(name);
  const unitValue = unitSchema.safeParse(unit);
  const priceValue = priceSchema.safeParse(price);
  // A note left as it was keeps its key, even one that is not text; an emptied one removes it.
  const extra = mergeExtra(product.extra, {
    ...(note === stored ? {} : { note: note.trim() || undefined }),
    ...ownStored(i18n.language, fields, own, { was: firstOwn, extra: product.extra }),
  });
  const extraValue = extraInputSchema.safeParse(extra);
  // A value refused after a try is said at its field until it fits.
  const refusedOwn = tried ? refusedFields(i18n.language, fields, own, firstOwn) : [];
  // An empty code is the next number, which the BFF makes.
  const codeValue = addProductRequestSchema.shape.code.safeParse(code.trim() || undefined);
  const codeError = !adding
    ? undefined
    : tried && !codeValue.success
      ? t('lists.products.codeInvalid')
      : adding.taken || undefined;

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    setTried(true);
    if (
      !nameValue.success ||
      !unitValue.success ||
      !priceValue.success ||
      !extraValue.success ||
      refusedFields(i18n.language, fields, own, firstOwn).length > 0 ||
      (adding && !codeValue.success)
    ) {
      return;
    }
    onSave(
      {
        name: nameValue.data,
        unit: unitValue.data,
        price: priceValue.data,
        stocked,
        extra: extraValue.data,
      },
      code.trim(),
    );
  };

  const [noteFirst = '', ...noteRest] = note.trim().split('\n');
  const noteLine = noteRest.length > 0 ? `${noteFirst}…` : noteFirst;
  const noteShown = editable || stored;

  const basic = (
    <SectionCard
      fold="basic"
      icon={<IconPackage size={ICON_SIZES.inline} />}
      title={t('lists.products.basic')}
    >
      <FieldPair>
        <TextInput
          label={t('lists.columns.code')}
          description={adding ? t('lists.codeHint') : undefined}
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
          error={tried && !nameValue.success ? t('lists.products.nameNeeded') : undefined}
          onChange={(event) => setName(event.currentTarget.value)}
        />
      </FieldPair>
    </SectionCard>
  );
  const unitPrice = (
    <SectionCard
      fold="unitPrice"
      once
      icon={<IconAdjustmentsHorizontal size={ICON_SIZES.inline} />}
      title={t('lists.products.unitPrice')}
      line={t('lists.products.priceLine', { price: money(product.price), unit: product.unit })}
    >
      {reading ? (
        <FieldPair>
          <DetailField label={t('lists.columns.unit')} value={product.unit} />
          <DetailField label={t('lists.columns.price')} value={money(product.price)} />
        </FieldPair>
      ) : (
        <FieldPair>
          <TextInput
            label={t('lists.columns.unit')}
            readOnly={!editable}
            disabled={!editable}
            value={unit}
            error={tried && !unitValue.success ? t('lists.products.unitNeeded') : undefined}
            onChange={(event) => setUnit(event.currentTarget.value)}
          />
          <NumberInput
            label={t('lists.columns.price')}
            // A reader's box carries no hint: it is not to be typed in.
            description={editable ? t('lists.write.price') : undefined}
            readOnly={!editable}
            disabled={!editable}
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
        </FieldPair>
      )}
    </SectionCard>
  );
  const stock = (
    <SectionCard
      fold="stock"
      once
      icon={<IconBuildingWarehouse size={ICON_SIZES.inline} />}
      title={t('lists.products.stock')}
      line={t(product.stocked ? 'lists.yes' : 'lists.no')}
    >
      {reading ? (
        <DetailField
          label={t('lists.columns.stocked')}
          value={t(product.stocked ? 'lists.yes' : 'lists.no')}
        />
      ) : (
        <Switch
          label={t('lists.columns.stocked')}
          disabled={!editable}
          checked={stocked}
          onChange={(event) => setStocked(event.currentTarget.checked)}
        />
      )}
    </SectionCard>
  );
  const notes = noteShown ? (
    <SectionCard
      fold="note"
      once
      icon={<IconNote size={ICON_SIZES.inline} />}
      title={t('lists.products.note')}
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
          aria-label={t('lists.products.note')}
          rows={4}
          readOnly={!editable}
          disabled={!editable}
          value={note}
          error={
            tried && !extraValue.success && fields.length === 0
              ? t('lists.products.noteTooLong')
              : undefined
          }
          onChange={(event) => setNote(event.currentTarget.value)}
        />
      )}
    </SectionCard>
  ) : undefined;

  // The own fields follow the note, as a page of the company's own draws them: read on a phone, else as boxes
  // (greyed for one who may not change them).
  const ownCard = fields.length > 0 && (
    <OwnFieldsCard
      title={t('person.ownFields')}
      fields={fields}
      values={own}
      editing={!reading}
      lean={!!reading}
      readOnly={!editable}
      refused={refusedOwn}
      newer={() => undefined}
      onChange={setOwn}
    />
  );

  const submitButton = (
    <ActionButton meaning="main" submit busy={saving} wide={phoneWidth}>
      {adding ? t('lists.products.create') : t('lists.products.save')}
    </ActionButton>
  );

  return (
    <form onSubmit={submit} noValidate>
      <Stack gap="lg">
        {tried && !extraValue.success && fields.length > 0 && (
          <FormMessage kind="error">{t('lists.tooLong')}</FormMessage>
        )}
        {phoneWidth ? (
          // One ruled list: the rows hold no gap between them.
          <Stack gap={0}>
            {!reading && basic}
            {unitPrice}
            {stock}
            {notes}
            {ownCard}
          </Stack>
        ) : (
          <DetailColumns
            main={
              <Stack gap="lg">
                {basic}
                {unitPrice}
                {stock}
              </Stack>
            }
            side={
              ownCard ? (
                <Stack gap="lg">
                  {notes}
                  {ownCard}
                </Stack>
              ) : (
                notes
              )
            }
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
