import { Accordion, Box, Stack, Text, type TextProps } from '@mantine/core';
import { useId, useState, type ReactNode } from 'react';
import { PRESS, TONES, TYPE, WEIGHTS } from '../../design-system/tokens';

const LINE = '1px solid var(--credo-border)';

/** A folded block, closed until a press opens it: its title, which names the press, and, where it is given, a grey line naming what it holds, which describes it, over what is inside. The press is the whole head (44 px tall at least) with a chevron at its end that turns when it is open; it holds `aria-expanded` and `aria-controls`. The line stays under the title while open, so the head does not shrink under the finger, unless the fold is told by `once` that what is inside is the one fact its line already says whole: then the line is drawn only while closed, and an open row says it once. What is inside is hidden from the keyboard and the reader while closed; with Mantine 9's `Collapse` it stays in the tree, hidden in a React `Activity`, so its state is kept and its effects stop: a part inside that loads its own data waits for the first opening. `titleProps` sets the title's text style (a section's row title) and `danger` draws it in the danger tone; `lineEmpty` sets the line in italic (nothing held); a fold is a row across the full width with a thin line above and below it and no frame (`ruled` is a row of a list: a line under it only, the next row’s line being its top); `open` forces it open while the screen needs every box seen (an edited record), shown as a plain title with no arrow, no press and no line, and the leave of that returns it to what the person last chose; `startOpen` opens it as it is first drawn; `reveal` opens it the moment it turns true (a box inside is refused) and the person may close it again, so a section that is opened stays as chosen. Given `call` (a link or a press of 44 px, the call of the number the line says) while the row is closed with its line, it stands in the row beside the chevron, outside the press, which it never nests in. */
export function Fold({
  title,
  line,
  lineEmpty,
  titleProps,
  danger,
  open,
  startOpen,
  reveal,
  ruled,
  once,
  call,
  children,
}: {
  title: string;
  line?: string;
  lineEmpty?: boolean;
  titleProps?: TextProps;
  danger?: boolean;
  open?: boolean;
  startOpen?: boolean;
  reveal?: boolean;
  ruled?: boolean;
  once?: boolean;
  call?: ReactNode;
  children: ReactNode;
}) {
  const lineId = useId();
  const [chosen, setChosen] = useState(startOpen === true || reveal === true);
  // A fold told to reveal opens once as `reveal` turns true; its next turn after a false opens it again.
  const [revealed, setRevealed] = useState(reveal === true);
  if ((reveal === true) !== revealed) {
    setRevealed(reveal === true);
    if (reveal === true) setChosen(true);
  }
  const held = open === true;
  const lineShown = line && !held && !(once === true && chosen);
  const tone = danger ? TONES.danger : undefined;
  const style = titleProps ?? { fw: WEIGHTS.emphasis };
  const folded = (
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
        variant="default"
        chevronPosition="right"
        order={held ? undefined : 3}
        value={held || chosen ? 'fold' : null}
        onChange={(value) => setChosen(value === 'fold')}
        styles={{
          // A row of its own at the page's full width: a line under it, and over it too unless it is a row of a list (`ruled`), whose neighbour's line is its own top.
          item: {
            borderBottom: LINE,
            borderTop: ruled ? undefined : LINE,
          },
          control: { minHeight: PRESS, paddingInline: 0 },
          // A fold of a form lines its inside up with its own title; a `ruled` row of a list keeps Mantine's inset.
          content: ruled ? undefined : { paddingInline: 0 },
          chevron: held ? { display: 'none' } : undefined,
        }}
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
  if (!call) return folded;
  // The wrapper stays whether or not the call is drawn, so a box typed in inside never remounts as the line comes and goes.
  return (
    <Box pos="relative">
      {folded}
      {lineShown && (
        <Box pos="absolute" top={0} style={{ insetInlineEnd: 36 }}>
          {call}
        </Box>
      )}
    </Box>
  );
}
