import {
  type CustomField,
  customFieldsSchema,
  FIELD_KINDS,
  numberingSchema,
  refusedFieldKeys,
  type StaffFields,
  type StaffSetup,
  staffConfig,
} from '@credo/shared';
import { Select, SimpleGrid, Stack, Text, TextInput } from '@mantine/core';
import { ActionButton } from '../components/atoms/ActionButton';
import { DeleteButton } from './DeleteButton';
import { useTranslation } from 'react-i18next';
import { ROLES, SPACING, WEIGHTS } from '../design-system/tokens';

type OptionDraft = { key: number; value: string; vi: string; en: string };

/** One of the company's own fields being edited; `fixed` once it was saved, since its key is. */
export type OwnDraft = {
  key: number;
  fixed: boolean;
  id: string;
  vi: string;
  en: string;
  kind: CustomField['kind'];
  inList: boolean;
  options: OptionDraft[];
};

/** What the person's fields, the company's own fields and the numbering are while being edited:
 * every input as typed. */
export type FieldsDraft = {
  fields: Required<StaffFields>;
  own: OwnDraft[];
  prefix: string;
  digits: string;
};

/** The draft a saved setup starts from. */
export function draftOf(setup: StaffSetup): FieldsDraft {
  const { fields, customFields, numbering } = staffConfig(setup);
  let key = 0;
  return {
    fields,
    own: customFields.map((field) => ({
      key: key++,
      fixed: true,
      id: field.key,
      vi: field.label.vi,
      en: field.label.en,
      kind: field.kind,
      inList: field.inList,
      options: field.options.map((option) => ({
        key: key++,
        value: option.value,
        vi: option.label.vi,
        en: option.label.en,
      })),
    })),
    prefix: numbering.prefix,
    digits: String(numbering.digits),
  };
}

/** The numbering as typed, when it is one the BFF would take. */
export const numberingOf = ({ prefix, digits }: FieldsDraft) =>
  numberingSchema.safeParse({ prefix: prefix.trim().toUpperCase(), digits: Number(digits) });

/** What a draft saves as, or which of its two parts is refused: the fields where the BFF would
 * refuse a new key (a key the stored list holds stays). */
export function savedFrom(draft: FieldsDraft, storedFields: readonly CustomField[]) {
  const customFields = customFieldsSchema.safeParse(
    draft.own.map((field) => ({
      key: field.id.trim(),
      label: { vi: field.vi.trim(), en: field.en.trim() },
      kind: field.kind,
      options:
        field.kind === 'choice'
          ? field.options.map((option) => ({
              value: option.value.trim(),
              label: { vi: option.vi.trim(), en: option.en.trim() },
            }))
          : [],
      inList: field.inList,
    })),
  );
  const numbering = numberingOf(draft);
  if (!customFields.success || refusedFieldKeys(customFields.data, storedFields).length > 0) {
    return { refused: 'fields' } as const;
  }
  if (!numbering.success) return { refused: 'numbering' } as const;
  return { fields: draft.fields, customFields: customFields.data, numbering: numbering.data };
}

type Props = {
  field: OwnDraft;
  onChange: (next: Partial<OwnDraft>) => void;
  nextKey: () => number;
};

const KIND_WORDS = {
  text: 'setup.ownKindText',
  number: 'setup.ownKindNumber',
  date: 'setup.ownKindDate',
  choice: 'setup.ownKindChoice',
} as const;

/** The word that names a kind of own field. */
export const kindWord = (kind: CustomField['kind']) => KIND_WORDS[kind];

/** The inputs of one of the company's own fields: its key (fixed once saved), its names in both languages, its kind, and for a choice its options. */
export function OwnFieldInputs({ field, onChange: changeField, nextKey }: Props) {
  const { t } = useTranslation();
  return (
    <Stack gap="sm">
      <TextInput
        label={t('setup.ownKey')}
        description={field.fixed ? undefined : t('setup.ownKeyHint')}
        required
        disabled={field.fixed}
        value={field.id}
        onChange={(event) => changeField({ id: event.currentTarget.value })}
      />
      <TextInput
        label={t('setup.ownNameVi')}
        required
        value={field.vi}
        onChange={(event) => changeField({ vi: event.currentTarget.value })}
      />
      <TextInput
        label={t('setup.ownNameEn')}
        required
        value={field.en}
        onChange={(event) => changeField({ en: event.currentTarget.value })}
      />
      <Select
        label={t('setup.ownKind')}
        value={field.kind}
        onChange={(value) => changeField({ kind: value as OwnDraft['kind'] })}
        data={FIELD_KINDS.map((kind) => ({ value: kind, label: t(KIND_WORDS[kind]) }))}
      />
      {field.kind === 'choice' && (
        <Stack gap="xs" role="group" aria-label={`${t('setup.ownOptions')}: ${field.id}`}>
          <Text size="sm" fw={WEIGHTS.label}>
            {t('setup.ownOptions')}
          </Text>
          {field.options.map((option) => {
            const changeOption = (next: Partial<OptionDraft>) =>
              changeField({
                options: field.options.map((other) =>
                  other.key === option.key ? { ...other, ...next } : other,
                ),
              });
            return (
              <Stack
                key={option.key}
                gap="xs"
                p={SPACING.sm}
                role="group"
                aria-label={`${t('setup.ownOption')}: ${option.value || option.vi}`}
                style={{
                  border: `1px solid ${ROLES.border}`,
                  borderRadius: 'var(--mantine-radius-md)',
                }}
              >
                <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="xs">
                  <TextInput
                    label={t('setup.ownOptionValue')}
                    value={option.value}
                    onChange={(event) => changeOption({ value: event.currentTarget.value })}
                  />
                  <TextInput
                    label={t('setup.ownOptionVi')}
                    value={option.vi}
                    onChange={(event) => changeOption({ vi: event.currentTarget.value })}
                  />
                  <TextInput
                    label={t('setup.ownOptionEn')}
                    value={option.en}
                    onChange={(event) => changeOption({ en: event.currentTarget.value })}
                  />
                </SimpleGrid>
                <DeleteButton
                  name={option.vi || option.value || t('setup.ownOption')}
                  label={`${t('setup.ownOptionRemove')} ${option.value}`}
                  word={t('setup.ownOptionRemove')}
                  plain
                  onDelete={() =>
                    changeField({
                      options: field.options.filter((other) => other.key !== option.key),
                    })
                  }
                />
              </Stack>
            );
          })}
          <ActionButton
            meaning="other"
            onClick={() =>
              changeField({
                options: [...field.options, { key: nextKey(), value: '', vi: '', en: '' }],
              })
            }
          >
            {t('setup.ownOptionAdd')}
          </ActionButton>
        </Stack>
      )}
    </Stack>
  );
}
