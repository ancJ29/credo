import type { CustomField, Language } from '@credo/shared';
import { Select, TextInput } from '@mantine/core';
import { IconBuilding } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { DetailField } from '../components/molecules/DetailField';
import type { SheetSection } from '../components/organisms/Sheet';
import { SectionCard } from '../components/organisms/SectionCard';
import { ICON_SIZES } from '../design-system/tokens';
import { INVALID } from '../ownTexts';
import { ownValueShown } from '../ownValue';
import { DayBox } from './DayBox';
import { FieldPair } from './DetailCards';
import { NothingYet } from './NothingYet';

/** The company's own columns share what the fixed ones leave of the narrowest PC's table (1200 px, the side menu open: about 920), and never go under this. */
const OWN_ROOM = 200;
export const OWN_LEAST = 80;
/** The width a table starts one of `count` own columns at. */
export const ownColumnWidth = (count: number) => Math.max(OWN_LEAST, Math.floor(OWN_ROOM / count));

type Props = {
  field: CustomField;
  /** What the form holds for the field: nothing for one that arrived after the form was drawn, read as empty. */
  value: string | undefined;
  /** Set once a value was refused: the field says why. */
  refused: boolean;
  readOnly: boolean;
  /** What a newer save holds, said under the box. */
  newer?: string;
  /** Greyed too, as a page's boxes are for one who may not change them. */
  greyed?: boolean;
  onChange: (value: string) => void;
};

/** One of the company's own fields, drawn by its kind and named in the language shown. */
export function OwnFieldInput({
  field,
  value: given,
  refused,
  readOnly,
  newer,
  greyed,
  onChange,
}: Props) {
  const value = given ?? '';
  const { t, i18n } = useTranslation();
  const label = field.label[i18n.language as Language];
  const error = refused ? t(INVALID[field.kind]) : undefined;
  if (field.kind === 'choice') {
    return (
      <Select
        label={label}
        searchable
        value={value}
        disabled={readOnly}
        error={error}
        description={newer}
        onChange={(value) => onChange(value as string)}
        data={[
          { value: '', label: t('fields.noneChosen') },
          ...field.options.map((option) => ({
            value: option.value,
            label: option.label[i18n.language as Language],
          })),
          // A value kept on the person whose option was removed: listed as itself, so the select
          // shows what is stored and saving it unchanged is no change.
          ...(value !== '' && !field.options.some((option) => option.value === value)
            ? [{ value, label: value }]
            : []),
        ]}
      />
    );
  }
  if (field.kind === 'date') {
    return (
      <DayBox
        label={label}
        readOnly={readOnly}
        disabled={greyed}
        error={error}
        description={newer}
        value={value || null}
        onChange={(day) => onChange(day ?? '')}
      />
    );
  }
  return (
    <TextInput
      label={label}
      inputMode={field.kind === 'number' ? 'decimal' : undefined}
      readOnly={readOnly}
      disabled={greyed}
      error={error}
      description={newer}
      value={value}
      onChange={(event) => onChange(event.currentTarget.value)}
    />
  );
}

/** The section of a record that holds its company's own fields, as a record's page draws it, read or as
 * boxes: the staff's and a list's alike. Read, a field with no value shows as a dash, and on a phone
 * (`lean`) it leaves the page, and the section says there is nothing yet where none has a value. In
 * boxes, `refused` names the keys whose value was refused after a try and `newer` says what a newer
 * save holds for a key. The caller draws it only where the company has a field. */
export function OwnFieldsCard({
  title,
  fields,
  values,
  editing,
  lean,
  refused,
  newer,
  readOnly = false,
  onChange,
}: {
  title: string;
  fields: readonly CustomField[];
  /** What the record holds, by key, as typed. */
  values: Record<string, string>;
  editing: boolean;
  /** Read on a phone, where a field with no value leaves the page. */
  lean: boolean;
  refused: readonly string[];
  newer: (key: string) => string | undefined;
  /** In boxes that may not be changed (a page read by one who may not edit it, its boxes greyed). */
  readOnly?: boolean;
  onChange: (values: Record<string, string>) => void;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const shown = fields.map((field) => ({
    field,
    value: ownValueShown(field, values[field.key], language),
  }));
  const count = shown.filter(({ value }) => value !== '').length;
  return (
    <SectionCard
      fold="own"
      once={count === 0}
      icon={<IconBuilding size={ICON_SIZES.inline} />}
      title={title}
      line={count > 0 ? t(count === 1 ? 'person.heldCountOne' : 'person.heldCount', { count }) : ''}
    >
      {editing ? (
        fields.map((field) => (
          <OwnFieldInput
            key={field.key}
            field={field}
            value={values[field.key]}
            refused={refused.includes(field.key)}
            readOnly={readOnly}
            greyed={readOnly}
            newer={newer(field.key)}
            onChange={(value) => onChange({ ...values, [field.key]: value })}
          />
        ))
      ) : (
        <FieldPair>
          {shown
            .filter(({ value }) => !lean || value !== '')
            .map(({ field, value }) => (
              <DetailField
                key={field.key}
                label={field.label[language]}
                value={value}
                badge={field.kind === 'choice'}
              />
            ))}
          {lean && count === 0 && <NothingYet />}
        </FieldPair>
      )}
    </SectionCard>
  );
}

/** The quick view's section of a record's own fields, one line each; none where the company has no field. */
export function ownSection(
  title: string,
  fields: readonly CustomField[],
  values: Record<string, unknown>,
  language: Language,
): SheetSection[] {
  return fields.length === 0
    ? []
    : [
        {
          title,
          fields: fields.map((field) => ({
            label: field.label[language],
            value: ownValueShown(field, values[field.key], language),
            badge: field.kind === 'choice',
          })),
        },
      ];
}
