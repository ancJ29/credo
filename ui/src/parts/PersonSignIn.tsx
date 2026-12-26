import { type EmployeeDoc, type StaffSetup, staffConfig } from '@credo/shared';
import { Stack, Text } from '@mantine/core';
import { IconLogin } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Placeholder } from '../components/atoms/Placeholder';
import { DetailField, type FieldAct } from '../components/molecules/DetailField';

import { ICON_SIZES, TYPE } from '../design-system/tokens';
import { PasskeysPanel } from './SignInPanels';
import { usePhone } from '../usePhone';
import { SectionCard } from '../components/organisms/SectionCard';

/** The Sign-in tab of a person's page: whether they can sign in yet and the email (the code they type stands in the page's head), for whoever may see the person; for the root, the way to the email's dialog and the passkeys held. */
export function PersonSignIn({
  doc,
  setup,
  ready,
  passkeys,
  emailAct,
  codeOff,
}: {
  doc: EmployeeDoc;
  setup: StaffSetup;
  ready: boolean;
  passkeys: number | null;
  /** The way to the email's dialog, beside the email: given to whom may change it. */
  emailAct?: FieldAct;
  /** The operator has the sign-in by code switched off: the code is not named. */
  codeOff?: boolean;
}) {
  const { t } = useTranslation();
  const phone = usePhone();
  const { employee } = doc;
  const { fields } = staffConfig(setup);
  const emailField = fields.email && (
    <DetailField
      label={t('person.emailTitle')}
      value={employee.email ?? undefined}
      // an email held is changed by the pencil beside it; one not there yet is added by the act's words
      act={emailAct && { ...emailAct, pencil: !!employee.email }}
    >
      {employee.email ? undefined : <Placeholder inline>{t('person.emailNone')}</Placeholder>}
    </DetailField>
  );
  return (
    <Stack gap={phone ? 0 : 'lg'}>
      <SectionCard
        fold
        bare
        icon={<IconLogin size={ICON_SIZES.inline} />}
        title={t('person.tab.signIn')}
      >
        {emailField}
        {/* With no email and nothing to say, the tab still says what they sign in with: the code itself stands in the head alone. */}
        {!fields.email && ready && (
          <DetailField label={t('person.password')} value={t('staff.passwordSet')} />
        )}
        {(!ready || (employee.email && fields.email)) && (
          <Text {...TYPE.caption}>
            {!ready
              ? t('person.signInNotYet')
              : t(codeOff ? 'person.signInReadyEmailOnly' : 'person.signInReadyEmail', {
                  code: employee.code,
                  email: employee.email,
                })}
          </Text>
        )}
      </SectionCard>
      {passkeys !== null && <PasskeysPanel held={passkeys} />}
    </Stack>
  );
}
