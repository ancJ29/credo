import { Accordion, Box, Stack, Text, type TextProps } from '@mantine/core';
import { useId, useState, type ReactNode } from 'react';
import { PRESS, TONES, TYPE, WEIGHTS } from '../../design-system/tokens';
import classes from './Fold.module.css';

const LINE = '1px solid var(--credo-border)';

/** See its gallery entry. */
export function Fold({
  title,
  heading,
  line,
  lineEmpty,
  lineTwo,
  titleProps,
  danger,
  open,
  startOpen,
  reveal,
  ruled,
  last,
  first,
  call,
  children,
}: {
  title: string;
  /** Drawn on the closed head in place of the title's words, which stay the press's name. */
  heading?: ReactNode;
  line?: string;
  lineEmpty?: boolean;
  /** The grey line may take two lines: one that names several things. */
  lineTwo?: boolean;
  titleProps?: TextProps;
  danger?: boolean;
  open?: boolean;
  startOpen?: boolean;
  reveal?: boolean | number;
  ruled?: boolean;
  last?: boolean;
  /** The first of a window's folds: no line over it, its space alone parts it from what stands above. */
  first?: boolean;
  call?: ReactNode;
  children: ReactNode;
}) {
  const lineId = useId();
  const times = Number(reveal ?? 0);
  const [chosen, setChosen] = useState(startOpen === true || times > 0);
  // A fold told to reveal opens once as `reveal` turns true, and again each time a count of refusals rises.
  const [revealed, setRevealed] = useState(times);
  if (times !== revealed) {
    setRevealed(times);
    if (times > 0) setChosen(true);
  }
  const held = open === true;
  const lineShown = line && !held && !chosen;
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
            borderBottom: last ? 0 : LINE,
            borderTop: ruled || first ? undefined : LINE,
          },
          control: { minHeight: PRESS, paddingInline: 0 },
          // A fold of a form lines its inside up with its own title; a `ruled` row of a list keeps Mantine's inset.
          content: ruled ? undefined : { paddingInline: 0 },
          chevron: held ? { display: 'none' } : undefined,
        }}
      >
        <Accordion.Item value="fold" data-fold-item="">
          <Accordion.Control
            aria-label={title}
            aria-describedby={lineShown ? lineId : undefined}
            style={held ? { display: 'none' } : undefined}
          >
            <Stack gap={0}>
              <Text c={tone} {...style}>
                {heading ?? title}
              </Text>
              {lineShown && (
                <Text
                  id={lineId}
                  {...TYPE.caption}
                  fs={lineEmpty ? 'italic' : undefined}
                  lineClamp={lineTwo ? 2 : 1}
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
        // Laid over the head as a copy of it, unseen and without text of its own (a lookup by the number's words finds it once), so the call stands after the number's real width; only the call takes a press.
        <div className={classes.over}>
          <Text
            component="span"
            {...style}
            className={classes.copy}
            data-copy={title}
            aria-hidden
          />
          <div className={classes.line}>
            <Text
              component="span"
              {...TYPE.caption}
              className={`${classes.copy} ${classes.number}`}
              data-copy={line}
              aria-hidden
            />
            <span className={classes.call}>{call}</span>
          </div>
        </div>
      )}
    </Box>
  );
}
