import type { DeliveryRequest, FlowColour, FlowIcon } from '@credo/shared';
import { Checkbox, Text } from '@mantine/core';
import { IconChevronRight } from '@tabler/icons-react';
import type { MouseEventHandler, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { BarPress } from '../components/atoms/BarPress';
import { FormMessage } from '../components/molecules/FormMessage';
import { PageFoot } from '../components/organisms/PageFoot';
import { flowIconNode, ICON_SIZES, TYPE, WEIGHTS } from '../design-system/tokens';
import classes from './TakeNotes.module.css';

/** A note's row with its tick beside it: the tick chooses it for the press below, the rest opens the note. */
export function TickedRow({
  number,
  checked,
  disabled,
  onChange,
  children,
}: {
  number: string;
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <div className={classes.ticked}>
      <label className={classes.tick}>
        <Checkbox
          aria-label={t('myDeliveries.tick', { number })}
          checked={checked}
          disabled={disabled}
          onChange={({ currentTarget }) => onChange(currentTarget.checked)}
        />
      </label>
      <div className={classes.rest}>{children}</div>
    </div>
  );
}

/** The one press that takes the ticked notes, over the company's bar, with what did not go over it; none where nothing
 * is ticked and nothing is to be said. */
export function TakeFoot({
  act,
  count,
  colour,
  icon,
  going,
  problems,
  onPress,
}: {
  act: string;
  count: number;
  colour: FlowColour | undefined;
  icon: FlowIcon | undefined;
  going: boolean;
  problems: readonly string[];
  onPress: () => void;
}) {
  const { t } = useTranslation();
  if (count === 0 && problems.length === 0) return null;
  return (
    <PageFoot
      overBar
      message={
        problems.length > 0 && (
          <FormMessage kind="error">
            {problems.map((problem) => (
              <span key={problem} className={classes.problem}>
                {problem}
              </span>
            ))}
          </FormMessage>
        )
      }
      main={
        count > 0 && (
          <BarPress
            tone={colour === undefined ? 'main' : 'success'}
            stepColour={colour}
            icon={icon && flowIconNode(icon, ICON_SIZES.bar)}
            disabled={going}
            onClick={onPress}
          >
            {t(count === 1 ? 'myDeliveries.takeNotesOne' : 'myDeliveries.takeNotes', {
              act,
              count,
            })}
          </BarPress>
        )
      }
    />
  );
}

/** A cancelled note its driver has not opened yet, over the notes still to do. */
export function ToldNote({
  note,
  to,
  onClick,
}: {
  note: DeliveryRequest;
  to: string;
  onClick: MouseEventHandler<HTMLAnchorElement> | undefined;
}) {
  const { t } = useTranslation();
  return (
    <Link to={to} className={classes.told} onClick={onClick}>
      <span className={classes.toldWords}>
        <Text fw={WEIGHTS.emphasis}>
          {t('myDeliveries.noteCancelled', { number: note.number })}
        </Text>
        <Text {...TYPE.caption}>
          {[note.customer.name, note.cancelReason].filter(Boolean).join(' · ')}
        </Text>
      </span>
      <IconChevronRight size={ICON_SIZES.button} aria-hidden />
    </Link>
  );
}
