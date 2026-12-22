import { Group } from '@mantine/core';
import { IconCheck } from '@tabler/icons-react';
import { type CSSProperties, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { FieldLabel } from '../components/atoms/FieldLabel';
import { Swatch } from '../components/atoms/Swatch';
import { Tag } from '../components/atoms/Tag';
import { PALETTES, paletteOfColour } from '../design-system/palettes';
import { ICON_SIZES } from '../design-system/tokens';
import classes from './settings.module.css';

/** The six stock palettes as one group of buttons, each a swatch and its name; the one whose shade 7 is the colour is checked (the brand's border and tint, and a check on its swatch), none for any other colour, which a tag beside the heading then names as the company's own. A press tells the screen the palette's shade 7. Each button is a radio, so the arrow keys move among them. */
export function ColourButtons({
  colour,
  onPick,
  narrow,
  disabled,
}: {
  colour: string;
  onPick: (colour: string) => void;
  /** Two a row at every width, for a narrow column where a name would break (the logo window). */
  narrow?: boolean;
  /** The buttons cannot be pressed (a save that holds the screen). */
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const labelId = useId();
  const name = useId();
  const picked = paletteOfColour(colour)?.name;
  return (
    <div>
      <Group gap="xs" mb="xs">
        <span id={labelId}>
          <FieldLabel>{t('settings.palette')}</FieldLabel>
        </span>
        {/* the tag's words are small capitals from 768; the colour beside them is data and keeps its case ("#2f7d6d") at every width */}
        {picked === undefined && (
          <Tag meaning="info" value={colour}>
            {t('settings.colourOwn')}
          </Tag>
        )}
      </Group>
      <div className={classes.paletteBox}>
        <div
          role="radiogroup"
          aria-labelledby={labelId}
          className={narrow ? `${classes.palette} ${classes.paletteTwo}` : classes.palette}
        >
          {PALETTES.map((palette) => (
            <label
              key={palette.name}
              className={classes.option}
              style={{ '--swatch': palette.shades[7] } as CSSProperties}
            >
              <input
                type="radio"
                name={name}
                value={palette.name}
                checked={picked === palette.name}
                disabled={disabled}
                className={classes.optionInput}
                onChange={() => onPick(palette.shades[7])}
              />
              <span className={classes.optionFace}>
                <Swatch hue={palette.shades[7]} place="palette" ink="var(--credo-on-filled)">
                  {picked === palette.name && <IconCheck size={ICON_SIZES.inline} stroke={3} />}
                </Swatch>
                <span>{t(`settings.palettes.${palette.name}`)}</span>
              </span>
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}
