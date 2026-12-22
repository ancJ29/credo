import type {
  CustomField,
  Language,
  ListFieldsData,
  StoredCustomers,
  StoredProducts,
} from '@credo/shared';
import { type TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import type { Api } from '../../api';
import { COPIES } from '../../copies';
import { writeWorkbook } from '../../importFile';
import {
  cellsOf,
  type ColumnKey,
  headingOf,
  LISTS,
  type ListKind,
  type Problem,
  type ReadRow,
  readList,
  templateSheets,
} from '../../listSheet';
import { INVALID } from '../../ownTexts';
import { type PageProps, useLoad } from '../../page';
import { PhoneText } from '../../components/molecules/PhoneText';
import { ExcelImport } from '../../parts/ExcelImport';
import { PageShell } from '../../parts/PageShell';
import { PricesAsk } from '../../parts/PricesAsk';
import { saveAs } from '../../saveAs';

/** A list's records as their cells, read from the back end now, past the copy this browser keeps: the
 * page's own calls move the list. */
async function readCells(kind: ListKind, api: Api, language: Language) {
  // asked with no version held, a copy is answered whole
  const { data } = (await COPIES[kind].call(api, '')) as { data: StoredCustomers | StoredProducts };
  return cellsOf(kind, data, language);
}

/** The company's own fields of a list, read from the back end now, past the copy this browser keeps. */
async function readFields(kind: ListKind, api: Api): Promise<readonly CustomField[]> {
  const { data } = (await COPIES['list-fields'].call(api, '')) as { data: ListFieldsData };
  return data[kind];
}

/** A row's reason, in words. */
function reasonOf(problem: Problem, t: TFunction, language: Language) {
  switch (problem.kind) {
    case 'name':
      return t('lists.refusedName');
    case 'code-missing':
      return t('lists.refusedCodeMissing');
    case 'code-invalid':
      return t('lists.refusedCodeInvalid', { code: problem.code });
    case 'code-taken':
      return t('lists.refusedCodeTaken', { code: problem.code });
    case 'code-twice':
      return t('lists.refusedCodeTwice', { code: problem.code });
    case 'phone':
      return t('import.refusedPhone', { field: t('lists.columns.phone') });
    case 'unit':
      return t('lists.refusedUnit');
    case 'price':
      return t('lists.refusedPrice', { typed: problem.typed });
    case 'stocked':
      return t('lists.refusedStocked', { typed: problem.typed });
    case 'field':
      return t('import.refusedField', {
        field: problem.field.label[language],
        why: t(INVALID[problem.field.kind]),
      });
    case 'row':
      return t('lists.refusedRow');
  }
}

/** Customers or products from an Excel file, the root's: `ExcelImport` given the kind's entry of
 * `LISTS`. The codes taken are the list's and the own fields the company's, both read anew each time the page opens. */
export function ListImportPage({ kind, ...page }: PageProps & { kind: ListKind }) {
  const navigate = useNavigate();
  // A list that needs a price while the company requires one asks about prices first, once.
  if (page.choosePrices && LISTS[kind].withoutPrices.length > 0) {
    return <PricesAsk onChoose={page.choosePrices} onClose={() => void navigate(`/${kind}`)} />;
  }
  return <ListImport kind={kind} {...page} />;
}

function ListImport({ kind, ...page }: PageProps & { kind: ListKind }) {
  const { api } = page;
  const pricesRequired = page.pricesRequired !== false;
  const stockKept = page.stockKept !== false;
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const loaded = useLoad(
    ['list-codes', kind, language],
    async () => ({
      taken: new Set((await readCells(kind, api, language)).map((row) => row.code)),
      fields: await readFields(kind, api),
    }),
    page,
    // read anew at each opening: a field added since the last visit is in the template at once
    { fresh: true },
  );
  if (!loaded.data) {
    return (
      <PageShell
        title={t(`lists.${kind}.importTitle`)}
        status={loaded.status}
        onRetry={loaded.reload}
      >
        {null}
      </PageShell>
    );
  }
  const { taken, fields } = loaded.data;
  return (
    <ExcelImport<ReadRow>
      page={page}
      words={{
        title: t(`lists.${kind}.importTitle`),
        back: t(`lists.${kind}.toList`),
        name: headingOf('name', language),
        noColumn: (reason) =>
          t('lists.noColumn', {
            name: headingOf(reason === 'no-code' ? 'code' : 'name', language),
          }),
        add: (count) => t(`lists.${kind}.add`, { count }),
        failed: t('lists.failed'),
        failedPart: t('lists.failedPart'),
        doneTitle: t(`lists.${kind}.doneTitle`),
        doneAdded: (count) => t(`lists.${kind}.doneAdded`, { count }),
        doneTaken: (count) => t('lists.doneTaken', { count }),
        doneInvalid: (count) => t('lists.doneInvalid', { count }),
      }}
      listPath={`/${kind}`}
      template={async () =>
        saveAs(
          await writeWorkbook(templateSheets(kind, language, fields, pricesRequired, stockKept)),
          `${kind}-${language}.xlsx`,
        )
      }
      read={(sheet) => readList(kind, sheet, taken, fields, language, pricesRequired)}
      reasonOf={(problem) => reasonOf(problem, t, language)}
      columns={(['code', 'name', ...LISTS[kind].preview] as readonly ColumnKey[])
        .filter((key) => stockKept || key !== 'stocked')
        .map((key) => ({
          heading: headingOf(key, language),
          cell: (row) =>
            key === 'stocked' && row.stocked !== null ? (
              t(row.stocked ? 'lists.yes' : 'lists.no')
            ) : key === 'phone' ? (
              // A phone is read as everywhere else, `0901-000-001` (the reader gives every column's cell, empty where the file lacks it).
              <PhoneText phone={row.cells.phone as string} />
            ) : (
              row.cells[key]
            ),
        }))}
      send={async (rows) =>
        (await LISTS[kind].send(api, rows)).results.map((result) =>
          result.kind === 'added' ? { kind: 'added', code: result.record.code } : result,
        )
      }
      list={() => readCells(kind, api, language)}
      taken={taken}
    />
  );
}
