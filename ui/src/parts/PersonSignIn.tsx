import { type EmployeeDoc, type StaffSetup, staffConfig } from '@credo/shared';
import { Stack, Text } from '@mantine/core';
import { IconLogin } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { DetailField } from '../components/molecules/DetailField';
import type { PageProps } from '../page';
import { DetailCard } from './DetailCards';
import { EmailPanel, PasskeysPanel } from './SignInPanels';

/** The Sign-in tab of a person's page: the name they sign in with, whether they can yet and the email, for whoever may see the person; for the root, the email's panel and the passkeys held, removed behind a confirm. */
export function PersonSignIn({
  page,
  doc,
  setup,
  ready,
  passkeys,
  onPasskeysRemoved,
  onEmailChanged,
  onConflict,
}: {
  page: PageProps;
  doc: EmployeeDoc;
  setup: StaffSetup;
  ready: boolean;
  passkeys: number | null;
  onPasskeysRemoved: () => void;
  onEmailChanged: (doc: EmployeeDoc) => void;
  onConflict: () => void;
}) {
  const { t } = useTranslation();
  const { employee } = doc;
  const { fields } = staffConfig(setup);
  const panel = page.user.root && !employee.archived && fields.email;
  return (
    <Stack gap="lg">
      <DetailCard icon={<IconLogin size={14} />} title={t('person.tab.signIn')}>
        <DetailField label={t('person.signInName')} value={employee.code} />
        {fields.email && !panel && (
          <DetailField
            label={t('person.emailTitle')}
            value={employee.email ?? t('person.emailNone')}
          />
        )}
        <Text>
          {!ready
            ? t('person.signInNotYet')
            : employee.email && fields.email
              ? t('person.signInReadyEmail', { code: employee.code, email: employee.email })
              : t('person.signInReady', { code: employee.code })}
        </Text>
      </DetailCard>
      {panel && (
        <EmailPanel
          page={page}
          id={employee.id}
          version={doc.version}
          email={employee.email ?? null}
          onChanged={onEmailChanged}
          onConflict={onConflict}
        />
      )}
      {passkeys !== null && (
        <PasskeysPanel
          page={page}
          id={employee.id}
          name={employee.name}
          held={passkeys}
          onRemoved={onPasskeysRemoved}
        />
      )}
    </Stack>
  );
}
