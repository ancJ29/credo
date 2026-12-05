import { type EmployeeDoc, type StaffSetup, staffConfig } from '@credo/shared';
import { Group, Stack, Text } from '@mantine/core';
import { IconLogin } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { DetailField } from '../components/molecules/DetailField';
import type { PageProps } from '../page';
import type { ReactNode } from 'react';

import { TYPE } from '../design-system/tokens';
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
  editing,
}: {
  page: PageProps;
  doc: EmployeeDoc;
  setup: StaffSetup;
  ready: boolean;
  passkeys: number | null;
  onOpenEmail: () => void;
  /** The root's way to the code's dialog, under the name they sign in with: given where the page has no menu for it (a phone). */
  onOpenCode?: () => void;
  /** While the record is edited, every section is open on a phone. */
  editing?: boolean;
}) {
  const { t } = useTranslation();
  const phone = usePhone();
  const { employee } = doc;
  const { fields } = staffConfig(setup);
  const panel = page.user.root && !employee.archived && fields.email;
  // A value's own act: on a phone at the end of the value's row, a 44 px press with its words; elsewhere a button under the value.
  const rowAct = (field: ReactNode, words: string, onClick: () => void) =>
    phone ? (
      <Group justify="space-between" wrap="nowrap" align="center">
        {field}
        <ActionButton meaning="quiet" onClick={onClick}>
          {words}
        </ActionButton>
      </Group>
    ) : (
      <>
        {field}
        <ActionButton meaning="other" onClick={onClick}>
          {words}
        </ActionButton>
      </>
    );
  const codeField = <DetailField label={t('person.code')} value={employee.code} />;
  const emailField = fields.email && (
    <DetailField label={t('person.emailTitle')} value={employee.email ?? t('person.emailNone')} />
  );
  return (
    <Stack gap={phone ? 0 : 'lg'}>
      <SectionCard
        record
        collapsible
        bare
        open={editing}
        icon={<IconLogin size={14} />}
        title={t('person.tab.signIn')}
      >
        {onOpenCode ? rowAct(codeField, t('person.openCode'), onOpenCode) : codeField}
        {emailField &&
          (panel ? rowAct(emailField, t(emailActKey(employee.email)), onOpenEmail) : emailField)}
        {(!ready || (employee.email && fields.email)) && (
          <Text {...TYPE.caption}>
            {!ready
              ? t('person.signInNotYet')
              : t('person.signInReadyEmail', { code: employee.code, email: employee.email })}
          </Text>
        )}
      </SectionCard>
      {passkeys !== null && <PasskeysPanel held={passkeys} editing={editing} />}
    </Stack>
  );
}
