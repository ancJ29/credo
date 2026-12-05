import { Box, Collapse, Group, Text, Title, UnstyledButton, type TitleProps } from '@mantine/core';
import { IconChevronDown } from '@tabler/icons-react';
import { useId, useState, type ReactNode } from 'react';
import { ICON_SIZES, TONES } from '../../design-system/tokens';

/** A phone's collapsible section: its head is one press (the whole row, 44 px tall at least) of the title, an optional icon before it and a chevron at the row's end that turns when it is open; the press holds `aria-expanded` and `aria-controls`. It opens closed, and `danger` draws the title in the danger tone, `open` forces it open (while the record is edited, so every box and its error is seen); a section held open is a plain title with no arrow and no press; the leave of that returns it to what the person last chose. `line` is a grey second line under the title while it is folded (what the section holds), in italic with `lineEmpty` and cut to one line with an ellipsis; `ruled` makes the section a row of a list, a thin line under it across its full width. What it holds is kept mounted while closed. */
export function SectionFold({
  title,
  icon,
  titleProps,
  danger,
  open,
  line,
  lineEmpty,
  ruled,
  children,
}: {
  title: string;
  icon?: ReactNode;
  titleProps: TitleProps;
  danger?: boolean;
  open?: boolean;
  line?: string;
  lineEmpty?: boolean;
  ruled?: boolean;
  children: ReactNode;
}) {
  const [chosen, setChosen] = useState(false);
  const id = useId();
  const held = open === true;
  const shown = held || chosen;
  const head = (
    <Group gap={8} wrap="nowrap" component="span">
      {icon}
      <span>{title}</span>
    </Group>
  );
  return (
    <Box style={ruled ? { borderBottom: '1px solid var(--credo-border)' } : undefined}>
      <Title order={3} c={danger ? TONES.danger : undefined} {...titleProps}>
        {held ? (
          <span style={{ display: 'flex', alignItems: 'center', minHeight: 44 }}>{head}</span>
        ) : (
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
              padding: line && !shown ? '8px 0' : undefined,
            }}
          >
            <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
              {head}
              {line && !shown && (
                <Text
                  component="span"
                  size="sm"
                  c="dimmed"
                  fs={lineEmpty ? 'italic' : undefined}
                  lineClamp={1}
                  fw="normal"
                  style={{ textTransform: 'none', letterSpacing: 'normal' }}
                >
                  {line}
                </Text>
              )}
            </span>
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
        )}
      </Title>
      <Collapse id={id} expanded={shown}>
        {children}
      </Collapse>
    </Box>
  );
}
