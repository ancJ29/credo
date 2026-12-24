import type { PressList } from '@credo/shared';
import { Box, Stack } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { StepLine, StepPeople } from '../parts/StepPeople';
import { contractOf } from './Contract';

// Invented people, the gallery's own: never the demo's.
const UNITS = ['Kinh doanh', 'Kế toán', 'Kho', 'Giao hàng', 'Văn phòng'].map((name, at) => ({
  id: `unit-${at}`,
  name,
}));
const person = (at: number, name: string, short: string, department: number | null) => ({
  id: `person-${at}`,
  name,
  short,
  department: department === null ? null : `unit-${department}`,
  sees: true,
});
const FOUR = [
  person(0, 'Lê Quang Dũng', 'Dũng', null),
  person(1, 'Trần Thị Mai', 'Mai', null),
  person(2, 'Phạm Văn Tú', 'Tú', null),
];
const MANY = [
  person(0, 'Lê Thị Mai', 'Mai', 0),
  person(1, 'Trần Văn Tú', 'Tú', 2),
  person(2, 'Phạm Quang Huy', 'Huy', 2),
  person(3, 'Đỗ Thị Hoa', 'Hoa', 3),
];
const list = (named: Partial<PressList>): PressList => ({
  departments: [],
  people: [],
  without: [],
  ...named,
});
const SAMPLES_OF = [
  { departments: [], people: FOUR, list: list({ people: ['person-2'] }) },
  { departments: UNITS, people: MANY, list: list({ departments: ['unit-2'] }) },
  {
    departments: UNITS,
    people: MANY,
    list: list({ departments: ['unit-2'], people: ['person-0'], without: ['person-1'] }),
  },
  { departments: [], people: FOUR, list: list({}) },
  {
    departments: [],
    people: FOUR.map((one, at) => ({ ...one, sees: at !== 1 })),
    list: list({ people: ['person-1'] }),
  },
  {
    departments: UNITS,
    people: [],
    list: list({
      departments: ['unit-2'],
      people: ['person-0', 'person-3'],
      without: ['person-1'],
    }),
    owner: undefined,
    kept: true,
  },
];

/** A press that opens the sheet over invented people; "Lưu" and "Hủy" close it. */
function Sample({ at, name }: { at: number; name: string }) {
  const { t } = useTranslation();
  const [opened, setOpened] = useState(false);
  const close = () => setOpened(false);
  return (
    <Stack w={394} maw="100%" p="md">
      <Box>
        <ActionButton meaning="other" onClick={() => setOpened(true)}>
          {name}
        </ActionButton>
      </Box>
      {opened && (
        <StepPeople
          title={t('flow.who.title', { button: 'Soạn xong' })}
          owner="Nguyễn Thị Hạnh"
          record="order"
          {...SAMPLES_OF[at]}
          onSave={close}
          onClose={close}
        />
      )}
    </Stack>
  );
}

/** The lines a step says, each kind of them, the last with nothing to press. */
function Lines() {
  const { t } = useTranslation();
  const [opened, setOpened] = useState(false);
  return (
    <Stack p="md" gap="md">
      <StepLine who={t('flow.who.everybody')} onOpen={() => setOpened(!opened)} />
      <StepLine
        who={`Kho, ${t('flow.who.without', { names: 'Tú' })}`}
        notes={[t('flow.who.driver')]}
      />
      <StepLine
        who={t('flow.who.owner')}
        notes={[t('flow.who.nobodyLeft'), t('flow.who.blockedOrders', { count: 2 })]}
        rights={{ text: t('flow.who.rights'), to: '/staff' }}
      />
      <StepLine who={t('flow.who.auto')} />
      <StepLine notes={[opened ? t('flow.who.alsoGives') : t('flow.who.driver')]} />
    </Stack>
  );
}

/** The sheet's states by the contract's names, the last one the lines under the steps. */
export const StepPeopleStates = contractOf('StepPeople')!.states.map(({ name }, at) => ({
  name,
  node: at < SAMPLES_OF.length ? <Sample at={at} name={name} /> : <Lines />,
}));
