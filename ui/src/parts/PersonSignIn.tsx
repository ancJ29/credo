import { type EmployeeDoc, type StaffSetup, staffConfig } from '@credo/shared';
import { Stack, Text } from '@mantine/core';
import { IconLogin } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { Placeholder } from '../components/atoms/Placeholder';
import { DetailField } from '../components/molecules/DetailField';
import type { PageProps } from '../page';

import { ICON_SIZES, TYPE } from '../design-system/tokens';
import { PasskeysPanel } from './SignInPanels';
import { emailActKey } from '../emailAct';
import { usePhone } from '../usePhone';
import { SectionCard } from '../components/organisms/SectionCard';

/** The Sign-in tab of a person's page: the name they sign in with, whether they can yet and the email, for whoever may see the person; for the root, the way to the email's dialog and the passkeys held. */
export function PersonSignIn({
  page,
  doc,
  setup,
  ready,
  passkeys,
  onOpenEmail,
  onOpenCode,
}: {
  page: PageProps;
  doc: EmployeeDoc;
  setup: StaffSetup;
  ready: boolean;
  passkeys: number | null;
  onOpenEmail: () => void;
  /** The root's way to the code's dialog, under the name they sign in with: given where the page has no menu for it (a phone). */
  onOpenCode?: () => void;
}) {
  const { t } = useTranslation();
  const phone = usePhone();
  const { employee } = doc;
  const { fields } = staffConfig(setup);
  const panel = page.user.root && !employee.archived && fields.email;
  const codeField = (
    <DetailField
      label={t('person.code')}
      value={employee.code}
      act={onOpenCode ? { words: t('person.openCode'), onPress: onOpenCode } : undefined}
    />
  );
  const emailField = fields.email && (
    <DetailField
      label={t('person.emailTitle')}
      value={employee.email ?? undefined}
      act={panel ? { words: t(emailActKey(employee.email)), onPress: onOpenEmail } : undefined}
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
