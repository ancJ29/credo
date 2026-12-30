import { Group, Input, Stack, TextInput, VisuallyHidden } from '@mantine/core';
import { IconMinus, IconPlus } from '@tabler/icons-react';
import { type ReactNode, type Ref, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { IconAction } from '../components/atoms/IconAction';
import { ICON_SIZES, PRESS_QUERY, WIDTHS } from '../design-system/tokens';
import { plainNumberOf, quantityOf, steppedQuantity, type TypedQuantity } from '../number';
import { useMatches } from '../useMatches';
import { usePhone } from '../usePhone';
import classes from './QuantityBox.module.css';

/** The order form's quantity line: minus, the box, plus and the line's own press (`act`), after what names the line
 * (`before`), which a narrow screen puts on a row of its own. The box is text, since a quantity may hold a part (2,5),
 * with the phone's number keys and the mark; the text is the person's own, and the form writes it anew only as the box
 * is left. Under the whole line, moving nothing above it: `bad`'s words, that the text is no quantity, else the
 * company's ready numbers (`picks`), from a tablet's width under the box alone where `before` shares its line and
 * `end` is not asked, where `picksShown` and the text is a quantity or empty; a press of one replaces
 * what the box holds. No press puts the focus in the box. `onUse` is told the box or press a person used. `namedBy` is
 * the id of what names the line: the box's label is then not drawn and the box is named by both. */
export function QuantityBox({
  text,
  onText,
  onLeave,
  onEnter,
  onUse,
  bad,
  inputRef,
  before,
  act,
  picks = [],
  picksShown = true,
  end,
  namedBy,
  alone,
}: {
  text: string;
  onText: (text: string) => void;
  onLeave: () => void;
  onEnter: () => void;
  onUse?: (from: Element) => void;
  bad: boolean;
  inputRef?: Ref<HTMLInputElement>;
  before?: ReactNode;
  act?: ReactNode;
  picks?: readonly number[] | undefined;
  picksShown?: boolean;
  /** From a tablet's width the ready numbers stand at the line's end, where the box does. */
  end?: boolean;
  namedBy?: string;
  /** `before` alone, with no box, no press and nothing under: drawn at the same place in the tree, so that what it
   * holds keeps its state and its focus as the box comes. */
  alone?: boolean | undefined;
}) {
  const { t, i18n } = useTranslation();
  const phone = usePhone();
  const id = useId();
  const labelId = useId();
  const says = useId();
  const typed = quantityOf(text, i18n.language);
  const written = (value: number) => onText(plainNumberOf(value, i18n.language));
  const step = (by: 1 | -1, label: string, icon: ReactNode) => {
    const next = steppedQuantity(typed, by);
    return (
      <div onClickCapture={(event) => onUse?.(event.currentTarget)}>
        <IconAction
          framed
          label={label}
          icon={icon}
          disabled={next === null}
          onClick={() => next !== null && written(next)}
        />
      </div>
    );
  };
  const offered = picksShown && typed.kind !== 'bad' && picks.length > 0;
  // What names the line and the box side by side, from a tablet's width: the words and numbers under go under the box.
  const aside = before !== undefined && !end && !phone && !alone;
  const label = (
    <Input.Label id={labelId} htmlFor={id}>
      {t('orders.quantity')}
    </Input.Label>
  );
  return (
    <div className={aside ? classes.aside : undefined}>
      <Stack gap="xs" className={aside ? classes.line : undefined}>
        <Group
          align={namedBy === undefined ? 'flex-end' : 'center'}
          wrap="wrap"
          gap={phone ? 'sm' : 'md'}
        >
          {before}
          {!alone && (
            <Stack gap={0} maw="100%">
              {namedBy === undefined ? label : <VisuallyHidden>{label}</VisuallyHidden>}
              <Group wrap="nowrap" gap="xs">
                <Group wrap="nowrap" gap={4} miw={0}>
                  {step(-1, t('orders.less'), <IconMinus size={ICON_SIZES.button} aria-hidden />)}
                  <TextInput
                    id={id}
                    aria-labelledby={namedBy && `${labelId} ${namedBy}`}
                    ref={inputRef}
                    inputMode="decimal"
                    autoComplete="off"
                    w={phone ? WIDTHS.quantityPhone : WIDTHS.quantity}
                    miw={0}
                    styles={{ input: { textAlign: 'center', paddingInline: 4 } }}
                    placeholder="1"
                    value={text}
                    error={bad}
                    aria-errormessage={bad ? says : undefined}
                    onChange={(event) => onText(event.currentTarget.value)}
                    onFocus={(event) => {
                      onUse?.(event.currentTarget);
                      onEnter();
                    }}
                    onBlur={onLeave}
                  />
                  {step(1, t('orders.more'), <IconPlus size={ICON_SIZES.button} aria-hidden />)}
                </Group>
                {act}
              </Group>
            </Stack>
          )}
        </Group>
        {alone ? null : bad ? (
          <Group className={classes.says} justify={end && !phone ? 'flex-end' : undefined}>
            <Input.Error id={says}>{t('orders.quantityBad')}</Input.Error>
          </Group>
        ) : (
          offered && (
            <ReadyNumbers
              picks={picks}
              typed={typed}
              onPick={written}
              justify={end && !phone ? 'flex-end' : undefined}
            />
          )
        )}
      </Stack>
    </div>
  );
}

/** The company's ready numbers under a box: the one the box holds drawn chosen; a press hands its number on. */
export function ReadyNumbers({
  picks,
  typed,
  onPick,
  justify,
}: {
  picks: readonly number[];
  typed: TypedQuantity;
  onPick: (value: number) => void;
  justify?: 'flex-end' | undefined;
}) {
  const { t, i18n } = useTranslation();
  const press = useMatches(null, PRESS_QUERY);
  return (
    <Group gap="xs" role="group" aria-label={t('quantityPicks.title')} justify={justify}>
      {picks.map((pick) => {
        const chosen = typed.kind === 'quantity' && typed.value === pick;
        return (
          <button
            key={pick}
            type="button"
            className={classes.pick}
            data-press={press}
            aria-pressed={chosen}
            onClick={() => onPick(pick)}
          >
            {plainNumberOf(pick, i18n.language)}
          </button>
        );
      })}
    </Group>
  );
}

/** A wrong quantity's words, as any box's error is drawn, under the whole line the box stands on: the give's rows, where the box has no label and is its line's last thing. */
export function QuantitySays() {
  const { t } = useTranslation();
  return <Input.Wrapper error={t('orders.quantityBad')} />;
}
