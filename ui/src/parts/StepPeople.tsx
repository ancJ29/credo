import { folded, type PressList, settledList } from '@credo/shared';
import { Anchor, Checkbox, Radio, Stack, Text } from '@mantine/core';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Fold } from '../components/atoms/Fold';
import { SearchBox } from '../components/atoms/SearchBox';
import { TickList } from '../components/atoms/TickList';
import { ChoiceCard } from '../components/molecules/ChoiceCard';
import { Dialog } from '../components/organisms/Dialog';
import { PRESS, TYPE } from '../design-system/tokens';

/** Above this many people a list of them has a search box; under it they are listed whole. */
const SEARCH_ABOVE = 20;

type Mode = 'all' | 'departments' | 'people';
type Person = { id: string; name: string; short: string; department: string | null; sees: boolean };
type Unit = { id: string; name: string };

/** The line under a step that says who may press it and opens the sheet, with what else must be said of it. */
export function StepLine({
  who,
  press,
  outside = false,
  notes = [],
  rights,
  onOpen,
}: {
  /** Who may press, as words; none where the step has no press to say it of. */
  who?: string;
  /** The press the line is about, by its button's words, for a step drawn with no button. */
  press?: string;
  /** The named press is the one for goods sent another way or taken at the shop: the line says so itself. */
  outside?: boolean;
  notes?: string[];
  /** The way to the rights of the people who cannot see. */
  rights?: { text: string; to: string };
  /** Opens the sheet; none where there is nothing to choose. */
  onOpen?: () => void;
}) {
  const { t } = useTranslation();
  const line =
    who === undefined
      ? null
      : press === undefined
        ? t('flow.who.line', { who })
        : t(outside ? 'flow.who.lineOfOutside' : 'flow.who.lineOf', { button: press, who });
  return (
    <Stack gap={0} align="flex-start">
      {line !== null &&
        (onOpen === undefined ? (
          <Text {...TYPE.caption}>{line}</Text>
        ) : (
          <Anchor
            component="button"
            type="button"
            size="sm"
            ta="start"
            mih={PRESS}
            onClick={onOpen}
          >
            {line}
          </Anchor>
        ))}
      {notes.map((note) => (
        <Text key={note} {...TYPE.caption}>
          {note}
        </Text>
      ))}
      {rights && (
        <Anchor component={Link} to={rights.to} size="sm">
          {rights.text}
        </Anchor>
      )}
    </Stack>
  );
}

/** Ticks of people by name, whole while they are few and searched above that. */
function PeopleTicks({
  people,
  held,
  onTick,
  unseen,
}: {
  people: Person[];
  held: string[];
  onTick: (id: string, ticked: boolean) => void;
  unseen: string;
}) {
  const { t } = useTranslation();
  const [typed, setTyped] = useState('');
  const searched = people.length > SEARCH_ABOVE;
  const found = searched
    ? people.filter(({ name }) => folded(name).includes(folded(typed.trim())))
    : people;
  return (
    <Stack gap="sm">
      {searched && (
        <SearchBox
          label={t('flow.who.search')}
          hint={t('flow.who.search')}
          typed={typed}
          onType={setTyped}
          onSearch={setTyped}
        />
      )}
      <TickList
        spacing="wide"
        items={found.map(({ id, name, sees }) => ({
          key: id,
          label: name,
          ticked: held.includes(id),
          description: sees ? undefined : unseen,
        }))}
        onChange={onTick}
      />
    </Stack>
  );
}

const toggled = (ids: string[], id: string, on: boolean) =>
  on ? [...ids, id] : ids.filter((one) => one !== id);

/**
 * "Ai được bấm": who may press one step, a sheet on a phone and a window from 768. Everybody with the right
 * (or who `unlisted` says, the report of a delivery being its driver's alone), or the owner with the departments and people ticked. The list is the stored one with the ticks changed, so
 * that an id the staff no longer holds stays in it untouched; a tick that leaves a person out takes their
 * own name off, and a tick that names them takes them off the left out. Nothing is saved before "Lưu". Mount
 * it anew for each step.
 */
export function StepPeople({
  title,
  owner,
  departments,
  people,
  list,
  unlisted,
  record,
  kept,
  busy,
  problem,
  onSave,
  onClose,
}: {
  title: string;
  /** The owner's name; none where the page knows no person's. */
  owner?: string;
  departments: Unit[];
  /** The working people but the owner. */
  people: Person[];
  /** The stored list; none for a step with today's right. */
  list: PressList | undefined;
  /** The words of the choice that keeps no list: who the step is for without one. */
  unlisted?: string;
  record: 'order' | 'request';
  /** For who has no staff to name (credo's console): no choice of people, and how many the stored list
   * names and leaves out, shown as counts; the server keeps them. The list given holds no person. */
  kept?: { people: number; without: number };
  busy?: boolean;
  problem?: string;
  /** The list to store; none for today's right. */
  onSave: (list: PressList | undefined) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const units = departments.length > 0;
  const [mode, setMode] = useState<Mode>(() => {
    if (list === undefined) return 'all';
    if (kept) return 'departments';
    return units && (list.departments.length > 0 || list.people.length === 0)
      ? 'departments'
      : 'people';
  });
  const [draft, setDraft] = useState<PressList>(() =>
    settledList(list ?? { departments: [], people: [], without: [] }),
  );
  const unseen = t(record === 'order' ? 'flow.who.noOrders' : 'flow.who.noNotes');
  const tick = (part: keyof PressList) => (id: string, on: boolean) =>
    setDraft((was) => {
      const next = { ...was, [part]: toggled(was[part], id, on) };
      if (!on || part === 'departments') return next;
      const other = part === 'people' ? 'without' : 'people';
      return { ...next, [other]: toggled(was[other], id, false) };
    });
  const inTicked = ({ department }: Person) =>
    department !== null && draft.departments.includes(department);
  const chosen = (part: 'people' | 'without', among: Person[]) =>
    among
      .filter(({ id }) => draft[part].includes(id))
      .map(({ short }) => short)
      .join(', ');
  // a ticked department whose every person is unticked names nobody: it is not saved
  const emptied = departments
    .filter(({ id }) => draft.departments.includes(id))
    .filter(({ id }) => {
      const of = people.filter(({ department }) => department === id);
      return of.length > 0 && of.every((one) => draft.without.includes(one.id));
    })
    .map(({ id }) => id);
  const nobody =
    mode !== 'all' &&
    !(kept ? kept.people > 0 : people.some(({ id }) => draft.people.includes(id))) &&
    !(
      mode === 'departments' &&
      departments.some(({ id }) => draft.departments.includes(id) && !emptied.includes(id))
    );
  /** The draft without the emptied departments, their people no longer left out of anything. */
  const settled = (): PressList => {
    const gone = people.filter(
      ({ department }) => department !== null && emptied.includes(department),
    );
    return {
      departments: draft.departments.filter((id) => !emptied.includes(id)),
      people: draft.people,
      without: draft.without.filter((id) => !gone.some((one) => one.id === id)),
    };
  };
  const save = () => {
    if (mode === 'all') return onSave(undefined);
    // one by one, a company with departments names no department and leaves nobody out
    if (mode === 'departments') return onSave(settled());
    onSave(units ? { departments: [], people: draft.people, without: [] } : draft);
  };
  const outside = people.filter((one) => !inTicked(one));
  const within = people.filter(inTicked);
  const leftOut = chosen('without', within);
  const first: ReactNode = (
    <Checkbox
      checked
      disabled
      label={owner ?? t('flow.who.ownerRow')}
      description={t(owner === undefined ? 'flow.who.pressesAlways' : 'flow.who.always')}
      readOnly
    />
  );
  const modes: [Mode, string][] = [['all', unlisted ?? t('flow.who.everybody')]];
  if (units || kept) modes.push(['departments', t('flow.who.departments')]);
  if (!kept) modes.push(['people', t('flow.who.people')]);
  return (
    <Dialog
      opened
      quiet
      sheet
      onClose={onClose}
      title={title}
      problem={problem}
      acts={{
        main: { label: t('parts.save'), onClick: save, busy },
        others: [{ label: t('parts.cancel'), onClick: onClose }],
      }}
    >
      <Stack gap="md">
        <Radio.Group value={mode} onChange={setMode} aria-label={title}>
          <Stack gap="xs">
            {modes.map(([value, words]) => (
              <ChoiceCard key={value} value={value} on={mode === value}>
                {words}
              </ChoiceCard>
            ))}
          </Stack>
        </Radio.Group>
        {mode === 'all' && kept && kept.people > 0 && (
          <Text {...TYPE.caption}>{t('flow.who.dropped', { count: kept.people })}</Text>
        )}
        {mode !== 'all' && first}
        {mode === 'departments' && (
          <>
            <TickList
              spacing="wide"
              items={departments.map(({ id, name }) => ({
                key: id,
                label: name,
                ticked: draft.departments.includes(id),
                description: kept
                  ? undefined
                  : t('flow.who.members', {
                      count: people.filter(({ department }) => department === id).length,
                    }),
              }))}
              onChange={tick('departments')}
            />
            <div>
              {outside.length > 0 && (
                <Fold title={t('flow.who.add')} line={chosen('people', outside)} first last>
                  <PeopleTicks
                    people={outside}
                    held={draft.people}
                    onTick={tick('people')}
                    unseen={unseen}
                  />
                </Fold>
              )}
              {/* ticked as everywhere else: may press; an untick leaves the person out */}
              {within.length > 0 && (
                <Fold
                  title={t('flow.who.within')}
                  first={outside.length === 0}
                  line={leftOut === '' ? '' : t('flow.who.without', { names: leftOut })}
                >
                  <PeopleTicks
                    people={within}
                    held={within.map(({ id }) => id).filter((id) => !draft.without.includes(id))}
                    onTick={(id, ticked) => tick('without')(id, !ticked)}
                    unseen={unseen}
                  />
                </Fold>
              )}
            </div>
          </>
        )}
        {kept && mode === 'departments' && (
          <>
            {kept.people > 0 && (
              <Text {...TYPE.caption}>{t('flow.who.members', { count: kept.people })}</Text>
            )}
            {kept.without > 0 && (
              <Text {...TYPE.caption}>
                {t('flow.who.without', {
                  names: t('flow.who.members', { count: kept.without }),
                })}
              </Text>
            )}
          </>
        )}
        {mode === 'people' && (
          <PeopleTicks
            people={people}
            held={draft.people}
            onTick={tick('people')}
            unseen={unseen}
          />
        )}
        {nobody && <Text {...TYPE.caption}>{t('flow.who.nobody')}</Text>}
      </Stack>
    </Dialog>
  );
}
