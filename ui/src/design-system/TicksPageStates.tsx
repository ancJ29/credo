import { Checkbox, Stack } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TickGroup } from '../components/molecules/TickGroup';
import { TicksPage } from '../parts/TicksPage';
import { SAMPLES, useLanguage } from './samples';

/** The staff record's items as the operator's ticks page draws them: three ticks and a group of five, each with the line under it. */
function Ticks({ state }: { state: 'changed' | 'saved' | 'failed' }) {
  const { t } = useTranslation();
  const { shop } = SAMPLES[useLanguage()];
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
        title={t('operator.switchesTitle', { name: shop })}
        intro={t('operator.switchesIntro', { name: shop })}
        back={{ href: '#', children: t('nav.clients') }}
        saved={state === 'saved'}
        message={
          state === 'failed' ? { kind: 'error', text: t('operator.switchesFailed') } : undefined
        }
        subject={t('operator.staffSwitches')}
        changed={state === 'saved' ? [] : [t('setup.fieldPhoto'), t('setup.fieldPersonalPhone')]}
        busy={false}
        onUndo={() => undefined}
        onSubmit={(event) => event.preventDefault()}
      >
        <Stack gap="lg">
          <Checkbox
            label={t('setup.fieldShortName')}
            description={t('operator.switchesShortNameLine')}
            checked={ticked.shortName}
            onChange={(event) => setTicked({ ...ticked, shortName: event.currentTarget.checked })}
          />
          <Checkbox
            label={t('setup.fieldPhoto')}
            description={t('operator.switchesPhotoLine')}
            checked={ticked.avatar}
            onChange={(event) => setTicked({ ...ticked, avatar: event.currentTarget.checked })}
          />
          <Checkbox
            label={t('setup.fieldPersonalPhone')}
            description={t('operator.switchesPhoneLine')}
            checked={ticked.personalPhone}
            onChange={(event) =>
              setTicked({ ...ticked, personalPhone: event.currentTarget.checked })
            }
          />
          <TickGroup
            label={t('setup.fieldPersonal')}
            line={t('setup.fieldPersonalLine')}
            note={t('setup.fieldPersonalNote')}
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

/** The ticks page's three states: ticks changed (the bar), saved (the mark, no bar), and a save that failed (the message, the bar still there). */
export const TicksPageStates = [
  { name: 'Ticks changed', node: <Ticks state="changed" /> },
  { name: 'Saved', node: <Ticks state="saved" /> },
  { name: 'A save that failed', node: <Ticks state="failed" /> },
];
