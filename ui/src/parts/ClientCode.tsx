import { Box, Group, Input, Stack, Text, TextInput } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { TOKENS, TYPE } from '../design-system/tokens';

/** The code's box, once it is open. */
export type CodeBox = {
  value: string;
  /** The name has no Latin letter to make a code of, and nothing is typed yet. */
  noLetter: boolean;
  /** What is wrong with the code, none while nothing is. */
  error: string | undefined;
  /** A free code offered in place of a held one, or none. */
  use: string | null;
  onChange: (typed: string) => void;
  onUse: (code: string) => void;
  onBlur: () => void;
};

/** The side padding of a quiet press, Mantine's own at `sm`, taken back. */
const QUIET_INSET = 'calc(-1.125rem * var(--mantine-scale))';

type Props = {
  /** The company's sign-in address as the code makes it, or none while no code stands. */
  address: string | null;
  box: CodeBox | null;
  /** The name's own code, passed over since it is held: the address holds the next free one. */
  passedOver: string | null;
  onEdit: () => void;
};

/** A new company's sign-in address, made from its name and read before it is made: the code in it is
 * typed only where the operator asks to, or where the name makes none that is free. */
export function ClientCode({ address, box, passedOver, onEdit }: Props) {
  const { t } = useTranslation();
  // The box the press opened takes the focus; one the page opened by itself leaves it where it is.
  const [pressed, setPressed] = useState(false);
  const read = <Text style={{ ...TOKENS.codeFace, overflowWrap: 'anywhere' }}>{address}</Text>;
  const once = <Text {...TYPE.caption}>{t('operator.codeOnce')}</Text>;
  if (box) {
    return (
      <Stack gap="xs" align="flex-start">
        <TextInput
          w="100%"
          label={t('operator.code')}
          description={box.noLetter ? t('operator.codeNoLetter') : undefined}
          autoFocus={pressed}
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          required
          error={box.error}
          value={box.value}
          onChange={(event) => box.onChange(event.currentTarget.value)}
          onBlur={box.onBlur}
        />
        {box.use !== null && (
          <ActionButton meaning="other" onClick={() => box.onUse(box.use!)}>
            {t('operator.codeUse', { code: box.use })}
          </ActionButton>
        )}
        {address !== null && read}
        {once}
      </Stack>
    );
  }
  if (address === null) return null;
  return (
    <Stack gap={0}>
      <Group justify="space-between" wrap="nowrap">
        <Input.Label>{t('operator.link')}</Input.Label>
        {/* Its word, not its padding, ends where the boxes end. */}
        <Box style={{ marginInlineEnd: QUIET_INSET }}>
          <ActionButton
            meaning="quiet"
            label={t('operator.codeEdit')}
            onClick={() => {
              setPressed(true);
              onEdit();
            }}
          >
            {t('person.edit')}
          </ActionButton>
        </Box>
      </Group>
      {read}
      {once}
      {passedOver !== null && (
        <Text {...TYPE.caption}>{t('operator.codeHeld', { code: passedOver })}</Text>
      )}
    </Stack>
  );
}
