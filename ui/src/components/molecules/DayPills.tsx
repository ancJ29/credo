import { Input } from '@mantine/core';
import { type ReactNode, useId } from 'react';
import { ChoicePills, type Pill } from '../atoms/ChoicePills';
import classes from './DayPills.module.css';

/** See its gallery entry. */
export function DayPills({
  label,
  day,
  pills,
  chosen,
  onPress,
  error,
}: {
  label: string;
  /** The chosen day in words; '' for none. */
  day: string;
  pills: Pill[];
  /** The filled pill's key; none while no day is chosen. */
  chosen: string | null;
  onPress: (value: string, pill: HTMLButtonElement) => void;
  error?: ReactNode;
}) {
  const id = useId();
  const says = useId();
  return (
    <Input.Wrapper
      labelElement="div"
      classNames={{ root: classes.root, label: classes.label }}
      label={
        <span className={classes.head}>
          <span id={id} className={classes.name}>
            {label}
          </span>
          {day && <span className={classes.day}>{day}</span>}
        </span>
      }
      error={error}
      errorProps={{ id: says }}
    >
      <div className={pills.length === 4 ? `${classes.pills} ${classes.four}` : classes.pills}>
        <ChoicePills
          mode="press"
          labelledBy={id}
          describedBy={error ? says : undefined}
          pills={pills}
          isOn={(value) => value === chosen}
          onPress={onPress}
        />
      </div>
    </Input.Wrapper>
  );
}
