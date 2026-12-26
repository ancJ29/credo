import { useTranslation } from 'react-i18next';
import type { Api } from '../../api';
import { type ClientFormProps, type OperatorPageProps, refusal } from '../../page';
import { type Records, CompanyList } from '../../parts/CompanyList';
import { ClientPage } from '../../parts/ClientPage';
import { PageShell } from '../../parts/PageShell';

/** The company's records, each null where it did not read; a 401 still ends the sign-in. */
async function readRecords(api: Api, code: string, onSignedOut: () => void): Promise<Records> {
  const lost = (error: unknown) => {
    refusal(error, { onSignedOut });
    return null;
  };
  const [methods, settings, shown] = await Promise.all([
    api.getClientSignInMethods(code).then((reply) => reply.methods, lost),
    api.getClientSettings(code).catch(lost),
    api.getSettingsShown(code).then((reply) => reply.shown, lost),
  ]);
  return { methods, settings, shown };
}

function CompanyCards({ client, doc }: ClientFormProps<Records>) {
  const { t } = useTranslation();
  return (
    <PageShell
      // a word joiner after each hyphen: the code is never broken across two lines
      title={t('operator.companyTitle', {
        name: client.name,
        code: client.code.replaceAll('-', '-\u2060'),
      })}
      back={{ href: '/operator/clients', children: t('nav.clients') }}
      status="ready"
    >
      <CompanyList client={client} {...doc} />
    </PageShell>
  );
}

/**
 * One company's settings from credo's side, at `/operator/clients/:code`, as one list in three blocks: what its
 * root may set (the count, then the eleven sections in their four groups, "Root" on the ones ticked, each with what
 * is set now), the operator's own rows (sign-in, the root's password, the settings file, the storage), and the
 * delete, last, in red. A record that does not read leaves its row's line out; the row still opens its page. A code
 * that is not in the list is said so, with the way back.
 */
export function CompanyPage({ api, onSignedOut }: OperatorPageProps) {
  return (
    <ClientPage
      api={api}
      onSignedOut={onSignedOut}
      readKey="company"
      read={(code) => readRecords(api, code, onSignedOut)}
      form={(props) => <CompanyCards {...props} />}
    />
  );
}
