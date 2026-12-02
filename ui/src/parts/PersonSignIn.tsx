import { type EmployeeDoc, type StaffSetup, staffConfig } from '@credo/shared';
import { Stack, Text } from '@mantine/core';
import { IconLogin } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { DetailField } from '../components/molecules/DetailField';
import type { PageProps } from '../page';
import { spokenName } from '../staffNames';

import { TYPE } from '../design-system/tokens';
import { PasskeysPanel } from './SignInPanels';
import { SectionCard } from '../components/organisms/SectionCard';

/** The Sign-in tab of a person's page: the name they sign in with, whether they can yet and the email, for whoever may see the person; for the root, the way to the email's dialog and the passkeys held, removed behind a confirm. */
export function PersonSignIn({
  page,
  doc,
  setup,
  ready,
  passkeys,
  onPasskeysRemoved,
  onOpenEmail,
  onOpenCode,
}: {
  page: PageProps;
  doc: EmployeeDoc;
  setup: StaffSetup;
  ready: boolean;
  passkeys: number | null;
  onPasskeysRemoved: () => void;
  onOpenEmail: () => void;
  /** The root's way to the code's dialog, under the name they sign in with: given where the page has no menu for it (a phone). */
  onOpenCode?: () => void;
}) {
  const { t } = useTranslation();
  const { employee } = doc;
  const { fields } = staffConfig(setup);
  const panel = page.user.root && !employee.archived && fields.email;
  return (
    <Stack gap="lg">
      <SectionCard record icon={<IconLogin size={14} />} title={t('person.tab.signIn')}>
        <DetailField label={t('person.code')} value={employee.code} />
        {onOpenCode && (
          <ActionButton meaning="other" onClick={onOpenCode}>
            {t('person.openCode')}
          </ActionButton>
        )}
        {fields.email && (
          <DetailField
            label={t('person.emailTitle')}
            value={employee.email ?? t('person.emailNone')}
          />
        )}
        {panel && (
          <ActionButton meaning="other" onClick={onOpenEmail}>
            {t(employee.email ? 'person.emailChange' : 'person.emailAdd')}
          </ActionButton>
        )}
        <Text {...TYPE.caption}>
          {!ready
            ? t('person.signInNotYet')
            : employee.email && fields.email
              ? t('person.signInReadyEmail', { code: employee.code, email: employee.email })
              : t('person.signInReady', { code: employee.code })}
        </Text>
      </SectionCard>
      {passkeys !== null && (
        <PasskeysPanel
          page={page}
          id={employee.id}
          name={spokenName(employee)}
          held={passkeys}
          onRemoved={onPasskeysRemoved}
        />
      )}
    </Stack>
  );
}
