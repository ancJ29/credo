import type { ClientFlowReply } from '@credo/shared';
import { Stack } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { FormMessage } from '../../components/molecules/FormMessage';
import { PageHeader } from '../../components/organisms/PageHeader';
import { companyAddress } from '../../companyGroups';
import type { ClientFormProps, OperatorPageProps } from '../../page';
import { ClientPage } from '../../parts/ClientPage';
import { FlowView } from '../../parts/FlowView';

/** The reason a stored config is refused, in the words of the settings file: the reply names it as `<reason> at <where>`. */
function Refused({ problem }: { problem: string }) {
  const { t } = useTranslation();
  const [why, at = ''] = problem.split(' at ');
  return (
    <FormMessage kind="error">
      {t('settings.file.flow', {
        why: t(`settings.file.flowWhy.${why}`, { defaultValue: why }),
        at,
      })}
    </FormMessage>
  );
}

function ClientFlow({ client, doc }: ClientFormProps<ClientFlowReply>) {
  const { t } = useTranslation();
  return (
    <Stack gap="lg">
      <PageHeader
        title={t('settings.group.flow.name')}
        subtitle={t('flow.readOnlyConsole')}
        back={{ href: companyAddress(client.code), children: client.name }}
      />
      {doc.problem !== undefined && <Refused problem={doc.problem} />}
      <FlowView config={doc.flow} keys />
    </Stack>
  );
}

/**
 * A client's statuses and rules as credo's operator reads them, at `/operator/clients/:code/flow`: the
 * client's config as the settings file holds it, read only, each status with its key (the file's), a
 * stored config the check refuses saying why above the map as far as it can be drawn.
 */
export function ClientFlowPage({ api, onSignedOut }: OperatorPageProps) {
  return (
    <ClientPage
      api={api}
      onSignedOut={onSignedOut}
      readKey="client-flow"
      read={(code) => api.getFlow(code)}
      form={(props) => <ClientFlow {...props} />}
    />
  );
}
