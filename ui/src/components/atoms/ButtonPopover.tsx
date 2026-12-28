import { Popover } from '@mantine/core';
import { useState, type ReactElement, type ReactNode } from 'react';
import { WIDTHS } from '../../design-system/tokens';

/** The popover's width given `wide`: two columns, as wide as the page allows less its margins. */
const TWO_COLUMNS = `min(${WIDTHS.popoverTwo}px, calc(100vw - var(--mantine-spacing-md) - var(--mantine-spacing-md)))`;

/** The popover's width given `wide="choices"`: room for a record's name on its line, within the page's margins. */
const CHOICES = `min(${WIDTHS.popoverChoices}px, calc(100vw - var(--mantine-spacing-md) - var(--mantine-spacing-md)))`;

/** One over a window's sticky title (Mantine's 1000). */
const OVER_WINDOW_TITLE = 1001;

/** See its gallery entry. */
export function ButtonPopover({
  button,
  children,
  wide,
}: {
  button: (opened: boolean) => ReactElement;
  children: ReactNode | ((close: () => void) => ReactNode);
  wide?: boolean | 'choices';
}) {
  const [opened, setOpened] = useState(false);
  // Held as state: the close a child is handed as it is drawn reaches the button through it.
  const [target, setTarget] = useState<HTMLSpanElement | null>(null);
  const change = (next: boolean) => {
    setOpened(next);
    if (!next) target?.querySelector('button')?.focus();
  };
  return (
    <Popover
      opened={opened}
      onChange={change}
      position="bottom-end"
      withinPortal={false}
      // Inside a window the list stands over its title. The window is its own layer, so a second window opened over it
      // still covers both; on a page the list keeps Mantine's height, under every window.
      zIndex={target?.closest('[role="dialog"]') ? OVER_WINDOW_TITLE : undefined}
      floatingStrategy="fixed"
      width={wide === 'choices' ? CHOICES : wide ? TWO_COLUMNS : WIDTHS.popover}
      // Escape is heard below: from the button it closes the popover, and from an open drop-down inside it closes that first.
      closeOnEscape={false}
    >
      <Popover.Target>
        <span
          ref={setTarget}
          onClick={() => change(!opened)}
          // The press stays on the button while the popover is open, so its Escape is heard here.
          onKeyDown={(event) => event.key === 'Escape' && opened && change(false)}
          style={{ display: 'inline-flex' }}
        >
          {button(opened)}
        </span>
      </Popover.Target>
      <Popover.Dropdown
        onKeyDown={(event) => {
          // A drop-down inside answers its own Escape first; the popover closes on the next one.
          const inside = event.target as HTMLElement;
          if (event.key === 'Escape' && inside.getAttribute('aria-expanded') !== 'true')
            change(false);
        }}
      >
        {typeof children === 'function' ? children(() => change(false)) : children}
      </Popover.Dropdown>
    </Popover>
  );
}
