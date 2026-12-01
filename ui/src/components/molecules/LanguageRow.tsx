import type { Language } from '@credo/shared';
import { Menu, UnstyledButton } from '@mantine/core';
import { WEIGHTS } from '../../design-system/tokens';
import { LanguageFlag } from '../atoms/LanguageFlag';
import classes from '../atoms/MenuRow.module.css';

// A language the row offers, and the name it says for it.
type Choice = { language: Language; name: string };

/** A row of a menu page for the language: its label, then the current language's flag and name at the end; a tap opens each offered language as its flag beside its name, and a choice is told to `onLanguage`. Hidden from the `sm` break up, where the header's own button serves. */
export function LanguageRow({
  label,
  languages,
  current,
  onLanguage,
}: {
  label: string;
  languages: readonly Choice[];
  current: Language;
  onLanguage: (language: Language) => void;
}) {
  const currentName = languages.find(({ language }) => language === current)?.name ?? current;
  return (
    <Menu position="bottom-end" withinPortal={false} width="target">
      <Menu.Target>
        <UnstyledButton className={`${classes.row} ${classes.below}`} hiddenFrom="sm">
          <span>{label}</span>
          <span className={classes.go} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <LanguageFlag language={current} name={currentName} />
            <span>{currentName}</span>
          </span>
        </UnstyledButton>
      </Menu.Target>
      <Menu.Dropdown>
        {languages.map(({ language, name }) => (
          <Menu.Item
            key={language}
            aria-current={current === language}
            fw={current === language ? WEIGHTS.emphasis : undefined}
            leftSection={
              <span aria-hidden style={{ display: 'flex' }}>
                <LanguageFlag language={language} name={name} />
              </span>
            }
            onClick={() => onLanguage(language)}
          >
            {name}
          </Menu.Item>
        ))}
      </Menu.Dropdown>
    </Menu>
  );
}
