import { IMPORT_CALL_ROWS, IMPORT_MAX_BYTES, type ImportResult } from '@credo/shared';
import { FileInput, Stack, Table, Text } from '@mantine/core';
import { Fragment, type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { ActionRow } from '../components/atoms/ActionRow';
import { BackLink } from '../components/atoms/BackLink';
import { Tag } from '../components/atoms/Tag';
import { DataTable } from '../components/molecules/DataTable';
import { FormMessage } from '../components/molecules/FormMessage';
import { PageHeader } from '../components/organisms/PageHeader';
import { Panel } from '../components/organisms/Panel';
import { TONES } from '../design-system/tokens';
import { failedWords } from '../failedWords';
import { NotUtf8Error, readFirstSheet } from '../importFile';
import type { ReadResult, Table as Sheet } from '../importSheet';
import { useParentName } from '../frame/moreWay';
import { isRefused, type PageProps } from '../page';
import { useSave } from '../useSave';

/** Why a file was not read, or read to nothing; a column it lacks is said by the import's own words. */
const FILE_WORDS = {
  'too-big': 'import.tooBig',
  unreadable: 'import.unreadable',
  'not-utf8': 'import.notUtf8',
  'too-many': 'import.tooMany',
  'no-rows': 'import.noRows',
} as const;
/** Why a row sent was not added. */
const WHY_WORDS = {
  busy: 'import.busy',
  taken: 'import.whyTaken',
  invalid: 'import.whyInvalid',
} as const;
type NoColumn = 'no-code' | 'no-name';
type FileProblem = keyof typeof FILE_WORDS | NoColumn;

/** A row as a sheet's reader gives it: its line in the sheet, why it is refused if it is, and the
 * add it would be, set when the row holds. */
type SheetRow = {
  line: number;
  problems: unknown[];
  request: { code?: string | undefined; name: string } | null;
};
type RequestOf<Row extends SheetRow> = NonNullable<Row['request']>;

/** What became of a row: the record added, by the code it has, or the reason it was not. */
type RowResult = { kind: 'added'; code: string } | Extract<ImportResult, { kind: 'refused' }>;
type Answered<Row> = { row: Row; result: RowResult };

/** The most headings the line of columns not read names; the rest are counted. */
const UNREAD_NAMED = 10;

/** A row the system was busy on: it was not added, and may be sent again. */
const isBusy = ({ result }: Answered<unknown>) =>
  result.kind === 'refused' && result.reason === 'busy';

/** What an import says in the words of its own records. */
type ImportWords = {
  title: string;
  back: string;
  /** The name column's heading, over the rows the system was busy on. */
  name: string;
  noColumn: (reason: NoColumn) => string;
  add: (count: number) => string;
  failed: string;
  failedPart: string;
  doneTitle: string;
  doneAdded: (count: number) => string;
  doneTaken: (count: number) => string;
  doneInvalid: (count: number) => string;
  /** What is still to be done for the records added, where there is something. */
  doneNext?: string;
};

/** What the import of one kind of record is given: all that differs from another's. */
type ImportProps<Row extends SheetRow> = {
  page: PageProps;
  words: ImportWords;
  /** The list's address: the way back, and where the import ends. */
  listPath: string;
  /** Hands the person the empty file to fill in. */
  template: () => Promise<void>;
  /** The sheet's reader. */
  read: (sheet: Sheet) => ReadResult<Row>;
  /** A refused row's reason, in words. */
  reasonOf: (problem: Row['problems'][number]) => string;
  /** What the preview shows of a row, after what will become of it and its place in the file. */
  columns: { heading: string; cell: (row: Row) => ReactNode }[];
  /** The call: one result for each row sent, in the order sent. */
  send: (rows: RequestOf<Row>[]) => Promise<RowResult[]>;
  /** The list read anew, to look in after a call with no answer. */
  list: () => Promise<{ code: string; name?: string }[]>;
  /** The codes no row may be given: those the list held when the page opened. */
  taken: ReadonlySet<string>;
  /** The preview stands in a card (the staff's); without it the preview is bare. */
  framed?: boolean;
};

/**
 * Records from an Excel file, the one page every import is drawn by. The template is made in the
 * browser; the file is chosen, read in this browser alone, and every row is shown with the reason
 * for any that will not be added. Only then are the rows that hold sent, a call's worth at a time.
 * After a call with no answer the list is read again, and the rows it holds now count as added.
 */
export function ExcelImport<Row extends SheetRow>({
  page,
  words,
  listPath,
  template,
  read,
  reasonOf,
  columns,
  send,
  list,
  taken,
  framed,
}: ImportProps<Row>) {
  const { t } = useTranslation();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [unread, setUnread] = useState<string[]>([]);
  // The rows answered so far, each with its result: a call that fails does not take back the calls
  // answered before it, and a result is read against its own row, never against the file held now.
  // They are kept once a send has ended, not call by call as it runs.
  const [answered, setAnswered] = useState<Answered<Row>[]>([]);
  const save = useSave(page);
  /** What the call that failed says, null when none did: the step's own words, unless the list is full. */
  const failure =
    save.outcome &&
    failedWords(t, answered.length > 0 ? words.failedPart : words.failed, save.detail);
  const held = rows?.filter((row) => row.request !== null) ?? [];
  const rest = held.filter((row) => !answered.some((one) => one.row === row && !isBusy(one)));
  // The way back at the start of every step's title: the list's name drawn, its full words the link's name.
  const parent = useParentName(listPath);
  /* v8 ignore next -- every list an import returns to is a menu page with a name; the full words stand where one is not */
  const drawn = parent ?? words.back;
  const back = (
    <BackLink
      href={listPath}
      // Once the result is shown, the full words are the button's at the page's foot: a second link of the same name would be no help to a reader of the screen.
      label={answered.length > 0 ? undefined : words.back}
      // Leaving while the import is sent loses its result.
      onClick={(event) => {
        if (save.busy) event.preventDefault();
      }}
    >
      {drawn}
    </BackLink>
  );

  /** Sends the rows not answered yet and those the system was busy on, a call's worth at a time, keeping
   * each call's results: a row answered again has its last answer alone. */
  async function sendRest() {
    let results = answered;
    const keep = (news: Answered<Row>[]) => {
      const again = new Set(news.map(({ row }) => row));
      results = [...results.filter(({ row }) => !again.has(row)), ...news];
    };
    await save.run(async () => {
      for (let at = 0; at < rest.length; at += IMPORT_CALL_ROWS) {
        const part = rest.slice(at, at + IMPORT_CALL_ROWS);
        try {
          const reply = await send(part.map((row) => row.request!));
          keep(reply.map((result, i) => ({ row: part[i], result })));
        } catch (error) {
          // A call with no answer may have landed: the rows the list now holds are not offered again.
          if (!isRefused(error)) keep(await landed(part, results));
          throw error;
        }
      }
      return { kind: 'sent' as const };
    });
    setAnswered(results);
  }

  /** The rows of a call that the list holds now, read again: by the code the row gave, or, where
   * it gave none, a record of its name whose code was not held when the page opened. A record
   * answers one row: one already answered in an earlier call is left out, and one matched is taken out. */
  async function landed(part: Row[], before: Answered<Row>[]): Promise<Answered<Row>[]> {
    try {
      const earlier = new Set(
        before.flatMap(({ result }) => (result.kind === 'added' ? [result.code] : [])),
      );
      let pool = (await list()).filter((record) => !earlier.has(record.code));
      return part.flatMap((row) => {
        const { code, name } = row.request!;
        const record = pool.find((one) =>
          code === undefined ? one.name === name && !taken.has(one.code) : one.code === code,
        );
        if (!record) return [];
        pool = pool.filter((one) => one !== record);
        return [{ row, result: { kind: 'added' as const, code: record.code } }];
      });
    } catch {
      return [];
    }
  }

  if (answered.length > 0) {
    return (
      <Stack gap="lg">
        {back}
        <Done
          words={words}
          listPath={listPath}
          answered={answered}
          rest={rest.length}
          failure={failure}
          busy={save.busy}
          onRest={() => void sendRest()}
        />
      </Stack>
    );
  }

  const step = rows ? (
    <Preview
      words={words}
      reasonOf={reasonOf}
      columns={columns}
      rows={rows}
      unread={unread}
      held={held.length}
      busy={save.busy}
      onAnother={() => {
        setRows(null);
        save.clear();
      }}
      onAdd={() => void sendRest()}
    />
  ) : (
    <Choose
      words={words}
      template={template}
      read={read}
      onRows={(found, left) => {
        setRows(found);
        setUnread(left);
      }}
    />
  );
  return (
    <Stack gap="lg" data-open-form={rows ? true : undefined}>
      {back}
      <div>
        <PageHeader title={rows ? t('import.previewTitle') : words.title} />
      </div>
      {failure && <FormMessage kind="error">{failure}</FormMessage>}
      {!rows || framed ? <Panel>{step}</Panel> : step}
    </Stack>
  );
}

/** The first step: the template to fill in, and the file chosen and read. */
function Choose<Row extends SheetRow>({
  words,
  template,
  read,
  onRows,
}: Pick<ImportProps<Row>, 'words' | 'template' | 'read'> & {
  onRows: (rows: Row[], unread: string[]) => void;
}) {
  const { t } = useTranslation();
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState<FileProblem | null>(null);
  const [busy, setBusy] = useState(false);

  async function readFile(chosen: File) {
    setProblem(null);
    if (chosen.size > IMPORT_MAX_BYTES) return setProblem('too-big');
    setBusy(true);
    let sheet;
    try {
      sheet = await readFirstSheet(chosen);
    } catch (error) {
      setBusy(false);
      return setProblem(error instanceof NotUtf8Error ? 'not-utf8' : 'unreadable');
    }
    setBusy(false);
    const found = read(sheet);
    if (found.kind === 'failed') return setProblem(found.reason);
    onRows(found.rows, found.unread ?? []);
  }

  return (
    <Stack gap="lg">
      <Stack gap="xs" align="flex-start">
        <ActionButton meaning="other" onClick={() => void template()}>
          {t('import.template')}
        </ActionButton>
      </Stack>
      <FileInput
        accept=".xlsx,.csv"
        label={t('import.file')}
        fileInputProps={{ 'aria-label': t('import.file') }}
        placeholder={t('import.pickFile')}
        value={file}
        onChange={(chosen) => {
          setFile(chosen);
          setProblem(null);
        }}
      />
      {problem && (
        <FormMessage kind="error">
          {problem === 'no-code' || problem === 'no-name'
            ? words.noColumn(problem)
            : t(FILE_WORDS[problem])}
        </FormMessage>
      )}
      <ActionButton
        meaning="main"
        disabled={!file}
        busy={busy}
        onClick={() => void readFile(file!)}
      >
        {t('import.read')}
      </ActionButton>
    </Stack>
  );
}

/** The second step: every row read, with what will become of it, and the press that adds those that hold. */
function Preview<Row extends SheetRow>({
  words,
  reasonOf,
  columns,
  rows,
  unread,
  held,
  busy,
  onAnother,
  onAdd,
}: Pick<ImportProps<Row>, 'words' | 'reasonOf' | 'columns'> & {
  rows: Row[];
  /** The headings of the file's columns that are not read. */
  unread: string[];
  /** How many of the rows hold. */
  held: number;
  busy: boolean;
  onAnother: () => void;
  onAdd: () => void;
}) {
  const { t } = useTranslation();
  const more = unread.length - UNREAD_NAMED;
  return (
    <Stack gap="md">
      {unread.length > 0 && (
        <FormMessage kind="warning">
          {t('import.unread', {
            names: [
              unread.slice(0, UNREAD_NAMED).join(', '),
              ...(more > 0 ? [t('import.unreadMore', { count: more })] : []),
            ].join(' '),
          })}
        </FormMessage>
      )}
      <Text>{t('import.summary', { held, total: rows.length, refused: rows.length - held })}</Text>
      <DataTable
        label={t('import.summary', { held, total: rows.length, refused: rows.length - held })}
        columns={[
          { heading: t('import.colResult'), id: 'result' },
          { heading: t('import.colRow'), id: 'row' },
          ...columns.map(({ heading }, at) => ({ heading, id: `column-${at}` })),
        ]}
        rows={rows.map((row) => ({
          key: String(row.line),
          cells: [
            row.request ? (
              <Tag key="result" meaning="success">
                {t('import.willAdd')}
              </Tag>
            ) : (
              <Fragment key="result">
                {row.problems.map(reasonOf).map((reason) => (
                  <Text key={reason} c={TONES.danger}>
                    {reason}
                  </Text>
                ))}
              </Fragment>
            ),
            row.line,
            ...columns.map(({ cell }) => cell(row)),
          ],
        }))}
      />
      <ActionRow>
        <ActionButton meaning="other" disabled={busy} onClick={onAnother}>
          {t('import.another')}
        </ActionButton>
        <ActionButton meaning="main" disabled={held === 0} busy={busy} onClick={onAdd}>
          {words.add(held)}
        </ActionButton>
      </ActionRow>
    </Stack>
  );
}

/** The last step: how many rows were added, how many were not and why, and the rest to send when a call failed. */
function Done<Row extends SheetRow>({
  words,
  listPath,
  answered,
  rest,
  failure,
  busy,
  onRest,
}: Pick<ImportProps<Row>, 'words' | 'listPath'> & {
  answered: Answered<Row>[];
  /** How many rows that hold have no answer yet, or were answered busy. */
  rest: number;
  /** What the call that failed says; null when none did. */
  failure: string | null;
  busy: boolean;
  onRest: () => void;
}) {
  const { t } = useTranslation();
  const refused = (reason: 'taken' | 'invalid') =>
    answered.filter(({ result }) => result.kind === 'refused' && result.reason === reason);
  const added = answered.filter(({ result }) => result.kind === 'added').length;
  const taken = refused('taken').length;
  const invalid = refused('invalid').length;
  /** Every row the import did not add, as the file has them, with why. */
  const left = answered
    .flatMap(({ row, result }) =>
      result.kind === 'refused' ? [{ row, reason: result.reason }] : [],
    )
    .sort((a, b) => a.row.line - b.row.line);
  return (
    <Stack gap="lg">
      <PageHeader title={words.doneTitle} />
      <FormMessage kind="success">{words.doneAdded(added)}</FormMessage>
      {taken > 0 && <FormMessage kind="warning">{words.doneTaken(taken)}</FormMessage>}
      {invalid > 0 && <FormMessage kind="warning">{words.doneInvalid(invalid)}</FormMessage>}
      {left.length > 0 && (
        <Table>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>{t('import.colRow')}</Table.Th>
              <Table.Th>{words.name}</Table.Th>
              <Table.Th>{t('import.colResult')}</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {left.map(({ row, reason }) => (
              <Table.Tr key={row.line}>
                <Table.Td>{row.line}</Table.Td>
                <Table.Td>{row.request!.name}</Table.Td>
                <Table.Td>
                  <Text c={TONES.danger}>{t(WHY_WORDS[reason])}</Text>
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      )}
      {rest > 0 && failure && <FormMessage kind="error">{failure}</FormMessage>}
      {words.doneNext && <Text>{words.doneNext}</Text>}
      <ActionRow>
        {rest > 0 && (
          <ActionButton meaning="main" busy={busy} onClick={onRest}>
            {t('import.addRest', { count: rest })}
          </ActionButton>
        )}
        <ActionButton meaning={rest > 0 ? 'other' : 'main'} to={listPath}>
          {words.back}
        </ActionButton>
      </ActionRow>
    </Stack>
  );
}
