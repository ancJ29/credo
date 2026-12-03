import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../../components/organisms/PageHeader';
import { usePhone } from '../../usePhone';

/** The head of a signed-in person's own page (the password, the passkeys, the add of one): the title with the way back to More, which on a phone is one title row (the chevron and More, the title, the page's main icon act at its end) and on a PC a link above the title, the page's act beside it. */
export function OwnHead({
  title,
  phoneAct,
  act,
}: {
  title: string;
  /** The page's icon act on a phone, the last in the title row. */
  phoneAct?: ReactNode;
  /** The page's act on a PC, beside the title. */
  act?: ReactNode;
}) {
  const { t } = useTranslation();
  const phone = usePhone();
  return (
    <PageHeader
      title={title}
      back={phone ? { href: '/more', children: t('nav.more') } : undefined}
      phoneAct={phoneAct}
      actions={phone ? undefined : act}
    />
  );
}
