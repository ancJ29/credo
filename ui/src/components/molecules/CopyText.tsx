import { Box, CopyButton, Group, Textarea } from '@mantine/core';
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

// A row of the card: the label over the value (read-only, large, in the code face, a long one wrapping whole under itself, never cut) and the act at the row's end, never inside the value's frame, where a fixed width cut its word. On a phone a long value's row stands the act under the value, as wide as the row (the row carries `data-long`, the stylesheet moves it).
function CopyRow({ value, label, about, field }: CopyRowProps) {
  const phone = useMatches(null, PHONE_QUERY);
  const long = value.length > LONG_VALUE;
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
        autosize
        minRows={1}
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

/** A button that copies a value and says the copied word for a moment after; given a field, it is one framed card (corners of the theme’s `lg`), a row: the label over the value, large (20, semibold) in the code face, and the button at the row’s end (a press of 44 px below 1200, Mantine’s `sm` from 1200) with its own whole width, so its word is never cut; a long value (past 20 characters) wraps whole under itself, never cut, and on a phone (below 768) takes the row’s whole width with the button standing under it, as wide as the row; `CopyCard` draws several rows in one card, the credentials after adding a person. */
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

// Values to copy as one framed card (corners of the theme’s `lg`), a row each: its label, the value large (20, semibold, in the code face) and its copy act in words at the row’s end, a press of 44 px below 1200 and Mantine’s `sm` from 1200. The credentials after adding a person are two rows of one card.
export function CopyCard({ rows }: { rows: CopyRowProps[] }) {
  return (
    <Box className={classes.card}>
      {rows.map((row) => (
        <CopyRow key={row.field} {...row} />
      ))}
    </Box>
  );
}
