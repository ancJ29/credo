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

/** What the page draws from the staff: who it offers and the setup their units are read under. */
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
        data-one-line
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

/** The quick naming, at `/staff/names`: the people who have only a code, a box each, one save for those typed, and the list after it says what was saved. The rows follow the staff copy until the first character is typed, and are held from then on: what moved meanwhile is the server's to say, as "skipped". What is typed stays while the page is open, through a failed save; the boxes are locked while the save is under way. Whoever may edit a person may open it, and the server checks the same. */
export function StaffNamesPage(page: PageProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const phone = usePhone();
  const loaded = useStaff(page);
  const [held, setHeld] = useState<Read | null>(null);
  const live = loaded.data
    ? {
        setup: loaded.data.setup,
        people: toName(loaded.data.people.map(({ employee }) => employee)),
      }
    : null;
  // Until the first character is typed the rows follow the copy (a cold opening reads the device's old one first, the new people come a moment later); from then on they are those she is typing in, so a save's emptied copy, a lost line or a colleague's naming leaves the boxes as they are.
  const read = held ?? live;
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
          onChange={(value) => {
            setHeld((was) => was ?? read);
            setTyped((kept) => ({ ...kept, [person.id]: value }));
          }}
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
