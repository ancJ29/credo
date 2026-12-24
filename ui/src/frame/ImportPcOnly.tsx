import { useTranslation } from 'react-i18next';
import type { ListKind } from '../listSheet';
import { PCViewOnly } from './PCViewOnly';

/** An import's place in the PC-only layout (the staff's, and a list kind's): below a PC's width its title, its note and the way back to its list. */
export function ImportPcOnly({ kind }: { kind: ListKind | null }) {
  const { t } = useTranslation();
  return (
    <PCViewOnly
      title={kind ? t(`lists.${kind}.importTitle`) : t('import.title')}
      note={t('import.pcOnly')}
      back={{
        href: kind ? `/${kind}` : '/staff',
        children: kind ? t(`lists.${kind}.toList`) : t('staff.title'),
      }}
    />
  );
}
