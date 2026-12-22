import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../components/organisms/PageHeader';
import { usePhone } from '../usePhone';

/** The pages an own page leads back to: the person's profile (the password, the passkeys) and the passkeys (the add of one), each with its address and the words that name it. */
const PARENTS = {
  profile: { href: '/me', words: 'user.profile' },
  passkeys: { href: '/passkeys', words: 'user.passkey' },
} as const;

/** The head of a signed-in person's own page (the password, the passkeys, the add of one): the title with the way back to its parent (`parent`), which on a phone is one title row (the chevron and the parent's name, the title, the page's main icon act at its end) and on a PC nothing, the page's act beside the title. */
export function OwnHead({
  title,
  parent,
  phoneAct,
  act,
}: {
  title: string;
  /** The page the way back leads to. */
  parent: keyof typeof PARENTS;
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
      back={phone ? { href: PARENTS[parent].href, children: t(PARENTS[parent].words) } : undefined}
      phoneAct={phoneAct}
      actions={phone ? undefined : act}
    />
  );
}
