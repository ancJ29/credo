import { ALL_SHOWN, type SettingsShown } from '@credo/shared';
import { Checkbox, Stack } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TickGroup } from '../components/molecules/TickGroup';
import { FormMessage } from '../components/molecules/FormMessage';
import { ShownTicks } from '../parts/ShownTicks';
import { TicksPage } from '../parts/TicksPage';
import { NOTHING } from './samples';

/** The staff record's items as the operator's ticks page draws them: three ticks and a group of five, each with the line under it. */
function Ticks({ state }: { state: 'changed' | 'saved' | 'failed' }) {
  const { t } = useTranslation();
  const [ticked, setTicked] = useState({ shortName: true, avatar: true, personalPhone: false });
  const [personal, setPersonal] = useState(['idCard']);
  const items = (
    [
      ['idCard', 'setup.fieldIdCard'],
      ['licence', 'setup.fieldLicence'],
      ['birthDate', 'setup.fieldBirthDate'],
      ['startDate', 'setup.fieldStartDate'],
      ['address', 'setup.fieldAddress'],
    ] as const
  ).map(([key, word]) => ({ key, label: t(word), ticked: personal.includes(key) }));
  return (
    <Stack p="md">
      <TicksPage
        title={t('operator.staffSwitches')}
        back={{ href: '#', children: t('nav.clients') }}
        saved={state === 'saved'}
        message={
          state === 'failed' ? (
            <FormMessage kind="error">{t('operator.switchesFailed')}</FormMessage>
          ) : undefined
        }
        changed={state === 'saved' ? [] : [t('setup.fieldPhoto'), t('setup.fieldPersonalPhone')]}
        busy={false}
        onUndo={NOTHING}
        onSubmit={(event) => event.preventDefault()}
      >
        <Stack gap="lg">
          <Checkbox
            label={t('setup.fieldShortName')}
            checked={ticked.shortName}
            onChange={(event) => setTicked({ ...ticked, shortName: event.currentTarget.checked })}
          />
          <Checkbox
            label={t('setup.fieldPhoto')}
            checked={ticked.avatar}
            onChange={(event) => setTicked({ ...ticked, avatar: event.currentTarget.checked })}
          />
          <Checkbox
            label={t('setup.fieldPersonalPhone')}
            checked={ticked.personalPhone}
            onChange={(event) =>
              setTicked({ ...ticked, personalPhone: event.currentTarget.checked })
            }
          />
          <TickGroup
            label={t('setup.fieldPersonal')}
            items={items}
            onChange={(key, on) =>
              setPersonal(on ? [...personal, key] : personal.filter((each) => each !== key))
            }
          />
        </Stack>
      </TicksPage>
    </Stack>
  );
}

/** The eleven sections the company's root may set as the operator's ticks page draws them: tick rows in the four groups, one of them just changed. */
function Sections() {
  const { t } = useTranslation();
  const [ticks, setTicks] = useState<SettingsShown>({ ...ALL_SHOWN, flow: false });
  return (
    <Stack p="md">
      <TicksPage
        title={t('operator.shown')}
        back={{ href: '#', children: t('nav.clients') }}
        saved={false}
        changed={[t('settings.group.flow.name')]}
        busy={false}
        onUndo={NOTHING}
        onSubmit={(event) => event.preventDefault()}
      >
        <ShownTicks ticks={ticks} onTick={(key, on) => setTicks({ ...ticks, [key]: on })} />
      </TicksPage>
    </Stack>
  );
}

/** The ticks page's four states: ticks changed (the bar), saved (the mark, no bar), a save that failed (the message, the bar still there), and the eleven sections the root may set as tick rows in four groups. */
export const TicksPageStates = [
  { name: 'Ticks changed', node: <Ticks state="changed" /> },
  { name: 'Saved', node: <Ticks state="saved" /> },
  { name: 'A save that failed', node: <Ticks state="failed" /> },
  { name: 'The eleven sections', node: <Sections /> },
];
