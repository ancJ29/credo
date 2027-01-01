import {
  Group,
  type InputBaseProps,
  MultiSelect,
  type MultiSelectProps,
  Pill,
  Select,
  type SelectProps,
} from '@mantine/core';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { usePhone } from '../usePhone';
import { BoxPress } from './BoxPress';
import { PickSheet } from './PickSheet';

/** `phone`: the search finds the choice by it too, and no row shows it. */
type Choice = { value: string; label: string; phone?: string | undefined };

/** A phone's box of a list: whether its sheet is open, and the box the focus goes back to as it closes. */
export function useSheetBox() {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLButtonElement>(null);
  return {
    open,
    box,
    show: () => setOpen(true),
    close: () => {
      setOpen(false);
      box.current?.focus({ preventScroll: true });
    },
  };
}

type OneProps = Omit<SelectProps, 'data' | 'label'> & {
  data: Choice[];
  label?: string;
  /** The sheet's title where the box is named by another element (`aria-labelledby`). */
  sheetTitle?: string | undefined;
};

function PressedPickBox({
  data,
  value,
  onChange,
  disabled,
  readOnly,
  placeholder,
  sheetTitle,
  searchable: _searchable,
  allowDeselect: _allowDeselect,
  comboboxProps: _comboboxProps,
  ...rest
}: OneProps) {
  const { t } = useTranslation();
  const sheet = useSheetBox();
  const chosen = data.find((one) => one.value === value);
  // The caller's markup-only props are an input's, which the press takes as they are.
  const input = rest as unknown as InputBaseProps & { 'aria-label'?: string };
  return (
    <>
      <BoxPress
        {...input}
        picks
        boxRef={sheet.box}
        disabled={disabled}
        readOnly={readOnly}
        shown={chosen?.label ?? ''}
        placeholder={placeholder}
        clearLabel={t('parts.unpick')}
        onOpen={sheet.show}
      />
      {sheet.open && (
        <PickSheet
          title={String(sheetTitle ?? rest.label ?? input['aria-label'])}
          rows={data}
          chosen={chosen ? chosen.value : []}
          none={t('common.nothingFound')}
          onClose={sheet.close}
          onPick={(next) => {
            sheet.close();
            const option = data.find((one) => one.value === next)!;
            if (next !== value) onChange?.(next, option);
          }}
        />
      )}
    </>
  );
}

/** The app's box of one choice from a list: from 768 Mantine's `Select`, given what this is given; on a phone a press that opens the sheet, where a press on a row is the whole answer. */
export function PickBox(props: OneProps) {
  const phone = usePhone();
  const { sheetTitle: _sheetTitle, ...select } = props;
  return phone ? <PressedPickBox {...props} /> : <Select {...select} />;
}

/** A filter drawer's long list, as its `selectBox`. */
export function DrawerPick({
  labelledBy,
  title,
  choices,
  value,
  onChange,
}: {
  labelledBy: string;
  title: string;
  choices: Choice[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <PickBox
      aria-labelledby={labelledBy}
      sheetTitle={title}
      searchable
      allowDeselect={false}
      data={choices}
      value={value}
      onChange={(next) => onChange(next as string)}
    />
  );
}

type SeveralProps = Omit<MultiSelectProps, 'data' | 'label'> & { data: Choice[]; label: string };

function PressedPicksBox({
  data,
  value = [],
  onChange,
  disabled,
  readOnly,
  placeholder,
  searchable: _searchable,
  ...rest
}: SeveralProps) {
  const { t } = useTranslation();
  const sheet = useSheetBox();
  // The ticks while the sheet is open: nothing is sent until "Xong".
  const [ticked, setTicked] = useState<string[]>([]);
  const names = new Map(data.map((one) => [one.value, one.label]));
  const input = rest as unknown as InputBaseProps;
  return (
    <>
      <BoxPress
        {...input}
        picks
        boxRef={sheet.box}
        disabled={disabled}
        readOnly={readOnly}
        shown={
          value.length === 0 ? (
            ''
          ) : (
            <Group component="span" gap="xs">
              {value.map((one) => (
                <Pill key={one}>{names.get(one)}</Pill>
              ))}
            </Group>
          )
        }
        placeholder={placeholder}
        clearLabel={t('parts.unpick')}
        onOpen={() => {
          setTicked(value);
          sheet.show();
        }}
      />
      {sheet.open && (
        <PickSheet
          title={rest.label}
          rows={data}
          chosen={ticked}
          multi
          none={t('common.nothingFound')}
          onClose={sheet.close}
          onPick={(one) =>
            setTicked(
              ticked.includes(one) ? ticked.filter((other) => other !== one) : [...ticked, one],
            )
          }
          foot={() => (
            <ActionButton
              meaning="main"
              wide
              onClick={() => {
                sheet.close();
                onChange?.(ticked);
              }}
            >
              {t('parts.done')}
            </ActionButton>
          )}
        />
      )}
    </>
  );
}

/** The app's box of several choices: from 768 Mantine's `MultiSelect`; on a phone a press that opens the sheet's ticks, sent at "Xong" alone. */
export function PicksBox(props: SeveralProps) {
  return usePhone() ? <PressedPicksBox {...props} /> : <MultiSelect {...props} />;
}
