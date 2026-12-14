import { Box } from '@mantine/core';
import { ActionRow } from '../components/atoms/ActionRow';
import { ActionButton } from '../components/atoms/ActionButton';
import { useTranslation } from 'react-i18next';
import { CopyCard } from '../components/molecules/CopyText';
import { FormMessage } from '../components/molecules/FormMessage';
import { PageShell } from './PageShell';

type Props = {
  /** The client's sign-in address: its own (`https://<code>.<domain>/login`) from the operator's address, else `…/login?client-code=<code>`. */
  link: string;
  rootName: string;
  /** The root's first password, shown on this screen and nowhere after it. */
  password: string;
  onAnother: () => void;
};

/** What the operator sends the client, once: the link, the root's name and its first password. */
export function ClientMade({ link, rootName, password, onAnother }: Props) {
  const { t } = useTranslation();
  return (
    <PageShell
      title={t('operator.madeTitle')}
      back={{ href: '/operator/clients', children: t('nav.clients') }}
      status="ready"
    >
      <FormMessage kind="success">{t('operator.madeIntro')}</FormMessage>
      <Box data-open-form>
        <CopyCard
          rows={[
            {
              value: link,
              label: t('operator.copy'),
              about: t('operator.link'),
              field: t('operator.link'),
            },
            {
              value: rootName,
              label: t('operator.copy'),
              about: t('operator.rootName'),
              field: t('operator.rootName'),
            },
            {
              value: password,
              label: t('operator.copy'),
              about: t('operator.firstPassword'),
              field: t('operator.firstPassword'),
            },
          ]}
        />
      </Box>
      <ActionRow>
        <ActionButton meaning="main" to="/operator/clients">
          {t('operator.back')}
        </ActionButton>
        <ActionButton meaning="other" onClick={onAnother}>
          {t('operator.another')}
        </ActionButton>
      </ActionRow>
    </PageShell>
  );
}
