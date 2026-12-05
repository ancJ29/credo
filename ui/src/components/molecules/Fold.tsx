import { Collapse, Group, Title, UnstyledButton, type TitleProps } from '@mantine/core';
import { IconChevronDown } from '@tabler/icons-react';
import { useId, useState, type ReactNode } from 'react';
import { ICON_SIZES } from '../../design-system/tokens';

/** A phone's collapsible section: its head is one press (the whole row, 44 px tall at least) of the title, an optional icon before it and a chevron at the row's end that turns when it is open; the press holds `aria-expanded` and `aria-controls`. It opens closed, and `open` forces it open (while the record is edited, so every box and its error is seen); the leave of that returns it to what the person last chose. What it holds is kept mounted while closed. */
export function Fold({
  title,
  icon,
  titleProps,
  color,
  open,
  children,
}: {
  title: string;
  icon?: ReactNode;
  titleProps: TitleProps;
  color?: string;
  open?: boolean;
  children: ReactNode;
}) {
  const [chosen, setChosen] = useState(false);
  const id = useId();
  const shown = open === true || chosen;
  return (
    <>
      <Title order={3} c={color} {...titleProps}>
        <UnstyledButton
          type="button"
          onClick={() => setChosen((was) => !was)}
          aria-expanded={shown}
          aria-controls={id}
          w="100%"
          style={{
            minHeight: 44,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            font: 'inherit',
            letterSpacing: 'inherit',
            textTransform: 'inherit',
            color: 'inherit',
          }}
        >
          <Group gap={8} wrap="nowrap" component="span">
            {icon}
            <span>{title}</span>
          </Group>
          <IconChevronDown
            size={ICON_SIZES.button}
            aria-hidden
            style={{
              flexShrink: 0,
              transition: 'transform 150ms',
              transform: shown ? 'rotate(180deg)' : undefined,
            }}
          />
        </UnstyledButton>
      </Title>
      <Collapse id={id} expanded={shown}>
        {children}
      </Collapse>
    </>
  );
}
