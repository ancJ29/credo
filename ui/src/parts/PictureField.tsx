import { FileButton, Image, Text } from '@mantine/core';
import { ActionButton } from '../components/atoms/ActionButton';
import { FormMessage } from '../components/molecules/FormMessage';
import { inkOn } from '../design-system/onBrand';
import { WEIGHTS } from '../design-system/tokens';
import classes from './settings.module.css';

/** A tile for one picture of the company: the picture as it stands, or the mark drawn from the first letter of the name on the brand colour where none is stored, then its name, a button to choose another (and, with a picture, red words to remove it, after it), then the message of the last try. Each word comes from the screen, so the tile serves any picture; what is chosen or removed is told to the screen, which saves it. It is a plain row at every width, all of one height: the picture, its name, its acts at the end on one line, a hairline between rows. */
export function PictureField({
  label,
  picture,
  none,
  letter,
  brand,
  choose,
  chooseText = choose,
  remove,
  removeText = remove,
  message,
  onChoose,
  onRemove,
}: {
  label: string;
  picture?: string;
  /** What the drawn mark is called to a reader, where no picture is stored. */
  none: string;
  /** The mark's letter, and the brand colour it is drawn on. */
  letter: string;
  brand: string;
  /** The button's name to a reader: it holds the words the button shows. */
  choose: string;
  /** The words the button shows, where they are shorter than its name. */
  chooseText?: string;
  /** The remove act's name to a reader: it holds the words the act shows. */
  remove: string;
  /** The words the remove act shows, where they are shorter than its name. */
  removeText?: string;
  message?: { kind: 'saved' | 'error'; text: string };
  onChoose: (file: File | null) => void;
  onRemove: () => void;
}) {
  return (
    <div className={classes.tile}>
      {picture ? (
        <Image src={picture} alt="" className={classes.mark} fit="contain" />
      ) : (
        <div
          role="img"
          aria-label={none}
          className={classes.mark}
          style={{ background: brand, color: inkOn(brand) }}
        >
          {letter}
        </div>
      )}
      <Text size="sm" fw={WEIGHTS.label} className={classes.tileName}>
        {label}
      </Text>
      <div className={classes.tileActions}>
        <FileButton accept="image/*" onChange={onChoose}>
          {(props) => (
            <ActionButton meaning="other" onClick={props.onClick} label={choose}>
              {chooseText}
            </ActionButton>
          )}
        </FileButton>
        {picture && (
          <ActionButton meaning="quietDanger" onClick={onRemove} label={remove}>
            {removeText}
          </ActionButton>
        )}
      </div>
      {message && (
        <div className={classes.tileMessage}>
          <FormMessage kind={message.kind}>{message.text}</FormMessage>
        </div>
      )}
    </div>
  );
}
