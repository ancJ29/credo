import {
  type CustomField,
  customFieldsSchema,
  type FieldKind,
  fieldKeyIsReserved,
  fieldKeyIsValid,
  FIELD_KINDS,
  PICKED_FIELDS_MAX,
} from '@credo/shared';
import {
  Box,
  Checkbox,
  Divider,
  Group,
  Input,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
} from '@mantine/core';
import { Fragment, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { OpenableRow } from '../components/molecules/OpenableRow';
import { RowList } from '../components/organisms/RowList';
import { WEIGHTS } from '../design-system/tokens';
import { DeleteButton } from './DeleteButton';
import { optionValueFor } from '../optionValue';
import { PickBox } from './PickBox';

/** An option being edited; its `value` is empty until it is saved, and then it is the one the records hold. */
type OptionDraft = { key: number; value: string; vi: string; en: string };

/** One of the company's own fields being edited; `fixed` once it was saved, since its key is. */
export type OwnDraft = {
  key: number;
  fixed: boolean;
  id: string;
  vi: string;
  en: string;
  kind: CustomField['kind'];
  inList: boolean;
  /** An order's field read on its delivery notes too. */
  onNote: boolean;
  /** A product's field whose values are picked on an order's line. */
  pickedOnOrder: boolean;
  options: OptionDraft[];
  /** The values of saved options removed in this edit: not given again to a new option, since a record may hold one. */
  gone: string[];
};

/** The drafts a list of saved own fields starts from; `key` numbers the rows and their options from 0. */
export function ownDraftsOf(customFields: readonly CustomField[]): OwnDraft[] {
  let key = 0;
  return customFields.map((field) => ({
    key: key++,
    fixed: true,
    id: field.key,
    vi: field.label.vi,
    en: field.label.en,
    kind: field.kind,
    inList: field.inList,
    onNote: field.onNote === true,
    pickedOnOrder: field.pickedOnOrder === true,
    gone: [],
    options: field.options.map((option) => ({
      key: key++,
      value: option.value,
      vi: option.label.vi,
      en: option.label.en,
    })),
  }));
}

/** Whether two names are one, by case and the spaces round them. */
const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Whether a new option's name is another's of the same field: two that a person could not tell apart. */
const optionTwice = (field: OwnDraft, option: OptionDraft) =>
  hasOptions(field.kind) &&
  option.vi.trim() !== '' &&
  field.options.some(
    (other) =>
      other !== option &&
      (option.value.trim() === '' || other.value.trim() === '') &&
      sameName(other.vi, option.vi),
  );

/** Whether a new field's code is one the app keeps for itself. */
const keyTaken = (field: OwnDraft) => !field.fixed && fieldKeyIsReserved(field.id.trim());

/** What a list of drafts saves as, as the BFF would take it, or a refusal. A saved option keeps its value; a new one is given one from its Vietnamese name, different from the field's others and from those removed in this edit. Two options of one field with the same Vietnamese name, a new one among them, are refused as a wrong name is. */
export function ownFieldsFrom(own: readonly OwnDraft[]) {
  const twice = own.some(
    (field) =>
      hasOptions(field.kind) &&
      field.options.some(
        (option) =>
          option.value.trim() === '' &&
          field.options.some((other) => other !== option && sameName(other.vi, option.vi)),
      ),
  );
  const parsed = customFieldsSchema.safeParse(
    own.map((field) => {
      const taken = new Set([
        ...field.gone,
        ...field.options.map((option) => option.value.trim()).filter((value) => value !== ''),
      ]);
      return {
        key: field.id.trim(),
        label: { vi: field.vi.trim(), en: field.en.trim() },
        kind: field.kind,
        options: hasOptions(field.kind)
          ? field.options.map((option) => {
              const value = option.value.trim() || optionValueFor(option.vi, taken);
              taken.add(value);
              return {
                value,
                label: { vi: option.vi.trim(), en: option.en.trim() },
              };
            })
          : [],
        inList: field.inList,
        ...(field.onNote ? { onNote: true as const } : {}),
        ...(isPicked(field) ? { pickedOnOrder: true as const } : {}),
      };
    }),
  );
  return twice ? ({ success: false } as const) : parsed;
}

/** What keeps a field from being saved, box by box, as the words drawn under each; `options` is a choice with none. */
function faultsOf(field: OwnDraft, all: readonly OwnDraft[]) {
  const id = field.id.trim();
  const key = field.fixed
    ? undefined
    : id === ''
      ? ('setup.ownKeyMissing' as const)
      : keyTaken(field)
        ? ('setup.ownKeyTaken' as const)
        : !fieldKeyIsValid(id)
          ? ('setup.ownKeyBad' as const)
          : all.some((other) => other !== field && other.id.trim() === id)
            ? ('setup.ownKeyTwice' as const)
            : undefined;
  const options = hasOptions(field.kind) && field.options.length === 0;
  const wrong =
    key !== undefined ||
    field.vi.trim() === '' ||
    field.en.trim() === '' ||
    options ||
    (hasOptions(field.kind) &&
      field.options.some(
        (option) =>
          option.vi.trim() === '' || option.en.trim() === '' || optionTwice(field, option),
      ));
  return { key, options, wrong };
}

/** Whether some box says why the drafts would not be taken: the page then has nothing more to say. */
export const ownSaidByBoxes = (own: readonly OwnDraft[]) =>
  own.some((field) => faultsOf(field, own).wrong);

type InputsProps = {
  field: OwnDraft;
  /** A save was refused: each wrong box says what is wrong. */
  refused: boolean;
  faults: ReturnType<typeof faultsOf>;
  /** The kinds the company may pick from. */
  kinds: readonly FieldKind[];
  onChange: (next: Partial<OwnDraft>) => void;
  nextKey: () => number;
  /** The tick "picked on orders", where the caller offers it; `full` once two other fields hold it. */
  picking?: { full: boolean } | undefined;
};

/** The word of each own field's kind. */
export const KIND_WORDS = {
  text: 'setup.ownKindText',
  number: 'setup.ownKindNumber',
  date: 'setup.ownKindDate',
  choice: 'setup.ownKindChoice',
  choices: 'setup.ownKindChoices',
  words: 'setup.ownKindWords',
} as const;

/** Whether a kind holds options the company lists. */
const hasOptions = (kind: FieldKind) => kind === 'choice' || kind === 'choices';

/** Whether a kind holds many values: the two that may be picked on an order. */
const manyValues = (kind: FieldKind) => kind === 'choices' || kind === 'words';

/** Whether a field is ticked and still of a kind that may be. */
const isPicked = (field: OwnDraft) => field.pickedOnOrder && manyValues(field.kind);

/** The word that names a kind of own field. */
const kindWord = (kind: CustomField['kind']) => KIND_WORDS[kind];

/** The inputs of one of the company's own fields: its key (fixed once saved), its names in both languages, its kind, and for a choice its options. */
function OwnFieldInputs({
  field,
  refused,
  faults,
  kinds,
  onChange: changeField,
  nextKey,
  picking,
}: InputsProps) {
  const { t } = useTranslation();
  const nameless = (name: string) =>
    refused && name.trim() === '' ? t('setup.ownNameMissing') : undefined;
  return (
    <Stack gap="sm">
      <TextInput
        label={t('setup.ownKey')}
        required
        disabled={field.fixed}
        // a code the app keeps for itself is said at once, the rest once a save is refused
        error={faults.key !== undefined && (refused || keyTaken(field)) ? t(faults.key) : undefined}
        value={field.id}
        onChange={(event) => changeField({ id: event.currentTarget.value })}
      />
      <TextInput
        label={t('setup.ownNameVi')}
        required
        value={field.vi}
        error={nameless(field.vi)}
        onChange={(event) => changeField({ vi: event.currentTarget.value })}
      />
      <TextInput
        label={t('setup.ownNameEn')}
        required
        value={field.en}
        error={nameless(field.en)}
        onChange={(event) => changeField({ en: event.currentTarget.value })}
      />
      <PickBox
        label={t('setup.ownKind')}
        value={field.kind}
        // records hold the options' codes, so a saved field keeps its kind, as it keeps its code
        disabled={field.fixed}
        onChange={(value) => changeField({ kind: value as OwnDraft['kind'] })}
        data={kinds.map((kind) => ({ value: kind, label: t(KIND_WORDS[kind]) }))}
      />
      {hasOptions(field.kind) && (
        <Stack gap="xs" role="group" aria-label={`${t('setup.ownOptions')}: ${field.id}`}>
          <Text size="sm" fw={WEIGHTS.label}>
            {t('setup.ownOptions')}
          </Text>
          {refused && faults.options && <Input.Error>{t('setup.ownOptionNone')}</Input.Error>}
          {field.options.map((option, at) => {
            const changeOption = (next: Partial<OptionDraft>) =>
              changeField({
                options: field.options.map((other) =>
                  other.key === option.key ? { ...other, ...next } : other,
                ),
              });
            return (
              <Fragment key={option.key}>
                {at > 0 && <Divider />}
                <Group
                  gap="xs"
                  wrap="nowrap"
                  role="group"
                  aria-label={`${t('setup.ownOption')}: ${option.vi || option.value}`}
                >
                  <SimpleGrid cols={2} spacing="xs" style={{ flex: 1, minWidth: 0 }}>
                    <TextInput
                      label={t('setup.ownOptionVi')}
                      value={option.vi}
                      error={
                        optionTwice(field, option) ? t('setup.ownOptionTwice') : nameless(option.vi)
                      }
                      onChange={(event) => changeOption({ vi: event.currentTarget.value })}
                    />
                    <TextInput
                      label={t('setup.ownOptionEn')}
                      value={option.en}
                      error={nameless(option.en)}
                      onChange={(event) => changeOption({ en: event.currentTarget.value })}
                    />
                  </SimpleGrid>
                  <DeleteButton
                    name={option.vi || option.value || t('setup.ownOption')}
                    label={`${t('setup.ownOptionRemove')} ${option.vi || option.value}`}
                    word={t('setup.ownOptionRemove')}
                    icon
                    unsaved={option.value === ''}
                    onDelete={() =>
                      changeField({
                        options: field.options.filter((other) => other.key !== option.key),
                        gone: option.value === '' ? field.gone : [...field.gone, option.value],
                      })
                    }
                  />
                </Group>
              </Fragment>
            );
          })}
          <ActionButton
            meaning="other"
            onClick={() =>
              changeField({
                options: [...field.options, { key: nextKey(), value: '', vi: '', en: '' }],
              })
            }
          >
            {t('setup.ownOptionAdd')}
          </ActionButton>
        </Stack>
      )}
      {picking && manyValues(field.kind) && (
        <Checkbox
          label={t('setup.ownPicked')}
          description={picking.full ? t('setup.ownPickedMost') : undefined}
          checked={field.pickedOnOrder}
          disabled={picking.full}
          onChange={(event) => changeField({ pickedOnOrder: event.currentTarget.checked })}
        />
      )}
    </Stack>
  );
}

/** The tick each row may hold, by what it sets: its words and the name a screen reader says. */
const TICKS = {
  inList: { words: 'setup.ownInList', label: 'setup.ownInList' },
  onNote: { words: 'setup.ownOnNote', label: 'setup.ownOnNoteLabel' },
} as const;

/** The rows of a company's own fields, as Settings draws them for a list, a kind of transaction and the staff: each its name,
 * its kind and a tick on the row (`tick`: "Show in list", an order's "on the note", or none), its inputs and a remove when it is open, and an add at
 * the foot. Nothing is saved here: the drafts are the page's, and `nextKey` numbers a new row and each
 * of its options. */
export function OwnFieldsEditor({
  fields,
  onChange,
  nextKey,
  open,
  onOpen,
  kinds = FIELD_KINDS,
  tick = 'inList',
  refused = false,
  picking = false,
}: {
  /** A product's fields: a field of many values may be ticked "picked on orders", two at most. */
  picking?: boolean;
  /** A save was refused: the first wrong row opens and each wrong box says what is wrong. A count of refused
   * presses does so again each time it rises. */
  refused?: boolean | number;
  fields: readonly OwnDraft[];
  /** The kinds a field may be: a list's six by default, the staff's four where it says so. */
  kinds?: readonly FieldKind[];
  tick?: keyof typeof TICKS | 'none';
  onChange: (next: OwnDraft[]) => void;
  nextKey: () => number;
  /** The row that is open, as `own:<key>`, or none. */
  open: string | null;
  onOpen: (row: string | null) => void;
}) {
  const { t } = useTranslation();
  const change = (key: number, next: Partial<OwnDraft>) =>
    onChange(fields.map((field) => (field.key === key ? { ...field, ...next } : field)));
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!refused) return;
    const first = fields.find((field) => faultsOf(field, fields).wrong);
    if (!first) return;
    onOpen(`own:${first.key}`);
    // the focus brings the first wrong box into view
    window.setTimeout(
      () => box.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      0,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once a refusal, not at each letter typed after it
  }, [refused]);
  return (
    <Box ref={box}>
      <RowList
        rows={fields.map((field) => {
          const row = `own:${field.key}`;
          const name = field.vi || field.id || t('setup.newField');
          return (
            <OpenableRow
              key={field.key}
              name={name}
              mark={t(kindWord(field.kind))}
              tick={
                tick === 'none'
                  ? undefined
                  : {
                      label: `${t(TICKS[tick].label)}: ${name}`,
                      words: t(TICKS[tick].words),
                      checked: field[tick],
                      onChange: (checked) => change(field.key, { [tick]: checked }),
                    }
              }
              open={open === row}
              onToggle={() => onOpen(open === row ? null : row)}
              openLabel={t('setup.edit', { name })}
            >
              <Stack gap="sm">
                <OwnFieldInputs
                  field={field}
                  refused={Boolean(refused)}
                  faults={faultsOf(field, fields)}
                  kinds={kinds}
                  onChange={(next) => change(field.key, next)}
                  nextKey={nextKey}
                  picking={
                    picking
                      ? {
                          full:
                            !field.pickedOnOrder &&
                            fields.filter(isPicked).length >= PICKED_FIELDS_MAX,
                        }
                      : undefined
                  }
                />
                <DeleteButton
                  name={name}
                  plain={!field.fixed}
                  unsaved={!field.fixed}
                  label={`${t('setup.remove')} ${field.id || t('setup.newField')}`}
                  onDelete={() => onChange(fields.filter((other) => other.key !== field.key))}
                />
              </Stack>
            </OpenableRow>
          );
        })}
        addLabel={t('setup.ownAdd')}
        onAdd={() => {
          const key = nextKey();
          onChange([
            ...fields,
            {
              key,
              fixed: false,
              id: '',
              vi: '',
              en: '',
              kind: 'text',
              inList: false,
              onNote: false,
              pickedOnOrder: false,
              options: [],
              gone: [],
            },
          ]);
          onOpen(`own:${key}`);
        }}
        empty={t('setup.emptyFields')}
      />
    </Box>
  );
}
