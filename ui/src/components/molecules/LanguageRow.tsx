import type { Language } from '@credo/shared';
import { IconLanguage } from '@tabler/icons-react';
import { LanguageFlag } from '../atoms/LanguageFlag';
import { MenuRow } from '../atoms/MenuRow';

/** See its gallery entry. */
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
    <MenuRow
      icon={IconLanguage}
      hiddenFrom="sm"
      opens="dialog"
      onClick={onOpen}
      end={
        <>
          <LanguageFlag language={current} name={name} />
          <span>{name}</span>
        </>
      }
    >
      {label}
    </MenuRow>
  );
}
