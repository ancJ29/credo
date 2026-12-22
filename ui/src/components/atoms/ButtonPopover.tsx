import { Popover } from '@mantine/core';
import { cloneElement, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { WIDTHS } from '../../design-system/tokens';

/** The popover's width given `wide`: two columns, as wide as the page allows less its margins. */
const TWO_COLUMNS = `min(${WIDTHS.popoverTwo}px, calc(100vw - var(--mantine-spacing-md) - var(--mantine-spacing-md)))`;

/** See its gallery entry. */
export function ButtonPopover({
  button,
  children,
  wide,
}: {
  button: ReactElement<{ 'aria-expanded'?: boolean }>;
  children: ReactNode | ((close: () => void) => ReactNode);
  wide?: boolean;
}) {
  const [opened, setOpened] = useState(false);
  const target = useRef<HTMLSpanElement>(null);
  const change = (next: boolean) => {
    setOpened(next);
    if (!next) target.current?.querySelector('button')?.focus();
  };
  return (
    <Popover
      opened={opened}
      onChange={change}
      position="bottom-end"
      withinPortal={false}
      floatingStrategy="fixed"
      width={wide ? TWO_COLUMNS : WIDTHS.popover}
      // Escape is heard below: from the button it closes the popover, and from an open drop-down inside it closes that first.
      closeOnEscape={false}
    >
      <Popover.Target>
        <span
          ref={target}
          onClick={() => change(!opened)}
          // The press stays on the button while the popover is open, so its Escape is heard here.
          onKeyDown={(event) => event.key === 'Escape' && opened && change(false)}
          style={{ display: 'inline-flex' }}
        >
          {cloneElement(button, { 'aria-expanded': opened })}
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
        {typeof children === 'function' ? children(() => setOpened(false)) : children}
      </Popover.Dropdown>
    </Popover>
  );
}
