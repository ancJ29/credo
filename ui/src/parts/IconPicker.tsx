import { FLOW_ICONS, type FlowIcon } from '@credo/shared';
import { UnstyledButton } from '@mantine/core';
import { IconBan, IconChevronDown } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { ButtonPopover } from '../components/atoms/ButtonPopover';
import { flowIconNode } from '../design-system/tokens';
import { useIconSizes } from '../iconSizes';
import classes from './ColourPicker.module.css';

/** Each icon's own name in the dictionaries. */
const NAMES = {
  'clipboard-list': 'flow.icon.clipboardList',
  check: 'flow.icon.check',
  package: 'flow.icon.package',
  'truck-delivery': 'flow.icon.truckDelivery',
  'package-export': 'flow.icon.packageExport',
  'file-off': 'flow.icon.fileOff',
  pencil: 'flow.icon.pencil',
  'file-plus': 'flow.icon.filePlus',
  'circle-check': 'flow.icon.circleCheck',
  truck: 'flow.icon.truck',
  clock: 'flow.icon.clock',
  'circle-x': 'flow.icon.circleX',
} as const satisfies Record<FlowIcon, string>;

/**
 * The picker of a status's one icon, built as `ColourPicker` is: a trigger (the icon, its name, a chevron) that
 * opens a press for each of `FLOW_ICONS` and one for none, the chosen one ringed. Choosing sets the one stored
 * value and closes it; there is no free icon. `name` is the status's word, for the trigger's label.
 */
export function IconPicker({
  value,
  name,
  onChange,
  none = true,
}: {
  value: FlowIcon | undefined;
  name: string;
  onChange: (icon: FlowIcon | undefined) => void;
  /** False at a status that always draws one of credo's icons where the company picked none. */
  none?: boolean;
}) {
  const { t } = useTranslation();
  const icons = useIconSizes();
  const wordOf = (icon: FlowIcon | undefined) =>
    t(icon === undefined ? 'flow.sheet.noIcon' : NAMES[icon]);
  return (
    <ButtonPopover
      button={(opened) => (
        <UnstyledButton
          type="button"
          aria-expanded={opened}
          className={classes.trigger}
          aria-label={t('flow.edit.iconOf', { name })}
        >
          {value !== undefined && flowIconNode(value, icons.button)}
          <span className={classes.label}>{wordOf(value)}</span>
          <IconChevronDown size={icons.field} aria-hidden />
        </UnstyledButton>
      )}
    >
      {(close) => (
        <div className={classes.grid} role="group" aria-label={t('flow.edit.iconOf', { name })}>
          {[...FLOW_ICONS, ...(none ? [undefined] : [])].map((icon) => (
            <UnstyledButton
              key={icon ?? 'none'}
              type="button"
              className={`${classes.choice} ${classes.mark}`}
              data-chosen={icon === value ? 'true' : undefined}
              aria-label={wordOf(icon)}
              title={wordOf(icon)}
              aria-pressed={icon === value}
              onClick={() => {
                onChange(icon);
                close();
              }}
            >
              {icon === undefined ? (
                <IconBan size={icons.button} aria-hidden />
              ) : (
                flowIconNode(icon, icons.button)
              )}
            </UnstyledButton>
          ))}
        </div>
      )}
    </ButtonPopover>
  );
}
