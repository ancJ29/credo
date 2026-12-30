import { Switch } from '@mantine/core';
import { WEIGHTS } from '../../design-system/tokens';
import classes from './SettingSwitch.module.css';

/** See its gallery entry. */
export function SettingSwitch({
  label,
  checked,
  onChange,
  start,
  named,
}: {
  label: string;
  checked: boolean;
  onChange: (on: boolean) => void;
  start?: boolean;
  named?: boolean;
}) {
  return (
    <Switch
      label={named ? undefined : label}
      aria-label={named ? label : undefined}
      labelPosition={start ? 'left' : undefined}
      classNames={start ? { body: classes.row } : undefined}
      // at a row's end the words stand among boxes' labels, and are drawn as one (the theme's `InputWrapper` label)
      styles={start ? { label: { fontWeight: WEIGHTS.emphasis } } : undefined}
      checked={checked}
      onChange={(event) => onChange(event.currentTarget.checked)}
    />
  );
}
