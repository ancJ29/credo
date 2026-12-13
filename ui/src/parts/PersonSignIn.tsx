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

/** The Sign-in tab of a person's page: the name they sign in with, whether they can yet and the email, for whoever may see the person; for the root, the way to the email's dialog and the passkeys held. */
export function PersonSignIn({
  doc,
  setup,
  ready,
  passkeys,
  emailAct,
  codeAct,
}: {
  doc: EmployeeDoc;
  setup: StaffSetup;
  ready: boolean;
  passkeys: number | null;
  /** The way to the email's dialog, beside the email: given to whom may change it. */
  emailAct?: FieldAct;
  /** The way to the code's dialog, under the name they sign in with: given to whom may change it, where the page has no menu for it (a phone). */
  codeAct?: FieldAct;
}) {
  const { t } = useTranslation();
  const phone = usePhone();
  const { employee } = doc;
  const { fields } = staffConfig(setup);
  const codeField = <DetailField label={t('person.code')} value={employee.code} act={codeAct} />;
  const emailField = fields.email && (
    <DetailField label={t('person.emailTitle')} value={employee.email ?? undefined} act={emailAct}>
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
        {codeField}
        {emailField}
        {(!ready || (employee.email && fields.email)) && (
          <Text {...TYPE.caption}>
            {!ready
              ? t('person.signInNotYet')
              : t('person.signInReadyEmail', { code: employee.code, email: employee.email })}
          </Text>
        )}
      </SectionCard>
      {passkeys !== null && <PasskeysPanel held={passkeys} />}
    </Stack>
  );
}
