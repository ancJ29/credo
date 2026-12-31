import { type Numbering, numberingSchema } from '@credo/shared';
import { Group, Stack, Text, TextInput } from '@mantine/core';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

/** What a numbering is while typed: each box as typed. */
export type NumberingDraft = { prefix: string; digits: string };

/** The numbering as typed, when it is one the BFF would take: the prefix in capitals, the digits as a number. */
export const numberingTyped = ({ prefix, digits }: NumberingDraft) =>
  numberingSchema.safeParse({ prefix: prefix.trim().toUpperCase(), digits: Number(digits) });

/** How long a fold takes to open round the box a refusal points at. */
const OPENED_MS = 250;

/** See its gallery entry. */
export function NumberingFields({
  value,
  onChange,
  example,
  error,
  refused,
}: {
  value: NumberingDraft;
  onChange: (next: NumberingDraft) => void;
  example: (numbering: Numbering) => string;
  error?: string;
  /** A save was not sent for what these boxes hold: the wrong one is brought into view, and again as a count of refused presses rises. */
  refused?: boolean | number;
}) {
  const { t } = useTranslation();
  const numbering = numberingTyped(value);
  // each box says its own rule; a code too short for both is said under the digits
  const wrong = numbering.success ? undefined : numbering.error.issues[0]?.path[0];
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!refused) return;
    const timer = setTimeout(
      () =>
        ref.current?.querySelector('[aria-invalid="true"]')?.scrollIntoView?.({ block: 'center' }),
      OPENED_MS,
    );
    return () => clearTimeout(timer);
  }, [refused]);
  return (
    <Stack gap="sm" ref={ref}>
      <Group align="flex-start">
        <TextInput
          label={t('setup.numberingPrefix')}
          value={value.prefix}
          error={error ?? (wrong === 'prefix' ? t('setup.prefixBad') : undefined)}
          onChange={(event) => onChange({ ...value, prefix: event.currentTarget.value })}
        />
        <TextInput
          label={t('setup.numberingDigits')}
          inputMode="numeric"
          value={value.digits}
          error={
            numbering.success || wrong === 'prefix'
              ? undefined
              : t(wrong === 'digits' ? 'setup.digitsBad' : 'setup.codeShort')
          }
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
