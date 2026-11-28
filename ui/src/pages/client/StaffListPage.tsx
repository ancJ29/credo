import {
  can,
  type CustomField,
  type Employee,
  type EmployeeDoc,
  fieldValueShown,
  type Language,
  type StaffSetup,
  staffConfig,
} from '@credo/shared';
import {
  Anchor,
  Avatar,
  Box,
  Card,
  Group,
  NativeSelect,
  Stack,
  Table,
  Text,
  TextInput,
} from '@mantine/core';
import { ActionRow } from '../../components/molecules/ActionRow';
import { TableScroll } from '../../components/molecules/TableScroll';
import { PageState } from '../../components/organisms/PageState';
import { IconSearch } from '@tabler/icons-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useSearchParams } from 'react-router';
import { PageShell } from '../../parts/PageShell';
import classes from './staffList.module.css';
import { CopyAge } from '../../parts/CopyAge';
import type { PageProps } from '../../page';
import { useStaffCopy } from '../../staffCopy';
import { phoneOf, unitName } from '../../staffNames';
import {
  type Criteria,
  criteriaOf,
  lowerFirst,
  matches,
  paramsOf,
  type Status,
} from '../../staffFilter';
import { TYPE } from '../../design-system/tokens';
import { ActionButton } from '../../components/atoms/ActionButton';
import { StatusBadge } from '../../components/atoms/StatusBadge';

/** A filter's name: shown above it on a phone, and from `sm` up only the accessible name, as the old
 * app's one-line filters show the value alone. */
const named = (label: string) => ({
  label,
  'aria-label': label,
  labelProps: { hiddenFrom: 'sm' },
});

/** What the table draws while nothing is read yet. */
const NOTHING_YET: { setup: StaffSetup; people: EmployeeDoc[] } = {
  setup: { departments: [], positions: [], extra: {} },
  people: [],
};

/** The criteria less any the page cannot show. */
function known(criteria: Criteria, setup: StaffSetup, choices: readonly CustomField[]): Criteria {
  const has = (units: StaffSetup['departments'], id: string) =>
    units.some((unit) => unit.id === id);
  return {
    ...criteria,
    department: has(setup.departments, criteria.department) ? criteria.department : '',
    position: has(setup.positions, criteria.position) ? criteria.position : '',
    choices: Object.fromEntries(
      Object.entries(criteria.choices).filter(([key, value]) =>
        choices.some(
          (field) => field.key === key && field.options.some((option) => option.value === value),
        ),
      ),
    ),
  };
}

/** The staff, as the BFF lists them, in code order, narrowed by what the address holds: typed words,
 * a department, a position, a status, and the company's choice fields. Names
 * come from the staff setup as it stands, so a rename follows each person. */
export function StaffListPage(page: PageProps) {
  const { user } = page;
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const loaded = useStaffCopy(page);
  const [params, setParams] = useSearchParams();
  const { search } = useLocation();
  const { setup, people: docs } = loaded.data ?? NOTHING_YET;
  const everyone = docs.map((doc) => doc.employee);
  const { fields, customFields } = staffConfig(setup);
  const columns = customFields.filter((field) => field.inList);
  const choices = columns.filter((field) => field.kind === 'choice');
  // A criterion the page cannot show (a department or a field since removed, an option the field
  // lacks) narrows nothing and is dropped at the next write; before the setup is read, all stand.
  const criteria = loaded.data ? known(criteriaOf(params), setup, choices) : criteriaOf(params);
  // What is typed is kept here, and the address is written once a syllable is whole: a Vietnamese
  // letter is composed from several keystrokes, and rewriting the field mid-way would break it.
  const [typed, setTyped] = useState(criteria.q);
  const composing = useRef(false);
  // The addresses written and not yet seen back, the last of them the newest criteria: two
  // narrowings before the router commits each build on the one before, not on the address it shows.
  const written = useRef<{ address: string; criteria: Criteria }[]>([]);
  const address = params.toString();
  useEffect(() => {
    const mine = written.current.findLastIndex((entry) => entry.address === address);
    if (mine >= 0) written.current.splice(0, mine + 1);
    else {
      // Another page, the menu or the history set the address: the box follows it.
      written.current = [];
      setTyped(criteriaOf(new URLSearchParams(address)).q);
    }
  }, [address]);
  const narrow = (next: Partial<Criteria>) => {
    const base = written.current.at(-1)?.criteria ?? criteria;
    const made = { ...base, ...next };
    const address = paramsOf(made);
    written.current.push({ address: address.toString(), criteria: made });
    setParams(address, { replace: true });
  };
  // In the order the BFF answers, which is code order.
  const people = everyone.filter((person) =>
    matches(person, criteria, { setup, language, columns }),
  );

  const unitFilter = (
    label: string,
    all: string,
    key: 'department' | 'position',
    units: StaffSetup['departments'],
  ) => (
    <NativeSelect
      {...named(label)}
      value={criteria[key]}
      onChange={(event) => narrow({ [key]: event.currentTarget.value })}
      data={[
        { value: '', label: all },
        ...units.map((unit) => ({ value: unit.id, label: unit.name })),
      ]}
    />
  );

  const chip = (person: Employee) => (
    <StatusBadge status={person.archived ? 'inactive' : 'active'} />
  );

  const add = can(user, 'staff.canCreate') && (
    <ActionButton meaning="main" to="/staff/new">
      {t('staff.add')}
    </ActionButton>
  );

  return (
    <PageShell
      title={t('staff.title')}
      status={loaded.status}
      onRetry={loaded.reload}
      actions={
        <ActionRow>
          {loaded.checkedAt !== null && (
            <CopyAge
              checkedAt={loaded.checkedAt}
              failed={loaded.checkFailed}
              checking={loaded.checking}
              onRefresh={loaded.refresh}
            />
          )}
          {/* The root alone imports staff, as the import page's route checks (case-table row 4). */}
          {user.root && (
            <ActionButton meaning="other" to="/staff/import">
              {t('staff.import')}
            </ActionButton>
          )}
          {add}
        </ActionRow>
      }
    >
      <div className={classes.filters}>
        <TextInput
          {...named(t('staff.search'))}
          className={classes.search}
          leftSection={<IconSearch size={16} />}
          placeholder={t('staff.searchPlaceholder')}
          value={typed}
          onChange={(event) => {
            setTyped(event.currentTarget.value);
            if (!composing.current) narrow({ q: event.currentTarget.value });
          }}
          onCompositionStart={() => {
            composing.current = true;
          }}
          onCompositionEnd={(event) => {
            composing.current = false;
            narrow({ q: event.currentTarget.value });
          }}
        />
        <NativeSelect
          {...named(t('staff.status'))}
          value={criteria.status}
          onChange={(event) => narrow({ status: event.currentTarget.value as Status })}
          data={[
            { value: 'active', label: t('staff.statusActive') },
            { value: 'inactive', label: t('staff.statusInactive') },
            { value: 'all', label: t('staff.statusAll') },
          ]}
        />
        {unitFilter(
          t('staff.filterDepartment'),
          t('staff.filterAllDepartments'),
          'department',
          setup.departments,
        )}
        {unitFilter(
          t('staff.filterPosition'),
          t('staff.filterAllPositions'),
          'position',
          setup.positions,
        )}
        {choices.map((field) => (
          <NativeSelect
            key={field.key}
            {...named(field.label[language])}
            value={criteria.choices[field.key] ?? ''}
            onChange={(event) =>
              narrow({ choices: { ...criteria.choices, [field.key]: event.currentTarget.value } })
            }
            data={[
              {
                value: '',
                label: t('staff.filterAllOf', {
                  field: lowerFirst(field.label[language], language),
                }),
              },
              ...field.options.map((option) => ({
                value: option.value,
                label: option.label[language],
              })),
            ]}
          />
        ))}
      </div>
      {people.length === 0 ? (
        <PageState state="empty">
          {t(everyone.length === 0 ? 'staff.empty' : 'staff.noMatch')}
        </PageState>
      ) : (
        <>
          <Stack gap="xs" hiddenFrom="sm" data-testid="staff-cards">
            {people.map((person) => (
              <Card key={person.id} withBorder padding="sm" data-testid="staff-card">
                <Group justify="space-between" wrap="nowrap" align="flex-start">
                  <Group gap="xs" wrap="nowrap">
                    {fields.photo && (
                      <Avatar name={person.name} color="initials" size={28} aria-hidden />
                    )}
                    <Anchor component={Link} to={`/staff/${person.id}`} state={{ list: search }}>
                      {person.name}
                    </Anchor>
                  </Group>
                  {chip(person)}
                </Group>
                {(
                  [
                    ['code', person.code],
                    ['department', unitName(person.department, setup.departments)],
                    ['position', unitName(person.position, setup.positions)],
                    ['phone', phoneOf(person)],
                  ] as const
                )
                  .filter(([, line]) => line)
                  .map(([field, line]) => (
                    <Text {...TYPE.caption} key={field}>
                      {line}
                    </Text>
                  ))}
              </Card>
            ))}
          </Stack>
          <Box visibleFrom="sm">
            <TableScroll>
              <Table highlightOnHover>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>{t('staff.colName')}</Table.Th>
                    <Table.Th>{t('staff.colCode')}</Table.Th>
                    <Table.Th>{t('staff.colDepartment')}</Table.Th>
                    <Table.Th>{t('staff.colPosition')}</Table.Th>
                    <Table.Th>{t('staff.colPhone')}</Table.Th>
                    {columns.map((field) => (
                      <Table.Th key={field.key}>{field.label[language]}</Table.Th>
                    ))}
                    <Table.Th>{t('staff.colStatus')}</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {people.map((person) => (
                    <Table.Tr key={person.id}>
                      <Table.Td>
                        <Group gap="xs" wrap="nowrap">
                          {fields.photo && (
                            <Avatar name={person.name} color="initials" size={28} aria-hidden />
                          )}
                          <Anchor
                            component={Link}
                            to={`/staff/${person.id}`}
                            state={{ list: search }}
                          >
                            {person.name}
                          </Anchor>
                        </Group>
                      </Table.Td>
                      <Table.Td>{person.code}</Table.Td>
                      <Table.Td>{unitName(person.department, setup.departments)}</Table.Td>
                      <Table.Td>{unitName(person.position, setup.positions)}</Table.Td>
                      <Table.Td>{phoneOf(person)}</Table.Td>
                      {columns.map((field) => (
                        <Table.Td key={field.key}>
                          {fieldValueShown(field, person.extra[field.key], language)}
                        </Table.Td>
                      ))}
                      <Table.Td>{chip(person)}</Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </TableScroll>
          </Box>
        </>
      )}
    </PageShell>
  );
}
