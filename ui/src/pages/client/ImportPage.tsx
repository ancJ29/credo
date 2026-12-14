import {
  type Language,
  normaliseEmployeeCode,
  type StaffCopy,
  type StaffSetup,
} from '@credo/shared';
import { type TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { UnitWords } from '../../components/atoms/UnitWords';
import { columnsOf, headingOf, type Problem, type ReadRow, readStaff } from '../../importSheet';
import type { Api } from '../../api';
import { plain } from '../../ownColumns';
import { INVALID } from '../../ownTexts';
import { type PageProps, useLoad } from '../../page';
import { ExcelImport } from '../../parts/ExcelImport';
import { PageShell } from '../../parts/PageShell';
import { holdsUnits } from '../../staffNames';
import { saveStaffTemplate } from '../../staffTemplate';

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

/** The setup and every person as they stand now, read whole whatever this device holds. */
async function wholeStaff(api: Api) {
  const { data } = (await api.staffCopy('')) as Extract<StaffCopy, { changed: true }>;
  return { setup: data.setup, people: data.people.map(({ employee }) => employee) };
}

/** The root's sign-in name, which the BFF's root record holds. */
const ROOT_CODE = 'root';

/** Staff from an Excel file, the root's: `ExcelImport` given the staff's columns, made from what the
 * company keeps, and their call, which adds each row without a sign-in. */
export function ImportPage(page: PageProps) {
  const { api } = page;
  const { t } = useTranslation();
  const loaded = useLoad(
    ['import-staff'],
    async () => {
      const { setup, people } = await wholeStaff(api);
      // The root's own sign-in name is a code no one may be given, though no person holds it. It is a name
      // of its own, never the signed-in user's: the owner's name is her person's.
      const codes = [...people.map((person) => person.code), normaliseEmployeeCode(ROOT_CODE)];
      return { setup, taken: new Set(codes) };
    },
    page,
  );
  if (loaded.data) return <StaffImport page={page} {...loaded.data} />;
  return (
    <PageShell title={t('import.title')} status={loaded.status} onRetry={loaded.reload}>
      {null}
    </PageShell>
  );
}

/** The import once the staff setup and the codes taken are read. */
function StaffImport({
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
  // A department the setup holds is drawn in its slot's colour; a name it does not hold has none (such a row is refused).
  const slotOf = (name: string) =>
    setup.departments.find((unit) => plain(unit.name) === plain(name))?.colourSlot;
  const units = {
    heading: t('staff.colDepartmentPosition'),
    cell: (row: ReadRow) => (
      <UnitWords
        department={row.department || null}
        slot={row.department ? slotOf(row.department) : undefined}
        position={row.position}
        noneHidden={setup.departments.length === 0}
      />
    ),
  };
  return (
    <ExcelImport<ReadRow>
      page={page}
      words={{
        title: t('import.title'),
        intro: t('import.intro'),
        back: t('staff.back'),
        name: t('staff.colName'),
        noColumn: () => t('import.noName', { name: headingOf(columnsOf(setup)[0], language) }),
        add: (count) => t('import.add', { count }),
        failed: t('import.failed'),
        failedPart: t('import.failedPart'),
        doneTitle: t('import.doneTitle'),
        doneAdded: (count) => t('import.doneAdded', { count }),
        doneTaken: (count) => t('import.doneRefused', { count }),
        doneInvalid: (count) => t('import.doneInvalid', { count }),
        doneNext: t('import.doneSignIn'),
      }}
      listPath="/staff"
      template={() => saveStaffTemplate(setup, language)}
      read={(sheet) => readStaff(sheet, setup, taken, language)}
      reasonOf={(problem) => reasonOf(problem, t, language)}
      columns={[
        { heading: t('staff.colName'), cell: (row) => row.name },
        {
          heading: t('staff.colCode'),
          cell: (row) => row.code || (row.request ? t('import.numbered') : ''),
        },
        ...(holdsUnits(setup) ? [units] : []),
      ]}
      send={async (rows) =>
        (await api.importEmployees(rows)).results.map((result) =>
          result.kind === 'added' ? { kind: 'added', code: result.employee.code } : result,
        )
      }
      list={async () => (await wholeStaff(api)).people}
      taken={taken}
      framed
    />
  );
}
