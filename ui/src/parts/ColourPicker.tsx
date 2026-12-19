import { FLOW_COLOURS, type FlowColour } from '@credo/shared';
import { Popover, UnstyledButton } from '@mantine/core';
import { IconCheck, IconChevronDown } from '@tabler/icons-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { flowTone } from '../design-system/tokens';
import classes from './ColourPicker.module.css';

/** A colour name's own word, in the language read: the design's name for it. */
const nameOf = (colour: FlowColour, language: string) =>
  flowTone(colour)?.label[language === 'en' ? 'en' : 'vi'] ?? colour;

/**
 * The picker of a status's one colour: a trigger 44 px high (a 26 px swatch, the colour's name, its code name, a chevron) that
 * opens thirteen swatches of 44 × 44, the chosen one ringed and ticked. Choosing sets the one stored value and closes it; there
 * is no free colour code. `name` is the status's word, for the trigger's label.
 */
export function ColourPicker({
  value,
  name,
  onChange,
}: {
  value: FlowColour;
  name: string;
  onChange: (colour: FlowColour) => void;
}) {
  const { t, i18n } = useTranslation();
  const [opened, setOpened] = useState(false);
  return (
    <Popover opened={opened} onChange={setOpened} position="bottom-end" withArrow shadow="md">
      <Popover.Target>
        <UnstyledButton
          type="button"
          className={classes.trigger}
          aria-label={t('flow.edit.colourOf', { name })}
          aria-expanded={opened}
          onClick={() => setOpened((was) => !was)}
        >
          <span
            className={classes.swatch}
            style={{ background: flowTone(value)?.solid }}
            aria-hidden
          />
          <span className={classes.words}>
            <span className={classes.label}>{nameOf(value, i18n.language)}</span>
            <span className={classes.code}>{value}</span>
          </span>
          <IconChevronDown size={16} aria-hidden />
        </UnstyledButton>
      </Popover.Target>
      <Popover.Dropdown p="xs">
        <div className={classes.grid} role="group" aria-label={t('flow.edit.colourOf', { name })}>
          {FLOW_COLOURS.map((colour) => {
            const chosen = colour === value;
            return (
              <UnstyledButton
                key={colour}
                type="button"
                className={classes.choice}
                data-chosen={chosen ? 'true' : undefined}
                aria-label={`${nameOf(colour, i18n.language)} (${colour})`}
                aria-pressed={chosen}
                onClick={() => {
                  onChange(colour);
                  setOpened(false);
                }}
              >
                <span className={classes.chip} style={{ background: flowTone(colour)?.solid }}>
                  {chosen && <IconCheck size={18} stroke={3} aria-hidden />}
                </span>
              </UnstyledButton>
            );
          })}
        </div>
      </Popover.Dropdown>
    </Popover>
  );
}
