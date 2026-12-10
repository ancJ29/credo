import { Accordion, Stack, Text, type TextProps } from '@mantine/core';
import { useId, useState, type ReactNode } from 'react';
import { PRESS, TONES, TYPE, WEIGHTS } from '../../design-system/tokens';

/** A folded block, closed until a press opens it: its title, which names the press, and, where it is given, a grey line naming what it holds, which describes it, over what is inside. The press is the whole head (44 px tall at least) with a chevron at its end that turns when it is open; it holds `aria-expanded` and `aria-controls`. The line stays under the title while open, so the head does not shrink under the finger, unless the fold is told by `once` that what is inside is the one fact its line already says whole: then the line is drawn only while closed, and an open row says it once. What is inside is hidden from the keyboard and the reader while closed; with Mantine 9's `Collapse` it stays in the tree, hidden in a React `Activity`, so its state is kept and its effects stop: a part inside that loads its own data waits for the first opening. `titleProps` sets the title's text style (a section's row title) and `danger` draws it in the danger tone; `lineEmpty` sets the line in italic (nothing held); `ruled` makes the fold a row of a list, a thin line under it across its full width, with no frame of its own; `open` forces it open while the screen needs every box seen (an edited record), shown as a plain title with no arrow, no press and no line, and the leave of that returns it to what the person last chose; `startOpen` opens it as it is first drawn. */
export function Fold({
  title,
  line,
  lineEmpty,
  titleProps,
  danger,
  open,
  startOpen,
  ruled,
  once,
  children,
}: {
  title: string;
  line?: string;
  lineEmpty?: boolean;
  titleProps?: TextProps;
  danger?: boolean;
  open?: boolean;
  startOpen?: boolean;
  ruled?: boolean;
  once?: boolean;
  children: ReactNode;
}) {
  const lineId = useId();
  const [chosen, setChosen] = useState(startOpen === true);
  const held = open === true;
  const lineShown = line && !held && !(once === true && chosen);
  const tone = danger ? TONES.danger : undefined;
  const style = titleProps ?? { fw: WEIGHTS.emphasis };
  return (
    <>
      {held && (
        <Text
          component="h3"
          c={tone}
          {...style}
          style={{ display: 'flex', minHeight: PRESS, alignItems: 'center', margin: 0 }}
        >
          {title}
        </Text>
      )}
      <Accordion
        variant={ruled ? 'default' : 'contained'}
        chevronPosition="right"
        order={held ? undefined : 3}
        value={held || chosen ? 'fold' : null}
        onChange={(value) => setChosen(value === 'fold')}
        styles={
          ruled
            ? {
                item: { borderBottom: '1px solid var(--credo-border)' },
                control: { minHeight: PRESS, paddingInline: 0 },
                chevron: held ? { display: 'none' } : undefined,
              }
            : { control: { minHeight: PRESS } }
        }
      >
        <Accordion.Item value="fold">
          <Accordion.Control
            aria-label={title}
            aria-describedby={lineShown ? lineId : undefined}
            style={held ? { display: 'none' } : undefined}
          >
            <Stack gap={0}>
              <Text c={tone} {...style}>
                {title}
              </Text>
              {lineShown && (
                <Text
                  id={lineId}
                  {...TYPE.caption}
                  fs={lineEmpty ? 'italic' : undefined}
                  lineClamp={1}
                >
                  {line}
                </Text>
              )}
            </Stack>
          </Accordion.Control>
          <Accordion.Panel>{children}</Accordion.Panel>
        </Accordion.Item>
      </Accordion>
    </>
  );
}
