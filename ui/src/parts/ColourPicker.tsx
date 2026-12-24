import { FLOW_COLOURS, type FlowColour } from '@credo/shared';
import { UnstyledButton } from '@mantine/core';
import { IconCheck, IconChevronDown } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { ButtonPopover } from '../components/atoms/ButtonPopover';
import { Swatch } from '../components/atoms/Swatch';
import { flowTone } from '../design-system/tokens';
import { useIconSizes } from '../iconSizes';
import classes from './ColourPicker.module.css';

/** A colour name's own word, in the language read: the design's name for it. */
const nameOf = (colour: FlowColour, language: string) =>
  flowTone(colour)?.label[language === 'en' ? 'en' : 'vi'] ?? colour;

/**
 * The picker of a status's one colour: a trigger 44 px high (a 26 px swatch, the colour's name, where `keys` asks its code name, a chevron) that
 * opens thirteen swatches of 44 × 44, the chosen one ringed and ticked. Choosing sets the one stored value and closes it; there
 * is no free colour code. `name` is the status's word, for the trigger's label.
 */
export function ColourPicker({
  value,
  name,
  onChange,
  keys,
}: {
  value: FlowColour;
  name: string;
  onChange: (colour: FlowColour) => void;
  /** Each colour's code name beside its own, for the one who writes the file. */
  keys?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const icons = useIconSizes();
  return (
    <ButtonPopover
      button={(opened) => (
        <UnstyledButton
          type="button"
          aria-expanded={opened}
          className={classes.trigger}
          aria-label={t('flow.edit.colourOf', { name })}
        >
          <Swatch hue={flowTone(value)?.solid} place="trigger" />
          <span className={classes.words}>
            <span className={classes.label}>{nameOf(value, i18n.language)}</span>
            {keys && <span className={classes.code}>{value}</span>}
          </span>
          <IconChevronDown size={icons.field} aria-hidden />
        </UnstyledButton>
      )}
    >
      {(close) => (
        <div className={classes.grid} role="group" aria-label={t('flow.edit.colourOf', { name })}>
          {FLOW_COLOURS.map((colour) => {
            const chosen = colour === value;
            return (
              <UnstyledButton
                key={colour}
                type="button"
                className={classes.choice}
                data-chosen={chosen ? 'true' : undefined}
                aria-label={
                  keys
                    ? `${nameOf(colour, i18n.language)} (${colour})`
                    : nameOf(colour, i18n.language)
                }
                aria-pressed={chosen}
                onClick={() => {
                  onChange(colour);
                  close();
                }}
              >
                <Swatch hue={flowTone(colour)?.solid} place="choice" className={classes.chip}>
                  {chosen && <IconCheck size={icons.button} stroke={3} aria-hidden />}
                </Swatch>
              </UnstyledButton>
            );
          })}
        </div>
      )}
    </ButtonPopover>
  );
}
