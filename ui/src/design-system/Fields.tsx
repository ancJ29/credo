import {
  ColorInput,
  FileInput,
  Group,
  MultiSelect,
  NumberInput,
  Select,
  Stack,
  Textarea,
  TextInput,
} from '@mantine/core';
import { PasswordBox } from '../components/atoms/PasswordBox';
import { IconSearch } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Fold } from '../components/atoms/Fold';
import { PALETTES } from './palettes';
import { SAMPLES, useLanguage } from './samples';

/** One kind of field, drawn three ways under its label: with a hint, with an error, and read-only. */
function threeWays(
  draw: (extra: Record<string, unknown>) => ReactNode,
  hint: string,
  error: string,
) {
  return (
    <Stack w={394} maw="100%">
      {draw({ description: hint })}
      {draw({ error })}
      {draw({ readOnly: true })}
    </Stack>
  );
}

/** The seven kinds of field, worded by the dictionary where a screen says it, and the staff list's filter bar. */
export const FieldStates: { name: string; node: ReactNode }[] = [
  { name: 'Text', node: <TextField /> },
  { name: 'Password', node: <PasswordField /> },
  { name: 'Number', node: <NumberField /> },
  { name: 'Long text', node: <LongTextField /> },
  { name: 'Drop-down', node: <DropDownField /> },
  { name: 'Searchable drop-down', node: <SearchableField /> },
  { name: 'Multi-select', node: <MultiField /> },
  { name: 'File', node: <FileField /> },
  { name: 'Colour', node: <ColourField /> },
  { name: 'Filter bar', node: <FilterBar /> },
  { name: 'Filters folded', node: <FilterFold /> },
];

/** A text field: the staff code, its rule as the hint and its refusal as the error. */
function TextField() {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  return threeWays(
    (extra) => <TextInput label={t('addPerson.code')} defaultValue={words.codeValue} {...extra} />,
    words.codeHint,
    t('addPerson.codeInvalid'),
  );
}

/** A password field, with the sign-in's label and its refusal. */
function PasswordField() {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  return threeWays(
    (extra) => (
      <PasswordBox label={t('auth.password')} defaultValue={words.secretValue} {...extra} />
    ),
    words.passwordHint,
    t('auth.refused'),
  );
}

/** A number field: a product's price, its rule as the hint and its refusal as the error. */
function NumberField() {
  const { t } = useTranslation();
  return threeWays(
    (extra) => <NumberInput label={t('lists.columns.price')} defaultValue={150000} {...extra} />,
    t('lists.write.price'),
    t('lists.products.priceInvalid'),
  );
}

/** A long text field: a product's note. */
function LongTextField() {
  const { t } = useTranslation();
  return threeWays(
    (extra) => <Textarea label={t('lists.columns.note')} {...extra} />,
    t('import.writeNote'),
    t('lists.tooLong'),
  );
}

/** A drop-down: a person's department, one of a short list. */
function DropDownField() {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  return threeWays(
    (extra) => (
      <Select
        label={t('addPerson.department')}
        data={[t('staff.noDepartment'), words.departmentValue]}
        defaultValue={t('staff.noDepartment')}
        {...extra}
      />
    ),
    words.departmentHint,
    words.departmentError,
  );
}

/** A drop-down of the company's own values, which a search narrows: the departments. */
function SearchableField() {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  return (
    <Stack w={394} maw="100%">
      <Select
        label={t('addPerson.department')}
        searchable
        data={[t('staff.noDepartment'), words.departmentValue]}
        defaultValue={words.departmentValue}
      />
    </Stack>
  );
}

/** A drop-down that takes several values: a list's departments to show. */
function MultiField() {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  return (
    <Stack w={394} maw="100%">
      <MultiSelect
        label={t('staff.filterDepartment')}
        data={[t('staff.noDepartment'), words.departmentValue]}
        defaultValue={[words.departmentValue]}
      />
    </Stack>
  );
}

/** A file field: the import's spreadsheet, its format as the hint and its refusal as the error. */
function FileField() {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  return threeWays(
    // Mantine's file field has no read-only look of its own: a field nobody may change is its disabled one.
    ({ readOnly, ...extra }) => (
      <FileInput
        accept=".xlsx,.csv"
        label={t('import.file')}
        fileInputProps={{ 'aria-label': t('import.file') }}
        placeholder={t('import.pickFile')}
        disabled={readOnly === true}
        {...extra}
      />
    ),
    words.fileHint,
    t('import.unreadable'),
  );
}

/** A colour field: the settings page's brand colour, a palette's shade as its value, its rule as the hint and its refusal as the error. */
function ColourField() {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  return threeWays(
    (extra) => (
      <ColorInput
        label={t('settings.colourBrand')}
        format="hex"
        withEyeDropper={false}
        defaultValue={PALETTES[0].shades[7]}
        {...extra}
      />
    ),
    words.colourHint,
    words.colourError,
  );
}

/** The staff list's filter bar: the search and its three drop-downs, in the list's own words. */
export function FilterBar() {
  const { t } = useTranslation();
  return (
    <Group align="flex-end" w={760} maw="100%">
      <TextInput
        label={t('staff.search')}
        leftSection={<IconSearch size={16} />}
        placeholder={t('staff.searchPlaceholder')}
        w={240}
      />
      <Select
        label={t('staff.status')}
        data={[t('staff.statusActive'), t('staff.statusInactive'), t('staff.statusAll')]}
        defaultValue={t('staff.statusActive')}
        w={155}
      />
      <Select
        label={t('staff.filterDepartment')}
        data={[t('staff.filterAllDepartments')]}
        defaultValue={t('staff.filterAllDepartments')}
        w={155}
      />
      <Select
        label={t('staff.filterPosition')}
        data={[t('staff.filterAllPositions')]}
        defaultValue={t('staff.filterAllPositions')}
        w={155}
      />
    </Group>
  );
}

/** The staff list's filters on a phone: the search, and under it one folded row, "Filters", that says how many are set and opens the selects. */
function FilterFold() {
  const { t } = useTranslation();
  return (
    <Stack gap="xs" w={394} maw="100%">
      <TextInput
        aria-label={t('staff.search')}
        leftSection={<IconSearch size={16} />}
        placeholder={t('staff.searchPlaceholder')}
      />
      <Fold title={t('staff.filters')} line={t('staff.filtersSet', { count: 2 })}>
        <Stack>
          <Select
            label={t('staff.status')}
            data={[t('staff.statusActive')]}
            defaultValue={t('staff.statusActive')}
          />
          <Select
            label={t('staff.filterDepartment')}
            data={[t('staff.filterAllDepartments')]}
            defaultValue={t('staff.filterAllDepartments')}
          />
          <Select
            label={t('staff.filterPosition')}
            data={[t('staff.filterAllPositions')]}
            defaultValue={t('staff.filterAllPositions')}
          />
        </Stack>
      </Fold>
    </Stack>
  );
}
