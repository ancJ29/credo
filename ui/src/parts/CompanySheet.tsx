import { clientAddress, type ClientListItem, type Language } from '@credo/shared';
import { IconCopy } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Sheet } from '../components/organisms/Sheet';
import { storageLine } from '../companyGroups';
import { dayOf } from '../day';
import { ICON_SIZES } from '../design-system/tokens';

/** What the company's quick view asks of its list: copy the sign-in address, or open the company's page. */
export type CompanyAct = 'copy' | 'open';

/** A company's quick view over the console's list, drawn from the list's own answer with no call of its own: its name, its code, "Sao chép đường dẫn", the address it signs in at, its server (with the move under way) and the day it was made, and at its foot the company's settings. */
export function CompanySheet({
  client,
  onClose,
  onAct,
}: {
  client: ClientListItem;
  onClose: () => void;
  onAct: (act: CompanyAct) => void;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  return (
    <Sheet
      opened
      onClose={onClose}
      title={client.name}
      line={client.code}
      acts={[
        {
          label: t('operator.copyLink'),
          icon: <IconCopy size={ICON_SIZES.button} />,
          onClick: () => onAct('copy'),
        },
      ]}
      sections={[
        {
          title: t('operator.sectionSignIn'),
          fields: [
            {
              label: t('operator.link'),
              value: clientAddress(window.location.origin, client.code),
            },
          ],
        },
        {
          title: t('operator.sectionStorage'),
          fields: [
            { label: t('operator.colBox'), value: storageLine(client, t) },
            { label: t('operator.colMade'), value: dayOf(client.madeAt, language) },
          ],
        },
      ]}
      foot={{ main: { label: t('operator.companySettings'), onClick: () => onAct('open') } }}
    />
  );
}
