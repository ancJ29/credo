import { Checkbox, Stack } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TickGroup } from '../components/molecules/TickGroup';
import { TicksPage } from '../parts/TicksPage';
import { SAMPLES, useLanguage } from './samples';

/** The staff record's items as the operator's ticks page draws them: three ticks and a group of five, each with the line under it. */
function Ticks({ message }: { message?: 'saved' | 'failed' }) {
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
        message={
          message === 'saved'
            ? { kind: 'success', text: t('operator.switchesSaved') }
            : message === 'failed'
              ? { kind: 'error', text: t('operator.switchesFailed') }
              : undefined
        }
        saveLabel={t('operator.switchesSave')}
        busy={false}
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

/** The ticks page's three states: to save, saved, and a save that failed. */
export const TicksPageStates = [
  { name: 'Ticks to save', node: <Ticks /> },
  { name: 'Saved', node: <Ticks message="saved" /> },
  { name: 'A save that failed', node: <Ticks message="failed" /> },
];
