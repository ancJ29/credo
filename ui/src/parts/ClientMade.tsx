import { ActionRow } from '../components/molecules/ActionRow';
import { ActionButton } from '../components/atoms/ActionButton';
import { useTranslation } from 'react-i18next';
import { CopyText } from '../components/molecules/CopyText';
import { FormMessage } from '../components/molecules/FormMessage';
import { Panel } from '../components/organisms/Panel';
import { PageShell } from './PageShell';
import { Stack } from '@mantine/core';

type Props = {
  /** The client's sign-in address: its own (`https://<code>.<domain>/login`) from the operator's address, else `…/login?client-code=<code>`. */
  link: string;
  rootName: string;
  /** The root's first password, shown on this screen and nowhere after it. */
  password: string;
  onAnother: () => void;
};

/** A read-only field with a button that copies it. */
function Field({ label, value }: { label: string; value: string }) {
  const { t } = useTranslation();
  return <CopyText value={value} label={t('operator.copy')} about={label} field={label} />;
}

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
      <Panel>
        <Stack gap="lg">
          <Field label={t('operator.link')} value={link} />
          <Field label={t('operator.rootName')} value={rootName} />
          <Field label={t('operator.firstPassword')} value={password} />
        </Stack>
      </Panel>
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
