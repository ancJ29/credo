import type { CustomField, Language } from '@credo/shared';
import { Select, TextInput } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { INVALID } from '../ownTexts';
import { DayBox } from './DayBox';

type Props = {
  field: CustomField;
  value: string;
  /** Set once a value was refused: the field says why. */
  refused: boolean;
  readOnly: boolean;
  /** What a newer save holds, said under the box. */
  newer?: string;
  onChange: (value: string) => void;
};

/** One of the company's own fields, drawn by its kind and named in the language shown. */
export function OwnFieldInput({ field, value, refused, readOnly, newer, onChange }: Props) {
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
      error={error}
      description={newer}
      value={value}
      onChange={(event) => onChange(event.currentTarget.value)}
    />
  );
}
