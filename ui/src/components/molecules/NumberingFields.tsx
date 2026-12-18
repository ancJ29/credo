import { type Numbering, numberingSchema } from '@credo/shared';
import { Group, Stack, Text, TextInput } from '@mantine/core';
import { useTranslation } from 'react-i18next';

/** What a numbering is while typed: each box as typed. */
export type NumberingDraft = { prefix: string; digits: string };

/** The numbering as typed, when it is one the BFF would take: the prefix in capitals, the digits as a number. */
export const numberingTyped = ({ prefix, digits }: NumberingDraft) =>
  numberingSchema.safeParse({ prefix: prefix.trim().toUpperCase(), digits: Number(digits) });

/** The two boxes of a code’s numbering, the prefix and the digits, and under them the example line of the first code the numbering would make, drawn only while what is typed is a numbering the back end would take. The prefix is read in capitals. `example` is given the numbering and says the whole line, so each kind of code words its own; `error` is a refusal said under the prefix box. */
export function NumberingFields({
  value,
  onChange,
  example,
  error,
}: {
  value: NumberingDraft;
  onChange: (next: NumberingDraft) => void;
  example: (numbering: Numbering) => string;
  error?: string;
}) {
  const { t } = useTranslation();
  const numbering = numberingTyped(value);
  return (
    <Stack gap="sm">
      <Group align="flex-start">
        <TextInput
          label={t('setup.numberingPrefix')}
          value={value.prefix}
          error={error}
          onChange={(event) => onChange({ ...value, prefix: event.currentTarget.value })}
        />
        <TextInput
          label={t('setup.numberingDigits')}
          inputMode="numeric"
          value={value.digits}
          onChange={(event) => onChange({ ...value, digits: event.currentTarget.value })}
        />
      </Group>
      {numbering.success && (
        <Text size="sm" c="dimmed">
          {example(numbering.data)}
        </Text>
      )}
    </Stack>
  );
}
