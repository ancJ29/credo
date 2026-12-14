import type { StaffSwitches, StaffSwitchesReply } from '@credo/shared';
import { Checkbox, Stack, Text } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../../components/atoms/ActionButton';
import { ActionRow } from '../../components/atoms/ActionRow';
import { TickGroup } from '../../components/molecules/TickGroup';
import { companyAddress, SWITCH_WORDS } from '../../companyGroups';
import type { ClientFormProps, OperatorPageProps } from '../../page';
import { ClientPage } from '../../parts/ClientPage';
import { TicksPage, useTicks } from '../../parts/TicksPage';

/** The items under "personal information", after the three above them. */
const PERSONAL = SWITCH_WORDS.slice(3);

function SwitchesForm({ api, client, doc, onSignedOut }: ClientFormProps<StaffSwitchesReply>) {
  const { t } = useTranslation();
  const { ticks, tick, page } = useTicks({
    doc,
    ticksOf: (read) => read.switches,
    words: SWITCH_WORDS,
    text: { failed: t('operator.switchesFailed'), conflict: t('operator.switchesConflict') },
    save: (switches, version) => api.setStaffSwitches(client.code, { switches, version }),
    onSignedOut,
  });
  return (
    <TicksPage
      title={t('operator.switchesTitle', { name: client.name })}
      intro={t('operator.switchesIntro')}
      back={{ href: companyAddress(client.code), children: client.name }}
      {...page}
    >
      <Stack gap="lg">
        <Checkbox
          label={t('setup.fieldShortName')}
          description={t('operator.switchesShortNameLine')}
          checked={ticks.shortName}
          onChange={(event) => tick('shortName', event.currentTarget.checked)}
        />
        <Checkbox
          label={t('setup.fieldPhoto')}
          description={t('operator.switchesPhotoLine')}
          checked={ticks.avatar}
          onChange={(event) => tick('avatar', event.currentTarget.checked)}
        />
        <Checkbox
          label={t('setup.fieldPersonalPhone')}
          checked={ticks.personalPhone}
          onChange={(event) => tick('personalPhone', event.currentTarget.checked)}
        />
        <TickGroup
          label={t('setup.fieldPersonal')}
          note={t('setup.fieldPersonalNote')}
          items={PERSONAL.map(([key, word]) => ({ key, label: t(word), ticked: ticks[key] }))}
          onChange={(key, ticked) => tick(key as keyof StaffSwitches, ticked)}
        />
        <Stack gap="xs">
          <Text size="sm" c="dimmed">
            {t('operator.switchesOwnLine')}
          </Text>
          <ActionRow>
            <ActionButton meaning="other" to={`${companyAddress(client.code, 'staff-setup')}#own`}>
              {t('setup.ownTitle')}
            </ActionButton>
          </ActionRow>
        </Stack>
      </Stack>
    </TicksPage>
  );
}

/**
 * What credo's operator switches on for a company's people, at `/operator/clients/:code/staff`: the
 * short name, the photo, the second phone and the personal items, each a tick, saved as the root's settings are, over the tag read: the save bar while a tick differs from what is saved, "Saved" by the title for a few seconds after.
 * A save over a newer one keeps what was ticked and offers the other's version; a failure keeps it too. The
 * company's root sees the result and cannot change it.
 */
export function StaffSwitchesPage({ api, onSignedOut }: OperatorPageProps) {
  return (
    <ClientPage
      api={api}
      onSignedOut={onSignedOut}
      readKey="staff-switches"
      read={(code) => api.getStaffSwitches(code)}
      form={(props) => <SwitchesForm {...props} />}
    />
  );
}
