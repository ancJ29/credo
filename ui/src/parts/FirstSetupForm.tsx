import { avatarLetters, type Numbering } from '@credo/shared';
import { Box, Group, Stack, Text, Textarea, TextInput } from '@mantine/core';
import { IconPlus, IconX } from '@tabler/icons-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { CountBox } from '../components/atoms/CountBox';
import { IconAction } from '../components/atoms/IconAction';
import { PersonAvatar } from '../components/atoms/PersonAvatar';
import { DataTable } from '../components/molecules/DataTable';
import { FormMessage } from '../components/molecules/FormMessage';
import { PageFoot } from '../components/organisms/PageFoot';
import { SectionCard } from '../components/organisms/SectionCard';
import { deptColour } from '../design-system/cssVariables';
import { PRESS, PRESS_QUERY, TONES, WEIGHTS, WIDTHS } from '../design-system/tokens';
import {
  addRow,
  check,
  type Draft,
  dotsOf,
  leaveAll,
  leaveName,
  removeRow,
  setCount,
  setDigits,
  setLetters,
  setName,
  undo,
} from '../firstSetupDraft';
import { useIconSizes } from '../iconSizes';
import { useMatches } from '../useMatches';
import { useWide } from '../useWide';
import { usePhone } from '../usePhone';

/** How the press stands: nothing yet, in the air, or failed (what she typed is still there). */
export type Outcome = 'idle' | 'busy' | 'failed';

/** A department's colour as a dot ahead of its name; a grey ring until its name is settled. It stands centred on the name box's first line, which is as high as a press below 1200 and as a small input from it. */
function Dot({ slot }: { slot: number | null }) {
  const press = useMatches(null, PRESS_QUERY);
  return (
    <Box
      aria-hidden
      h={press ? PRESS : 'var(--input-height-sm)'}
      style={{ flex: 'none', display: 'flex', alignItems: 'center' }}
    >
      <Box
        w="var(--mantine-spacing-xs)"
        h="var(--mantine-spacing-xs)"
        style={{
          borderRadius: '50%',
          background: slot === null ? 'transparent' : deptColour(slot),
          border: slot === null ? '1.5px dashed var(--credo-border-strong)' : undefined,
        }}
      />
    </Box>
  );
}

/** The form of the owner's first setup: her row, the departments with how many people each, the sum, the staff code, and the one press. A phone and a tablet have it in one column with the foot under it; from 1200 two columns, the departments as a table at the left and at the right her card, the code and what will be made, with the press. Every box is locked while the press is in the air. What she typed is the page's `draft`, so the form holds none. */
export function FirstSetupForm({
  draft,
  onDraft,
  owner,
  was,
  held,
  outcome,
  onPress,
  toOrder,
  onLeave,
}: {
  draft: Draft;
  onDraft: (draft: Draft) => void;
  owner: { name: string; code: string };
  was: Numbering;
  /** The codes of the people already there besides her: they stay as they are, and the numbers typed are further people. */
  held: readonly string[];
  outcome: Outcome;
  onPress: (draft: Draft) => void;
  /** She came by the app's opening: the second button goes straight to an order, not "later". */
  toOrder: boolean;
  /** The second button: the way out, or the way on to an order. */
  onLeave: () => void;
}) {
  const { t } = useTranslation();
  const wide = useWide();
  const phone = usePhone();
  const icons = useIconSizes();
  const root = useRef<HTMLDivElement>(null);
  /** The row added last, whose name box takes the focus once it is drawn. */
  const focusKey = useRef<string | null>(null);
  const [typedDigits, setTypedDigits] = useState<string | null>(null);
  const [open, setOpen] = useState(draft.letters !== was.prefix || draft.digits !== was.digits);
  const read = check(draft, was, owner.code, held);
  const there = held.length > 0;
  const dots = dotsOf(draft);
  const locked = outcome === 'busy';

  useEffect(() => {
    if (focusKey.current === null) return;
    root.current?.querySelector<HTMLElement>(`[data-key="${focusKey.current}"]`)?.focus();
    focusKey.current = null;
  });

  const focus = (selector: string) => root.current?.querySelector<HTMLElement>(selector)?.focus();

  function press() {
    const next = leaveAll(draft);
    onDraft(next);
    const now = check(next, was, owner.code, held);
    // The button waits while an error is said, so what blocks here is an empty name not yet said: its box.
    if (now.blocked)
      return focus(`[data-key="${Object.keys(now.names).find((key) => now.names[key])}"]`);
    return onPress(next);
  }

  const faultOf = (key: string) => {
    const fault = read.names[key];
    return fault === 'alike'
      ? t('setup.nameTakenDepartment')
      : fault === 'empty'
        ? t('firstSetup.nameEmpty')
        : undefined;
  };

  const nameBox = (key: string, name: string) => (
    <Textarea
      autosize
      minRows={1}
      data-one-line
      flex={1}
      data-key={key}
      aria-label={t('firstSetup.departmentName')}
      placeholder={t('firstSetup.departmentName')}
      value={name}
      disabled={locked}
      error={faultOf(key)}
      onChange={(event) =>
        onDraft(setName(draft, key, event.currentTarget.value.replace(/\s*\n\s*/g, ' ')))
      }
      onBlur={() => onDraft(leaveName(draft, key))}
    />
  );
  // A press while the first is in the air changes nothing: the draft is as it was sent.
  const remove = (key: string) => (
    <IconAction
      label={t('firstSetup.remove')}
      icon={<IconX size={icons.button} aria-hidden />}
      onClick={() => !locked && onDraft(removeRow(draft, key))}
    />
  );
  const countBox = (key: string, count: number | null) => (
    <CountBox
      value={count}
      onChange={(next) => onDraft(setCount(draft, key, next))}
      label={t('firstSetup.number')}
      lessLabel={t('firstSetup.less')}
      moreLabel={t('firstSetup.more')}
      invalid={read.over}
      disabled={locked}
    />
  );

  const removedWords = draft.removed && (
    <Text size="sm" c="dimmed">
      {draft.removed.row.name.trim() === ''
        ? t('firstSetup.removedNoName')
        : t('firstSetup.removed', { name: draft.removed.row.name.trim() })}
    </Text>
  );
  const undoAct = (
    <ActionButton meaning="quiet" disabled={locked} onClick={() => onDraft(undo(draft))}>
      {t('settings.undo')}
    </ActionButton>
  );
  /** The line that stands where a department was taken away, with the way to put it back. */
  const undone = draft.removed && (
    <Group
      key="undo"
      justify="space-between"
      wrap="nowrap"
      mih={66}
      py="xs"
      style={{ borderBottom: 'var(--credo-bar-line)' }}
    >
      {removedWords}
      {undoAct}
    </Group>
  );
  const at = draft.removed?.at ?? -1;
  const withUndo = <Item,>(
    items: Item[],
    one: (item: Item) => ReactNode,
    keyOf: (item: Item) => string,
  ) => [
    ...items.flatMap((item, index) => [
      index === at ? undone : null,
      <Box key={keyOf(item)}>{one(item)}</Box>,
    ]),
    at >= items.length ? undone : null,
  ];

  const add = (
    <ActionButton
      meaning="quiet"
      disabled={locked}
      icon={<IconPlus size={icons.button} aria-hidden />}
      onClick={() => {
        const next = addRow(draft);
        onDraft(next);
        focusKey.current = next.rows.at(-1)!.key;
      }}
    >
      {t('setup.add')}
    </ActionButton>
  );

  const none = draft.rows.length === 0 && (
    <Text size="sm" c="dimmed" py="sm">
      {t('firstSetup.noDepartments')}
    </Text>
  );

  const stacked = withUndo(
    draft.rows,
    (row) => (
      <Stack gap="xs" py="sm" style={{ borderBottom: 'var(--credo-bar-line)' }}>
        <Group wrap="nowrap" align="flex-start" gap="xs">
          <Dot slot={dots[row.key]} />
          {nameBox(row.key, row.name)}
          {remove(row.key)}
        </Group>
        <Group justify="space-between" wrap="nowrap" pl="md">
          <Text size="sm" c="dimmed">
            {t('firstSetup.number')}
          </Text>
          {countBox(row.key, row.count)}
        </Group>
      </Stack>
    ),
    (row) => row.key,
  );

  const tableRows = draft.rows.map((row) => ({
    key: row.key,
    cells: [
      <Group key="name" wrap="nowrap" align="flex-start" gap="xs">
        <Dot slot={dots[row.key]} />
        {nameBox(row.key, row.name)}
      </Group>,
      countBox(row.key, row.count),
      remove(row.key),
    ],
  }));
  // The line of the department taken away is a row of the table, at the place it was in.
  const shownRows = draft.removed
    ? [
        ...tableRows.slice(0, at),
        { key: 'undo', cells: [removedWords, undoAct, ''] },
        ...tableRows.slice(at),
      ]
    : tableRows;
  const table = shownRows.length > 0 && (
    <DataTable
      columns={[
        { heading: t('firstSetup.departmentName'), id: 'name' },
        { heading: t(there ? 'firstSetup.numberWideNew' : 'firstSetup.numberWide'), id: 'count' },
        { heading: t('firstSetup.remove'), id: 'remove', silent: true },
      ]}
      rows={shownRows}
      least={WIDTHS.cardTable}
    />
  );

  const staffWords = (people: number) => t('firstSetup.staffOf', { count: people });
  const youLine = there
    ? t('firstSetup.youWith', { staff: staffWords(held.length) })
    : t('firstSetup.you', { code: read.codes?.owner ?? owner.code });
  const youRow = (
    <Group wrap="nowrap" py="sm" gap="sm" style={{ borderBlock: 'var(--credo-bar-line)' }}>
      <PersonAvatar
        name={owner.name}
        letters={avatarLetters(owner.name)}
        slot={null}
        place="list"
      />
      <Stack gap={0}>
        <Text fw={WEIGHTS.emphasis}>{owner.name}</Text>
        <Text size="sm" c="dimmed">
          {youLine}
        </Text>
      </Stack>
    </Group>
  );

  const sum = (
    <Text fw={WEIGHTS.emphasis}>
      {t(wide ? 'firstSetup.totalWide' : there ? 'firstSetup.totalNew' : 'firstSetup.total', {
        staff: staffWords(read.people),
      })}
    </Text>
  );
  const overSaid = read.over && (
    <Text size="sm" c={TONES.danger} role="alert">
      {t('firstSetup.over')}
    </Text>
  );

  const codeLine = (
    <Group justify="space-between" wrap="nowrap">
      <Text>{t('firstSetup.codeLine', { code: read.line ?? owner.code })}</Text>
      {!open && (
        <ActionButton meaning="quiet" disabled={locked} onClick={() => setOpen(true)}>
          {t('firstSetup.change')}
        </ActionButton>
      )}
    </Group>
  );
  const codeBoxes = open && (
    <Stack gap="xs">
      <Group align="flex-start" wrap="nowrap">
        <TextInput
          label={t('firstSetup.letters')}
          data-code="letters"
          value={draft.letters}
          disabled={locked}
          error={
            read.letters
              ? t('firstSetup.letterRefused')
              : read.oneChar
                ? t('firstSetup.oneChar')
                : undefined
          }
          onChange={(event) => onDraft(setLetters(draft, event.currentTarget.value))}
          flex={1}
        />
        <TextInput
          label={t('setup.numberingDigits')}
          inputMode="numeric"
          value={typedDigits ?? String(draft.digits)}
          disabled={locked}
          error={read.digits ? t('firstSetup.digitsFew', read.digits) : undefined}
          onChange={(event) => {
            const figures = event.currentTarget.value.replace(/\D/g, '');
            setTypedDigits(figures);
            if (figures !== '') onDraft(setDigits(draft, Number(figures)));
          }}
          onBlur={() => setTypedDigits(null)}
          w={120}
        />
      </Group>
      {read.codes && (
        <Stack gap={0}>
          <Text size="sm" c="dimmed">
            {t('firstSetup.exampleYou', { code: read.codes.owner })}
          </Text>
          {read.codes.first && (
            <Text size="sm" c="dimmed">
              {t('firstSetup.exampleStaff', { first: read.codes.first, last: read.codes.last })}
            </Text>
          )}
        </Stack>
      )}
    </Stack>
  );

  const label =
    outcome === 'failed'
      ? t('common.retry')
      : read.button === 'people'
        ? t('firstSetup.create', { count: read.people })
        : read.button === 'departments'
          ? t('firstSetup.createDepartments')
          : t('firstSetup.start');
  const main = (
    <ActionButton meaning="main" wide={wide} busy={locked} disabled={read.said} onClick={press}>
      {label}
    </ActionButton>
  );
  const later = (
    <ActionButton
      meaning={toOrder ? 'other' : 'quiet'}
      wide={wide}
      disabled={locked}
      onClick={onLeave}
    >
      {t(toOrder ? 'firstSetup.toOrder' : 'firstSetup.later')}
    </ActionButton>
  );
  const status = (
    <>
      {locked && <FormMessage kind="info">{t('firstSetup.creating')}</FormMessage>}
      {outcome === 'failed' && (
        <FormMessage kind="error" title={t('firstSetup.failed')}>
          {t('firstSetup.failedBody')}
        </FormMessage>
      )}
    </>
  );

  if (!wide) {
    const said = read.said && !locked && (
      <Text size="sm" c={TONES.danger} role="alert">
        {t('firstSetup.fix')}
      </Text>
    );
    return (
      <Box ref={root} maw={phone ? undefined : WIDTHS.column} mx="auto" w="100%">
        <Stack gap="lg">
          {youRow}
          <Stack gap={0}>
            <Group justify="space-between" align="baseline" pb={4}>
              <Text component="h2" fw={WEIGHTS.emphasis}>
                {t('setup.departments')}
              </Text>
              <Text size="sm" c="dimmed">
                {t(there ? 'firstSetup.countingNew' : 'firstSetup.notCounting')}
              </Text>
            </Group>
            {none}
            {stacked}
            <Box pt="xs">{add}</Box>
          </Stack>
          {sum}
          {overSaid}
          <Stack gap="xs">
            {codeLine}
            {codeBoxes}
          </Stack>
          <PageFoot
            message={
              <>
                {said}
                {status}
              </>
            }
            main={main}
            quiet={later}
          />
        </Stack>
      </Box>
    );
  }

  const names = draft.rows.map((row) => row.name.trim() || t('firstSetup.willUnnamed')).join(', ');
  return (
    <Box ref={root} w="100%">
      <Group align="flex-start" wrap="nowrap" gap="lg">
        <Box flex={2} miw={0}>
          <SectionCard title={t('setup.departments')}>
            <Stack gap="xs">
              <Text size="sm" c="dimmed">
                {t(there ? 'firstSetup.countingNew' : 'firstSetup.notCounting')}
              </Text>
              {none}
              {table}
              <Box>{add}</Box>
              {sum}
              {overSaid}
            </Stack>
          </SectionCard>
        </Box>
        <Stack flex={1} miw={0} gap="lg">
          <SectionCard title={t('staff.owner')}>
            <Stack gap={0}>
              <Text fw={WEIGHTS.emphasis}>{owner.name}</Text>
              <Text size="sm">
                {t('firstSetup.youCard', { code: read.codes?.owner ?? owner.code })}
              </Text>
              <Text size="sm" c="dimmed">
                {there
                  ? t('firstSetup.youWith', { staff: staffWords(held.length) })
                  : t('firstSetup.youNote')}
              </Text>
            </Stack>
          </SectionCard>
          <SectionCard title={t('staff.colCode')}>
            <Stack gap="xs">
              {codeLine}
              {codeBoxes}
            </Stack>
          </SectionCard>
          <SectionCard title={t('firstSetup.willMake')}>
            <Stack gap="xs">
              <Text>
                {draft.rows.length === 0
                  ? t('firstSetup.noDepartments')
                  : t('firstSetup.willDepartments', {
                      departments: t(
                        draft.rows.length === 1
                          ? 'firstSetup.departmentsOfOne'
                          : 'firstSetup.departmentsOf',
                        { count: draft.rows.length },
                      ),
                      names,
                    })}
              </Text>
              <Text>
                {read.codes?.first
                  ? t('firstSetup.willStaff', {
                      staff: staffWords(read.people),
                      first: read.codes.first,
                      last: read.codes.last,
                    })
                  : t('firstSetup.willNobody')}
              </Text>
              {read.people > 0 && (
                <Text size="sm" c="dimmed">
                  {t('firstSetup.willUnnamed')}
                </Text>
              )}
              {status}
              {main}
              {later}
            </Stack>
          </SectionCard>
        </Stack>
      </Group>
    </Box>
  );
}
