import {
  IMPORT_CALL_ROWS,
  IMPORT_MAX_BYTES,
  type ImportResult,
  type Language,
  normaliseEmployeeCode,
  type StaffSetup,
} from '@credo/shared';
import { FileInput, Stack, Table, Text } from '@mantine/core';
import { ActionRow } from '../../components/atoms/ActionRow';
import { TableScroll } from '../../components/atoms/TableScroll';
import { type TFunction } from 'i18next';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NotUtf8Error, readFirstSheet } from '../../importFile';
import {
  columnsOf,
  headingOf,
  plain,
  type Problem,
  type ReadRow,
  readStaff,
} from '../../importSheet';
import { INVALID } from '../../ownTexts';
import { type PageProps, refusal, useLoad } from '../../page';
import { saveStaffTemplate } from '../../staffTemplate';
import { TONES } from '../../design-system/tokens';
import { ActionButton } from '../../components/atoms/ActionButton';
import { PageShell } from '../../parts/PageShell';
import { FormMessage } from '../../components/molecules/FormMessage';
import { BackLink } from '../../components/atoms/BackLink';
import { Tag } from '../../components/atoms/Tag';
import { holdsUnits } from '../../staffNames';
import { UnitWords } from '../../components/atoms/UnitWords';
import { Panel } from '../../components/organisms/Panel';
import { PageHeader } from '../../components/organisms/PageHeader';

/** Why a file was not read, or read to nothing. */
type FileProblem = 'too-big' | 'unreadable' | 'not-utf8' | 'too-many' | 'no-name' | 'no-rows';

const FILE_WORDS = {
  'too-big': 'import.tooBig',
  unreadable: 'import.unreadable',
  'not-utf8': 'import.notUtf8',
  'too-many': 'import.tooMany',
  'no-name': 'import.noName',
  'no-rows': 'import.noRows',
} as const;

/** A row's reason, in words. */
function reasonOf(problem: Problem, t: TFunction, language: Language) {
  switch (problem.kind) {
    case 'name':
      return t('import.refusedName');
    case 'code-invalid':
      return t('import.refusedCodeInvalid', { code: problem.code });
    case 'code-taken':
      return t('import.refusedCodeTaken', { code: problem.code });
    case 'code-twice':
      return t('import.refusedCodeTwice', { code: problem.code });
    case 'department':
      return t('import.refusedDepartment', { name: problem.name });
    case 'position':
      return t('import.refusedPosition', { name: problem.name });
    case 'row':
      return t('import.refusedRow');
    case 'personal':
      return t('import.refusedPersonal', { field: t(`addPerson.${problem.column}`) });
    case 'phone':
      return t('import.refusedPhone', { field: t(`addPerson.${problem.column}`) });
    case 'field':
      return t('import.refusedField', {
        field: problem.field.label[language],
        why: t(INVALID[problem.field.kind]),
      });
  }
}

/** The root's sign-in name, which the BFF's root record holds. */
const ROOT_CODE = 'root';

/**
 * Staff from an Excel file, the root's. The template is made here from what the company keeps; the
 * file is chosen, read in this browser alone, and every row is shown with the reason for any that
 * will not be added. Only then are the rows that hold sent, a call's worth at a time, each added
 * without a sign-in. The two libraries load here and nowhere else.
 */
export function ImportPage(page: PageProps) {
  const { api } = page;
  const { t } = useTranslation();
  const loaded = useLoad(
    ['import-staff'],
    async () => {
      const [setup, people] = await Promise.all([api.getStaffSetup(), api.listEmployees()]);
      // The root's own sign-in name is a code no one may be given, though no person holds it. It is a name
      // of its own, never the signed-in user's: the owner's name is her person's.
      const codes = [...people.map((person) => person.code), normaliseEmployeeCode(ROOT_CODE)];
      return { setup: setup.setup, taken: new Set(codes) };
    },
    page,
  );
  if (loaded.data) return <ImportForm page={page} {...loaded.data} />;
  return (
    <PageShell title={t('import.title')} status={loaded.status} onRetry={loaded.reload}>
      {null}
    </PageShell>
  );
}

/** The page once the staff setup and the codes taken are read. */
function ImportForm({
  page,
  setup,
  taken,
}: {
  page: PageProps;
  setup: StaffSetup;
  taken: ReadonlySet<string>;
}) {
  const { api } = page;
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState<FileProblem | null>(null);
  const [rows, setRows] = useState<ReadRow[] | null>(null);
  const [status, setStatus] = useState<'idle' | 'busy' | 'failed'>('idle');
  // The rows answered so far, each with its result: a call that fails does not take back the calls
  // answered before it, and a result is read against its own row, never against the file held now.
  const [answered, setAnswered] = useState<{ row: ReadRow; result: ImportResult }[]>([]);
  // Whether a send has ended: the results are shown once it has, not call by call as it runs.
  const [ended, setEnded] = useState(false);

  const units = holdsUnits(setup);
  // A department the setup holds is drawn in its slot's colour; a name it does not hold has none (such a row is refused).
  const slotOf = (name: string) =>
    setup.departments.find((unit) => plain(unit.name) === plain(name))?.colourSlot;
  const held = rows?.filter((row) => row.request !== null) ?? [];

  async function read(chosen: File) {
    setProblem(null);
    if (chosen.size > IMPORT_MAX_BYTES) return setProblem('too-big');
    setStatus('busy');
    let table;
    try {
      table = await readFirstSheet(chosen);
    } catch (error) {
      setStatus('idle');
      return setProblem(error instanceof NotUtf8Error ? 'not-utf8' : 'unreadable');
    }
    setStatus('idle');
    const found = readStaff(table, setup, taken);
    if (found.kind === 'failed') return setProblem(found.reason);
    setRows(found.rows);
  }

  /** Sends the rows not answered yet, a call's worth at a time, keeping each call's results. */
  async function send() {
    if (answered.length === 0) setEnded(false);
    setStatus('busy');
    const done = new Set(answered.map((one) => one.row));
    const todo = held.filter((row) => !done.has(row));
    let results = answered;
    let part: ReadRow[] = [];
    try {
      for (let at = 0; at < todo.length; at += IMPORT_CALL_ROWS) {
        part = todo.slice(at, at + IMPORT_CALL_ROWS);
        const reply = await api.importEmployees(part.map((row) => row.request!));
        // One result for each row sent, in the order sent.
        results = [...results, ...reply.results.map((result, i) => ({ row: part[i], result }))];
        setAnswered(results);
      }
    } catch (error) {
      // A call with no answer may have landed: the rows the staff now holds are not offered again.
      if (refusal(error, page) === 'failed') {
        const there = await landed(part, results);
        if (there.length > 0) setAnswered([...results, ...there]);
      }
      setEnded(true);
      return setStatus('failed');
    }
    setEnded(true);
    setStatus('idle');
  }

  /** The rows of a call that the staff holds now, read again: by the code the row gave, or, where
   * it gave none, a person of its name whose code was not held when the page opened. A person
   * answers one row: one already answered in an earlier call is left out, and one matched is taken out. */
  async function landed(part: ReadRow[], before: { result: ImportResult }[]) {
    try {
      const answeredCodes = new Set(
        before.flatMap(({ result }) => (result.kind === 'added' ? [result.employee.code] : [])),
      );
      let pool = (await api.listEmployees()).filter((person) => !answeredCodes.has(person.code));
      return part.flatMap((row) => {
        const employee = pool.find((person) =>
          row.code === ''
            ? person.name === row.name && !taken.has(person.code)
            : person.code === normaliseEmployeeCode(row.code),
        );
        if (!employee) return [];
        pool = pool.filter((person) => person !== employee);
        return [{ row, result: { kind: 'added' as const, employee } }];
      });
    } catch {
      return [];
    }
  }

  const chooseAgain = () => {
    setRows(null);
    setFile(null);
    setProblem(null);
    setAnswered([]);
    setEnded(false);
    setStatus('idle');
  };

  if (answered.length > 0 && ended) {
    const busy = answered.flatMap(({ row, result }) =>
      result.kind === 'refused' && result.reason === 'busy' ? [row] : [],
    );
    const added = answered.filter(({ result }) => result.kind === 'added').length;
    const invalid = answered.filter(
      ({ result }) => result.kind === 'refused' && result.reason === 'invalid',
    ).length;
    const taken = answered.length - added - invalid - busy.length;
    const rest = held.filter((row) => !answered.some((one) => one.row === row)).length;
    return (
      <Stack gap="lg">
        <PageHeader title={t('import.doneTitle')} />
        <FormMessage kind="success">{t('import.doneAdded', { count: added })}</FormMessage>
        {taken > 0 && (
          <FormMessage kind="warning">{t('import.doneRefused', { count: taken })}</FormMessage>
        )}
        {invalid > 0 && (
          <FormMessage kind="warning">{t('import.doneInvalid', { count: invalid })}</FormMessage>
        )}
        {busy.length > 0 && (
          <Table>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>{t('import.colRow')}</Table.Th>
                <Table.Th>{t('staff.colName')}</Table.Th>
                <Table.Th>{t('import.colResult')}</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {busy.map((row) => (
                <Table.Tr key={row.line}>
                  <Table.Td>{row.line}</Table.Td>
                  <Table.Td>{row.name}</Table.Td>
                  <Table.Td>
                    <Text c={TONES.danger}>{t('import.busy')}</Text>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        )}
        {rest > 0 && status === 'failed' && (
          <FormMessage kind="error">{t('import.failedPart')}</FormMessage>
        )}
        <Text>{t('import.doneSignIn')}</Text>
        <ActionRow>
          {rest > 0 && (
            <ActionButton meaning="main" busy={status === 'busy'} onClick={() => void send()}>
              {t('import.addRest', { count: rest })}
            </ActionButton>
          )}
          <ActionButton meaning={rest > 0 ? 'other' : 'main'} to="/staff">
            {t('staff.back')}
          </ActionButton>
        </ActionRow>
      </Stack>
    );
  }

  return (
    <Stack gap="lg">
      <BackLink
        href="/staff"
        // Leaving while the import is sent loses its result.
        onClick={(event) => {
          if (status === 'busy') event.preventDefault();
        }}
      >
        {t('staff.back')}
      </BackLink>
      <div>
        <PageHeader title={t(rows ? 'import.previewTitle' : 'import.title')} />
        {!rows && <Text c="dimmed">{t('import.intro')}</Text>}
      </div>
      {status === 'failed' && <FormMessage kind="error">{t('import.failed')}</FormMessage>}
      {rows ? (
        <Panel>
          <Stack gap="md">
            <Text>
              {t('import.summary', {
                held: held.length,
                total: rows.length,
                refused: rows.length - held.length,
              })}
            </Text>
            <TableScroll>
              <Table>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>{t('import.colResult')}</Table.Th>
                    <Table.Th>{t('import.colRow')}</Table.Th>
                    <Table.Th>{t('staff.colName')}</Table.Th>
                    <Table.Th>{t('staff.colCode')}</Table.Th>
                    {units && <Table.Th>{t('staff.colDepartmentPosition')}</Table.Th>}
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {rows.map((row) => (
                    <Table.Tr key={row.line}>
                      <Table.Td>
                        {row.request ? (
                          <Tag meaning="success">{t('import.willAdd')}</Tag>
                        ) : (
                          row.problems.map((found) => (
                            <Text key={reasonOf(found, t, language)} c={TONES.danger}>
                              {reasonOf(found, t, language)}
                            </Text>
                          ))
                        )}
                      </Table.Td>
                      <Table.Td>{row.line}</Table.Td>
                      <Table.Td>{row.name}</Table.Td>
                      <Table.Td>{row.code || (row.request ? t('import.numbered') : '')}</Table.Td>
                      {units && (
                        <Table.Td>
                          <UnitWords
                            department={row.department || null}
                            slot={row.department ? slotOf(row.department) : undefined}
                            position={row.position}
                            noneHidden={setup.departments.length === 0}
                          />
                        </Table.Td>
                      )}
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </TableScroll>
            <ActionRow>
              <ActionButton meaning="other" disabled={status === 'busy'} onClick={chooseAgain}>
                {t('import.another')}
              </ActionButton>
              <ActionButton
                meaning="main"
                disabled={held.length === 0}
                busy={status === 'busy'}
                onClick={() => void send()}
              >
                {t('import.add', { count: held.length })}
              </ActionButton>
            </ActionRow>
          </Stack>
        </Panel>
      ) : (
        <Panel>
          <Stack gap="lg">
            <Stack gap="xs" align="flex-start">
              <ActionButton meaning="other" onClick={() => void saveStaffTemplate(setup, language)}>
                {t('import.template')}
              </ActionButton>
            </Stack>
            <FileInput
              accept=".xlsx,.csv"
              label={t('import.file')}
              fileInputProps={{ 'aria-label': t('import.file') }}
              description={t('import.fileHint')}
              placeholder={t('import.pickFile')}
              value={file}
              onChange={(chosen) => {
                setFile(chosen);
                setProblem(null);
              }}
            />
            {problem && (
              <FormMessage kind="error">
                {t(FILE_WORDS[problem], {
                  name: headingOf(columnsOf(setup)[0], language),
                })}
              </FormMessage>
            )}
            <ActionButton
              meaning="main"
              disabled={!file}
              busy={status === 'busy'}
              onClick={() => void read(file!)}
            >
              {t('import.read')}
            </ActionButton>
          </Stack>
        </Panel>
      )}
    </Stack>
  );
}
