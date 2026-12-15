import { byCode, type Employee, STAFF_NAMES_MAX, type StaffSetup } from '@credo/shared';
import { Group, Stack, Text, Textarea } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { ActionButton } from '../../components/atoms/ActionButton';
import { UnitWords } from '../../components/atoms/UnitWords';
import { FormMessage } from '../../components/molecules/FormMessage';
import { PageFoot } from '../../components/organisms/PageFoot';
import { SectionCard } from '../../components/organisms/SectionCard';
import { WEIGHTS } from '../../design-system/tokens';
import { type PageProps, refusal } from '../../page';
import { PageShell } from '../../parts/PageShell';
import { useStaff } from '../../sees';
import { stillToName, unitOf } from '../../staffNames';
import { usePhone } from '../../usePhone';

/** The people the page offers: not left (locked), not named and not the owner, in code order, the first
 * `STAFF_NAMES_MAX`; the rest come back on the page once these are named. */
export const toName = (people: readonly Employee[]) =>
  stillToName(people).sort(byCode).slice(0, STAFF_NAMES_MAX);

/** What the page reads of the staff once, as it opens: who it offers and the setup their units are read under. */
type Read = { setup: StaffSetup; people: Employee[] };

/** One person's row: their code and department at the left, the box for their name at the right, which
 * grows with what is typed so a long name wraps. */
function NameRow({
  person,
  setup,
  value,
  locked,
  onChange,
}: {
  person: Employee;
  setup: StaffSetup;
  value: string;
  locked: boolean;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation();
  const unit = unitOf(person, setup);
  return (
    <Group align="flex-start" wrap="nowrap" gap="md">
      <Stack gap={0} w="40%">
        <Text fw={WEIGHTS.emphasis}>{person.code}</Text>
        <Text size="sm" component="div">
          <UnitWords department={unit.department} slot={unit.slot} noneHidden={unit.noneHidden} />
        </Text>
      </Stack>
      <Textarea
        autosize
        minRows={1}
        w="60%"
        aria-label={t('staffNames.boxOf', { code: person.code })}
        placeholder={t('staffNames.box')}
        value={value}
        disabled={locked}
        onChange={(event) => onChange(event.currentTarget.value.replace(/\s*\n\s*/g, ' '))}
      />
    </Group>
  );
}

/** The quick naming, at `/staff/names`: the people who have only a code, a box each, one save for those typed, and the list after it says what was saved. The people and the setup are read once, as the page opens: what moved meanwhile is the server's to say, as "skipped". What is typed stays while the page is open, through a failed save; the boxes are locked while the save is under way. Whoever may edit a person may open it, and the server checks the same. */
export function StaffNamesPage(page: PageProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const phone = usePhone();
  const loaded = useStaff(page);
  const [read, setRead] = useState<Read | null>(null);
  if (read === null && loaded.data) {
    // The page keeps what it first read: a save, landed or failed, empties the staff copy, and the boxes must not go with it.
    setRead({
      setup: loaded.data.setup,
      people: toName(loaded.data.people.map(({ employee }) => employee)),
    });
  }
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [outcome, setOutcome] = useState<'idle' | 'busy' | 'failed'>('idle');
  const setup = read?.setup;
  const people = read?.people ?? [];
  const names = people.flatMap(({ id }) => {
    const name = (typed[id] ?? '').trim();
    return name === '' ? [] : [{ id, name }];
  });
  const count = names.length;

  async function save() {
    setOutcome('busy');
    try {
      const saved = await page.api.nameStaff(names);
      void navigate('/staff', { state: { saved } });
    } catch (error) {
      refusal(error, page);
      setOutcome('failed');
    }
  }

  const rows = setup && (
    <Stack gap="md">
      {people.map((person) => (
        <NameRow
          key={person.id}
          person={person}
          setup={setup}
          value={typed[person.id] ?? ''}
          locked={outcome === 'busy'}
          onChange={(value) => setTyped((held) => ({ ...held, [person.id]: value }))}
        />
      ))}
    </Stack>
  );

  const foot = (
    <PageFoot
      message={
        outcome === 'failed' ? (
          <FormMessage kind="error">{t('person.saveFailed')}</FormMessage>
        ) : null
      }
      main={
        <ActionButton
          meaning="main"
          busy={outcome === 'busy'}
          disabled={count === 0}
          onClick={() => void save()}
        >
          {count === 0
            ? t('staffNames.saveNone')
            : t(count === 1 ? 'staffNames.saveOne' : 'staffNames.save', { count })}
        </ActionButton>
      }
      quiet={
        <ActionButton meaning="quiet" to="/staff">
          {t('parts.cancel')}
        </ActionButton>
      }
    />
  );

  return (
    <PageShell
      title={t('staffNames.title')}
      subtitle={t('staffNames.hint')}
      back={{ href: '/staff', children: t('staff.back') }}
      status={read ? 'ready' : loaded.status}
      onRetry={loaded.reload}
    >
      {people.length === 0 ? (
        <FormMessage kind="info">{t('staffNames.nobody')}</FormMessage>
      ) : (
        <Stack gap="md">
          {phone ? (
            <>
              {rows}
              {foot}
            </>
          ) : (
            <SectionCard title={t('staff.title')}>
              <Stack gap="md">
                {rows}
                {foot}
              </Stack>
            </SectionCard>
          )}
        </Stack>
      )}
    </PageShell>
  );
}
