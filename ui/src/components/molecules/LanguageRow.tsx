import type { Language } from '@credo/shared';
import { UnstyledButton } from '@mantine/core';
import { IconChevronRight, IconLanguage } from '@tabler/icons-react';
import { LanguageFlag } from '../atoms/LanguageFlag';
import { ICON_SIZES } from '../../design-system/tokens';
import classes from './LanguageRow.module.css';

/** A row of a menu page for the language: its icon and label, then the current language's flag and name and a chevron at the end; a tap asks the screen to open the sheet of the languages (`onOpen`): the picker’s bottom sheet titled by the label, one radio row a language as its flag beside its name, the current one checked, where a choice applies at once and closes it and the scrim closes it unchanged. Hidden from the `sm` break up, where the header's own button serves. */
export function LanguageRow({
  label,
  current,
  name,
  onOpen,
}: {
  label: string;
  current: Language;
  name: string;
  onOpen: () => void;
}) {
  return (
    <UnstyledButton className={classes.row} hiddenFrom="sm" aria-haspopup="dialog" onClick={onOpen}>
      <IconLanguage size={ICON_SIZES.button} stroke={1.6} aria-hidden />
      <span>{label}</span>
      <span className={classes.go}>
        <LanguageFlag language={current} name={name} />
        <span>{name}</span>
        <IconChevronRight size={ICON_SIZES.field} aria-hidden />
      </span>
    </UnstyledButton>
  );
}
