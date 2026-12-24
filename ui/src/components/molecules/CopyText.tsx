import { Box, CopyButton, Group, Textarea } from '@mantine/core';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { PHONE_QUERY, TOKENS, TYPE } from '../../design-system/tokens';
import { InRowOnPhone } from '../../inRowOnPhone';
import { useMatches } from '../../useMatches';
import { ActionButton } from '../atoms/ActionButton';
import classes from './CopyText.module.css';

// One value to copy: the value, the word of its act, what the act copies (it names the act) and the label over the value.
export type CopyRowProps = { value: string; label: string; about: string; field: string };

// The act: a button that copies the value and says the copied word for a moment after.
function CopyAct({ value, label, about }: { value: string; label: string; about: string }) {
  const { t } = useTranslation();
  return (
    <CopyButton value={value}>
      {({ copied, copy }) => {
        const shown = copied ? t('operator.copied') : label;
        return (
          <ActionButton meaning="other" label={`${shown}: ${about}`} onClick={copy}>
            {shown}
          </ActionButton>
        );
      }}
    </CopyButton>
  );
}

// A value longer than this many characters is long: a sign-in name or a password is not, a link or an address is. On a phone a long value takes the row's whole width and its act stands under it.
const LONG_VALUE = 20;

// A value that is a web address is drawn smaller and broken only after a "/" or before a "?" (a part longer than the line alone breaks inside).
const ADDRESS = /^https?:\/\//;
const BREAKS = /(?<=\/)(?!\/)|(?=\?)/;

// The address as it is read, over which the field lies with its own words unseen: the field still holds the value (what a person selects, and what a test reads) and the card's copy act is untouched.
const drawnOver = (value: string) => (field: ReactNode) => (
  <Box className={classes.link}>
    <Box
      className={classes.drawn}
      aria-hidden
      data-testid="copy-address"
      style={{
        ...TOKENS.codeFace,
        fontSize: `var(--mantine-font-size-${TYPE.caption.size})`,
        fontWeight: TYPE.credential.fw,
      }}
    >
      {value.split(BREAKS).map((part, at) => (
        <span key={at} className={classes.part}>
          {part}
        </span>
      ))}
    </Box>
    {field}
  </Box>
);

// A row of the card: the label over the value (read-only, large, in the code face, a long one wrapping whole under itself, never cut) and the act at the row's end, never inside the value's frame, where a fixed width cut its word. On a phone a long value's row stands the act under the value, as wide as the row (the row carries `data-long`, the stylesheet moves it).
function CopyRow({ value, label, about, field }: CopyRowProps) {
  const phone = useMatches(null, PHONE_QUERY);
  const long = value.length > LONG_VALUE;
  const address = ADDRESS.test(value);
  return (
    <Group
      className={classes.row}
      gap="xs"
      align="center"
      wrap="nowrap"
      data-long={long ? '' : undefined}
    >
      <Textarea
        label={field}
        value={value}
        readOnly
        {...(address
          ? { rows: 1, inputContainer: drawnOver(value) }
          : { autosize: true, minRows: 1 })}
        variant="unstyled"
        classNames={{ input: classes.value }}
        styles={{
          input: {
            ...TOKENS.codeFace,
            fontSize: `var(--mantine-font-size-${TYPE.credential.size})`,
            fontWeight: TYPE.credential.fw,
          },
        }}
        flex={1}
        miw={0}
      />
      <Box style={{ flexShrink: 0 }}>
        <InRowOnPhone.Provider value={long && phone}>
          <CopyAct value={value} label={label} about={about} />
        </InRowOnPhone.Provider>
      </Box>
    </Group>
  );
}

/** See its gallery entry. */
export function CopyText({
  value,
  label,
  about,
  field,
}: {
  value: string;
  label: string;
  about: string;
  field?: string;
}) {
  if (field === undefined) return <CopyAct value={value} label={label} about={about} />;
  return <CopyCard rows={[{ value, label, about, field }]} />;
}

// Values to copy as one framed card (corners of `RADII.lg`), a row each: its label, the value large (`TYPE.credential`, in the code face) and its copy act in words at the row’s end, a press of `PRESS` below the wide break and Mantine’s `sm` from it. The credentials after adding a person are two rows of one card.
export function CopyCard({ rows }: { rows: CopyRowProps[] }) {
  return (
    <Box className={classes.card}>
      {rows.map((row) => (
        <CopyRow key={row.field} {...row} />
      ))}
    </Box>
  );
}
